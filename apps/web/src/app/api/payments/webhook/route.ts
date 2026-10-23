import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { paymentService } from '@/services/payments/greenInvoice';
import type { PaymentWebhookEvent } from '@sync/shared';
import { qubikService } from '@/services/qubik';
import { emailService } from '@/services/email';
import {
  getPaymentById,
  getPaymentByProviderId,
  markPaymentCompleted,
  updatePaymentStatus,
  createEntitlement,
  getUserById,
  castVote,
  recordTreasuryDeposit,
  getWebhookEventByEventId,
  createWebhookEvent,
  updateWebhookEventStatus,
} from '@/lib/supabase/db';
import { webhookLogger as log } from '@/lib/logger';
import { ballotCohort } from '@/server/app/votes/ballot-cohort';

/**
 * POST /api/payments/webhook
 * Handle Green Invoice payment notifications.
 *
 * Security:
 * - Shared-secret token auth (`?token=` query or `x-greeninvoice-token` header;
 *   constant-time compare, fail-closed in production). Green Invoice's hosted-form
 *   notify supports only a URL, so the secret rides in the query string.
 * - event_id tracking (uniqueness - prevents duplicate processing).
 * - Idempotent payment processing (safe retries).
 *
 * Fulfilment on a successful payment notification (document issued):
 * - mark payment completed
 * - accrue ILS into the per-vote treasury ledger (funds the Bags.fm bag at resolution)
 * - mint SYNC tokens, record the vote, email a receipt
 */
export async function POST(request: NextRequest) {
  let eventId: string | null = null;

  try {
    // Verify webhook authenticity (shared secret) BEFORE reading the body.
    if (!paymentService.verifyWebhook(request)) {
      log.error('Webhook auth failed - bad or missing token');
      return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
    }

    const payload = await request.text();
    const rawPayload = JSON.parse(payload);
    const event: PaymentWebhookEvent = paymentService.parseWebhookEvent(rawPayload);

    // === REPLAY / DUPLICATE PREVENTION ===
    const payloadHash = createHash('sha256').update(payload).digest('hex');
    const generatedEventId =
      rawPayload.event_id ||
      rawPayload.notification_id ||
      `gi_${event.paymentId}_${payloadHash.substring(0, 16)}`;
    eventId = generatedEventId;

    const existingEvent = await getWebhookEventByEventId(generatedEventId);
    if (existingEvent) {
      if (existingEvent.status === 'processed') {
        log.info('Webhook already processed (replay detected)', { eventId: generatedEventId });
        return NextResponse.json({ received: true, idempotent: true, replay: true });
      }
      if (existingEvent.status === 'failed') {
        log.info('Retrying previously failed webhook', { eventId: generatedEventId });
      }
    } else {
      try {
        await createWebhookEvent({
          event_id: generatedEventId,
          provider: 'green_invoice',
          event_type: rawPayload.event_type || event.type,
          payload_hash: payloadHash,
          idempotency_key: event.metadata.orderId || event.paymentId,
          status: 'pending',
        });
      } catch (insertError) {
        // Unique-constraint race: a concurrent delivery of the same event won the
        // insert. Treat this delivery as a replay and let the winner process it.
        log.info('Concurrent webhook insert detected - treating as replay', {
          eventId: generatedEventId,
          error: insertError instanceof Error ? insertError.message : insertError,
        });
        return NextResponse.json({ received: true, idempotent: true, replay: true });
      }
    }

    switch (event.type) {
      case 'payment.succeeded': {
        // custom_data.orderId is our internal payment id
        const ourPaymentId = event.metadata.orderId || event.paymentId;
        const payment =
          (await getPaymentById(ourPaymentId)) ||
          (await getPaymentByProviderId(event.paymentId));

        if (!payment) {
          log.error('Payment not found', { paymentId: ourPaymentId });
          return NextResponse.json({ error: 'Payment not found' }, { status: 404 });
        }

        // Atomic claim: pending→completed in one statement. Only the delivery
        // that flips the row runs fulfilment - Green Invoice retries the notify on
        // any non-2xx, so a TOCTOU status read would double-credit treasury +
        // double-mint tokens. The loser is idempotent.
        const claimed = await markPaymentCompleted(payment.id, event.paymentId);
        if (!claimed) {
          log.info('Payment already processed (idempotent)', { paymentId: payment.id });
          return NextResponse.json({ received: true, idempotent: true });
        }

        const user = await getUserById(payment.user_id);
        if (!user) {
          log.error('User not found for payment', { paymentId: payment.id, userId: payment.user_id });
          break;
        }

        // Record the vote first, before anything irreversible.
        //
        // `cast_vote` validates that the vote is open and that the option
        // belongs to it - neither of which was checked here before, so a
        // `payments.option_id` naming an option in a different vote used to move
        // that other vote's tally. It is idempotent on (user_id, vote_id), so a
        // redelivered notify records one ballot and one increment.
        //
        // A failure is deliberately NOT swallowed. It propagates to the handler
        // below, which marks the webhook event `failed` with the reason, and it
        // happens here rather than at the end so a ballot that cannot be
        // recorded does not also mint tokens and email a receipt for it.
        //
        // This is durable evidence, not self-healing: the payment was claimed
        // atomically above, so the provider's retry short-circuits on
        // `markPaymentCompleted` and never reaches this code again. A payment
        // whose ballot could not be cast needs reconciliation from
        // `payments` + `webhook_events`, the same way a failed treasury accrual
        // does. Swallowing the error left the event marked `processed`, which is
        // the one state that guarantees nobody ever finds the missing ballot.
        //
        // The ballot carries the voter's cohort at this moment into the vote's
        // breakdowns (docs/LIVE_TALLY.md §4.3); a cohort that cannot be read is
        // no cohort, never a ballot lost.
        if (payment.type === 'vote_participation' && payment.vote_id && payment.option_id) {
          await castVote({
            userId: user.id,
            voteId: payment.vote_id,
            optionId: payment.option_id,
            paymentId: payment.id,
            cohort: await ballotCohort(user.id, Date.now()),
          });
          log.info('Vote recorded', {
            voteId: payment.vote_id,
            optionId: payment.option_id,
            userId: user.id,
          });
        }

        // 1 ILS = 1 SYNC token; payment.amount is in agorot
        const tokensToMint = Math.floor(payment.amount / 100);

        // === Treasury accrual (fiat ledger) ===
        // Vote-participation money carries the vote_id so it can be batch-seeded
        // into that vote's Bags.fm bag at resolution. Creation fees have no vote yet.
        try {
          const municipalityId = user.municipality_id || 'unassigned';
          await recordTreasuryDeposit({
            municipalityId,
            amountAgorot: payment.amount,
            paymentId: payment.id,
            userId: user.id,
            voteId: payment.type === 'vote_participation' ? payment.vote_id : null,
            description:
              payment.type === 'vote_participation'
                ? `Vote participation deposit (vote ${payment.vote_id})`
                : 'Vote creation fee deposit',
          });
        } catch (treasuryError) {
          log.error('Failed to accrue treasury deposit', {
            error: treasuryError,
            paymentId: payment.id,
          });
          // Non-fatal: reconciliation can replay from payments + webhook_events
        }

        // Entitlement
        await createEntitlement({
          user_id: user.id,
          type: payment.type === 'vote_participation' ? 'vote' : 'create_vote',
          payment_id: payment.id,
          vote_id: payment.vote_id || null,
          amount: tokensToMint,
          granted_at: new Date().toISOString(),
        });

        // Mint SYNC tokens
        if (tokensToMint > 0 && user.qubik_wallet_address) {
          try {
            await qubikService.mintTokens({
              walletAddress: user.qubik_wallet_address,
              amount: tokensToMint,
              reason: payment.type,
            });
            log.info('Minted SYNC tokens', { tokensToMint, userId: user.id });
          } catch (mintError) {
            log.error('Error minting tokens', { error: mintError, userId: user.id, tokensToMint });
          }
        } else if (tokensToMint > 0 && !user.qubik_wallet_address) {
          log.warn('User has no wallet address - cannot mint tokens', { userId: user.id, tokensToMint });
        }

        // Receipt email (best-effort)
        try {
          const paymentStatus = await paymentService.getPaymentStatus(event.paymentId);
          await emailService.sendPaymentReceiptEmail({
            to: user.email,
            firstName: user.first_name || 'משתמש',
            amount: payment.amount / 100,
            type: payment.type,
            receiptUrl: paymentStatus.receiptUrl || '',
            tokensEarned: tokensToMint,
          });
        } catch (emailError) {
          log.error('Error sending receipt email', { error: emailError, userId: user.id });
        }

        break;
      }

      case 'payment.failed': {
        const ourPaymentId = event.metadata.orderId || event.paymentId;
        const payment =
          (await getPaymentById(ourPaymentId)) ||
          (await getPaymentByProviderId(event.paymentId));

        if (payment && payment.status !== 'failed') {
          await updatePaymentStatus(payment.id, 'failed', event.paymentId);
        }
        log.error('Payment failed', { paymentId: event.paymentId });
        break;
      }

      case 'refund.created': {
        const ourPaymentId = event.metadata.orderId || event.paymentId;
        const payment =
          (await getPaymentById(ourPaymentId)) ||
          (await getPaymentByProviderId(event.paymentId));

        if (payment && payment.status !== 'refunded') {
          await updatePaymentStatus(payment.id, 'refunded', event.paymentId);
        }
        log.info('Refund processed', { paymentId: event.paymentId });
        break;
      }

      default:
        log.info('Unhandled event type', { eventType: event.type });
    }

    if (eventId) {
      await updateWebhookEventStatus(eventId, 'processed');
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    log.error('Webhook error', { error });
    if (eventId) {
      await updateWebhookEventStatus(
        eventId,
        'failed',
        error instanceof Error ? error.message : 'Unknown error'
      );
    }
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}
