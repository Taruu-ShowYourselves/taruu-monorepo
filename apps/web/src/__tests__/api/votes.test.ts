/**
 * Votes API Route Tests
 *
 * Tests for the /api/votes endpoints:
 * - GET /api/votes - List votes
 * - POST /api/votes - Submit a proposal for review
 *
 * Submission is free (issue #75): the request carries no payment reference, no
 * payment is verified, and the row lands in `in_review`. The ₪50 creation fee
 * is requested when a space admin approves - covered by
 * space-admin-approve-charge.test.ts, not here.
 */

import { describe, it, expect, beforeEach, vi, type Mock } from 'vitest';
import { NextRequest } from 'next/server';
import { GET, POST } from '@/app/api/votes/route';

// Mock session service
vi.mock('@/services/auth/session', () => ({
  getSessionFromRequest: vi.fn(),
}));

// Mock database functions
vi.mock('@/lib/supabase/db', () => ({
  getVotesPage: vi.fn(),
  createVote: vi.fn(),
  createVoteOptions: vi.fn(),
  verifyPaymentCompleted: vi.fn(),
  isPaymentAlreadyUsed: vi.fn(),
  getUserById: vi.fn(),
  getUsersByMunicipality: vi.fn(),
}));

// Import mocked modules for type-safe access
import { getSessionFromRequest } from '@/services/auth/session';
import {
  getVotesPage,
  createVote,
  createVoteOptions,
  verifyPaymentCompleted,
  isPaymentAlreadyUsed,
  getUserById,
  getUsersByMunicipality,
} from '@/lib/supabase/db';

describe('Votes API Routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // POST gate: a fully verified resident of tel-aviv by default.
    (getUserById as Mock).mockResolvedValue({
      id: 'user-123',
      verification_status: 'verified',
      municipality_id: 'tel-aviv',
      email: 'creator@example.com',
      first_name: 'יוצר',
    });
    (getUsersByMunicipality as Mock).mockResolvedValue([]);
  });

  describe('GET /api/votes', () => {
    const mockVotes = [
      {
        id: 'vote-1',
        title: 'Test Vote 1',
        description: 'Description 1',
        municipality_id: 'tel-aviv',
        creator_id: 'user-1',
        status: 'active',
        start_date: '2025-01-01T00:00:00Z',
        end_date: '2025-01-31T23:59:59Z',
        participant_count: 10,
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
      },
      {
        id: 'vote-2',
        title: 'Test Vote 2',
        description: 'Description 2',
        municipality_id: 'jerusalem',
        creator_id: 'user-2',
        status: 'active',
        start_date: '2025-01-15T00:00:00Z',
        end_date: '2025-02-15T23:59:59Z',
        participant_count: 5,
        created_at: '2025-01-15T00:00:00Z',
        updated_at: '2025-01-15T00:00:00Z',
      },
    ];

    /** The first page of a listing, as getVotesPage returns it. */
    // getVotesPage returns each row with its options, as the select embeds them.
    const pageOf = (rows: typeof mockVotes) => ({
      rows: rows.map((row) => ({ ...row, options: [] })),
      total: rows.length,
    });
    const firstPage = { offset: 0, limit: 100 };

    it('lists every public vote nationwide when no filters are given, with the total', async () => {
      (getVotesPage as Mock).mockResolvedValue(pageOf(mockVotes));

      const request = new NextRequest('http://localhost:3000/api/votes');
      const response = await GET(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.votes).toHaveLength(2);
      expect(data.votes[0]).toMatchObject({
        id: 'vote-1',
        title: 'Test Vote 1',
        municipality: 'tel-aviv',
        status: 'active',
      });
      expect(data.total).toBe(2);
      expect(getVotesPage).toHaveBeenCalledWith({
        municipality: undefined,
        status: undefined,
        order: 'created',
        ...firstPage,
      });
    });

    it('honours the status nationwide, so the archive lists closed votes', async () => {
      (getVotesPage as Mock).mockResolvedValue(pageOf([]));

      const request = new NextRequest('http://localhost:3000/api/votes?status=ended');
      const response = await GET(request);

      expect(response.status).toBe(200);
      expect(getVotesPage).toHaveBeenCalledWith({
        municipality: undefined,
        status: ['ended'],
        order: 'closed',
        ...firstPage,
      });
    });

    it('passes the contract paging through', async () => {
      (getVotesPage as Mock).mockResolvedValue(pageOf([]));

      const request = new NextRequest('http://localhost:3000/api/votes?status=ended&limit=50&offset=100');
      const response = await GET(request);

      expect(response.status).toBe(200);
      expect(getVotesPage).toHaveBeenCalledWith({
        municipality: undefined,
        status: ['ended'],
        order: 'closed',
        offset: 100,
        limit: 50,
      });
    });

    it('should filter votes by municipality', async () => {
      const telAvivVotes = mockVotes.filter(v => v.municipality_id === 'tel-aviv');
      (getVotesPage as Mock).mockResolvedValue(pageOf(telAvivVotes));

      const request = new NextRequest('http://localhost:3000/api/votes?municipality=tel-aviv');
      const response = await GET(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.votes).toHaveLength(1);
      expect(data.votes[0].municipality).toBe('tel-aviv');
      expect(getVotesPage).toHaveBeenCalledWith({
        municipality: 'tel-aviv',
        status: undefined,
        order: 'created',
        ...firstPage,
      });
    });

    it('should filter votes by municipality and status', async () => {
      (getVotesPage as Mock).mockResolvedValue(pageOf(mockVotes.slice(0, 1)));

      const request = new NextRequest('http://localhost:3000/api/votes?municipality=tel-aviv&status=active');
      const response = await GET(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(getVotesPage).toHaveBeenCalledWith({
        municipality: 'tel-aviv',
        status: ['active'],
        order: 'created',
        ...firstPage,
      });
    });

    it('should map cancelled status to ended for backwards compatibility', async () => {
      (getVotesPage as Mock).mockResolvedValue(pageOf([]));

      const request = new NextRequest('http://localhost:3000/api/votes?municipality=tel-aviv&status=cancelled');
      const response = await GET(request);

      expect(response.status).toBe(200);
      expect(getVotesPage).toHaveBeenCalledWith({
        municipality: 'tel-aviv',
        status: ['ended'],
        order: 'closed',
        ...firstPage,
      });
    });

    it('reads a phase as its statuses, on one record', async () => {
      (getVotesPage as Mock).mockResolvedValue(pageOf([]));

      const request = new NextRequest('http://localhost:3000/api/votes?phase=closed&scope=municipal');
      const response = await GET(request);

      expect(response.status).toBe(200);
      expect(getVotesPage).toHaveBeenCalledWith({
        municipality: undefined,
        status: ['ended', 'resolving', 'resolved'],
        scope: 'municipal',
        // The closed record reads newest closure first.
        order: 'closed',
        ...firstPage,
      });
    });

    it('narrows a phase by its status, and an incompatible pair reads nothing', async () => {
      (getVotesPage as Mock).mockResolvedValue(pageOf([]));

      const narrowed = await GET(new NextRequest('http://localhost:3000/api/votes?phase=closed&status=ended'));
      expect(narrowed.status).toBe(200);
      expect(getVotesPage).toHaveBeenCalledWith({
        municipality: undefined,
        status: ['ended'],
        order: 'closed',
        ...firstPage,
      });

      (getVotesPage as Mock).mockClear();
      const disjoint = await GET(new NextRequest('http://localhost:3000/api/votes?phase=open&status=ended'));
      expect(disjoint.status).toBe(200);
      expect(await disjoint.json()).toMatchObject({ votes: [], total: 0 });
      expect(getVotesPage).not.toHaveBeenCalled();
    });

    it('refuses a phase or a scope outside the contract', async () => {
      const phase = await GET(new NextRequest('http://localhost:3000/api/votes?phase=forever'));
      const scope = await GET(new NextRequest('http://localhost:3000/api/votes?scope=galactic'));
      expect(phase.status).toBe(400);
      expect(scope.status).toBe(400);
      expect(getVotesPage).not.toHaveBeenCalled();
    });

    it('never selects a proposal awaiting review, even when asked for one by name', async () => {
      // Now that submission lands in `in_review`, the public listing is the
      // surface where an unapproved proposal would leak. Asking for the review
      // status by name degrades to "no filter", and no filter means db.ts
      // applies PUBLIC_VOTE_STATUSES. This asserts the route half - the row
      // predicate itself lives in getVotesPage, mocked here.
      (getVotesPage as Mock).mockResolvedValue(pageOf([]));

      const request = new NextRequest(
        'http://localhost:3000/api/votes?municipality=tel-aviv&status=in_review'
      );
      const response = await GET(request);

      expect(response.status).toBe(200);
      expect(getVotesPage).toHaveBeenCalledWith({
        municipality: 'tel-aviv',
        status: undefined,
        order: 'created',
        ...firstPage,
      });
    });

    it('should handle database errors gracefully', async () => {
      (getVotesPage as Mock).mockRejectedValue(new Error('Database connection failed'));

      const request = new NextRequest('http://localhost:3000/api/votes');
      const response = await GET(request);
      const data = await response.json();

      expect(response.status).toBe(500);
      expect(data.error).toBe('Internal server error');
      expect(data.code).toBe('INTERNAL_ERROR');
    });
  });

  describe('POST /api/votes', () => {
    const mockSession = {
      userId: 'user-123',
      googleId: 'google-123',
      email: 'test@example.com',
      did: 'did:sync:' + 'a'.repeat(43),
      expiresAt: Date.now() + 86400000,
    };

    const validVoteData = {
      title: 'Test Vote',
      description: 'Test Description',
      municipality: 'tel-aviv',
      options: [
        { label: 'Option A', description: 'Description A' },
        { label: 'Option B', description: 'Description B' },
      ],
      startDate: '2025-02-01T00:00:00Z',
      endDate: '2025-02-28T23:59:59Z',
    };

    it('should return 401 when not authenticated', async () => {
      (getSessionFromRequest as Mock).mockResolvedValue(null);

      const request = new NextRequest('http://localhost:3000/api/votes', {
        method: 'POST',
        body: JSON.stringify(validVoteData),
      });
      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(401);
      expect(data.error).toBe('Unauthorized');
    });

    it('should return 400 when required fields are missing', async () => {
      (getSessionFromRequest as Mock).mockResolvedValue(mockSession);

      const incompleteData = { title: 'Test Vote' };
      const request = new NextRequest('http://localhost:3000/api/votes', {
        method: 'POST',
        body: JSON.stringify(incompleteData),
      });
      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error).toBe('Invalid request');
      expect(data.code).toBe('VALIDATION_ERROR');
    });

    it('should submit successfully with no payment reference in the body', async () => {
      // Was "400 when paymentTxId is missing". Submission is free now, so the
      // absence of a payment reference is the normal case, not a rejection.
      (getSessionFromRequest as Mock).mockResolvedValue(mockSession);
      (createVote as Mock).mockResolvedValue({
        id: 'new-vote-123',
        title: validVoteData.title,
        description: validVoteData.description,
        municipality_id: validVoteData.municipality,
        creator_id: mockSession.userId,
        status: 'in_review',
        start_date: validVoteData.startDate,
        end_date: validVoteData.endDate,
        participant_count: 0,
        created_at: '2025-01-16T00:00:00Z',
        updated_at: '2025-01-16T00:00:00Z',
      });
      (createVoteOptions as Mock).mockResolvedValue([
        { id: 'opt-1', text: 'Option A', votes: 0 },
        { id: 'opt-2', text: 'Option B', votes: 0 },
      ]);

      expect(validVoteData).not.toHaveProperty('paymentTxId');

      const request = new NextRequest('http://localhost:3000/api/votes', {
        method: 'POST',
        body: JSON.stringify(validVoteData),
      });
      const response = await POST(request);

      expect(response.status).toBe(201);
      expect(verifyPaymentCompleted).not.toHaveBeenCalled();
      expect(isPaymentAlreadyUsed).not.toHaveBeenCalled();
    });

    it('should insert the proposal with status in_review', async () => {
      (getSessionFromRequest as Mock).mockResolvedValue(mockSession);
      (createVote as Mock).mockResolvedValue({
        id: 'new-vote-123',
        title: validVoteData.title,
        description: validVoteData.description,
        municipality_id: validVoteData.municipality,
        creator_id: mockSession.userId,
        status: 'in_review',
        start_date: validVoteData.startDate,
        end_date: validVoteData.endDate,
        participant_count: 0,
        created_at: '2025-01-16T00:00:00Z',
        updated_at: '2025-01-16T00:00:00Z',
      });
      (createVoteOptions as Mock).mockResolvedValue([
        { id: 'opt-1', text: 'Option A', votes: 0 },
        { id: 'opt-2', text: 'Option B', votes: 0 },
      ]);

      const request = new NextRequest('http://localhost:3000/api/votes', {
        method: 'POST',
        body: JSON.stringify(validVoteData),
      });
      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(201);
      expect(createVote).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'in_review' })
      );
      expect(data.vote.status).toBe('in_review');
    });

    it('should create vote successfully with valid data', async () => {
      (getSessionFromRequest as Mock).mockResolvedValue(mockSession);
      (createVote as Mock).mockResolvedValue({
        id: 'new-vote-123',
        title: validVoteData.title,
        description: validVoteData.description,
        municipality_id: validVoteData.municipality,
        creator_id: mockSession.userId,
        status: 'in_review',
        start_date: validVoteData.startDate,
        end_date: validVoteData.endDate,
        participant_count: 0,
        created_at: '2025-01-16T00:00:00Z',
        updated_at: '2025-01-16T00:00:00Z',
      });
      (createVoteOptions as Mock).mockResolvedValue([
        { id: 'opt-1', text: 'Option A', votes: 0 },
        { id: 'opt-2', text: 'Option B', votes: 0 },
      ]);

      const request = new NextRequest('http://localhost:3000/api/votes', {
        method: 'POST',
        body: JSON.stringify(validVoteData),
      });
      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(201);
      expect(data.vote).toBeDefined();
      expect(data.vote.id).toBe('new-vote-123');
      expect(data.vote.title).toBe('Test Vote');
      expect(data.vote.options).toHaveLength(2);
      expect(createVote).toHaveBeenCalledWith(
        expect.objectContaining({
          title: validVoteData.title,
          creator_id: mockSession.userId,
          municipality_id: validVoteData.municipality,
        })
      );
    });

    it('should still submit into in_review when startDate is in the past', async () => {
      // Was "status is active when startDate is in the past". A start date that
      // has already arrived no longer opens the vote - publication is the
      // approval's job, and `initialStatus` is only consulted there.
      (getSessionFromRequest as Mock).mockResolvedValue(mockSession);
      (createVote as Mock).mockResolvedValue({
        id: 'vote-123',
        title: 'Test',
        description: 'Test',
        municipality_id: 'tel-aviv',
        creator_id: mockSession.userId,
        status: 'in_review',
        start_date: '2024-01-01T00:00:00Z', // Past date
        end_date: '2025-12-31T23:59:59Z',
        participant_count: 0,
        created_at: '2025-01-16T00:00:00Z',
        updated_at: '2025-01-16T00:00:00Z',
      });
      (createVoteOptions as Mock).mockResolvedValue([
        { id: 'opt-1', text: 'Option A', votes: 0 },
        { id: 'opt-2', text: 'Option B', votes: 0 },
      ]);

      const pastStartData = {
        ...validVoteData,
        startDate: '2024-01-01T00:00:00Z', // Past date
      };

      const request = new NextRequest('http://localhost:3000/api/votes', {
        method: 'POST',
        body: JSON.stringify(pastStartData),
      });
      await POST(request);

      expect(createVote).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'in_review',
        })
      );
      expect(createVote).not.toHaveBeenCalledWith(
        expect.objectContaining({ status: 'active' })
      );
    });

    it('should handle database errors gracefully', async () => {
      (getSessionFromRequest as Mock).mockResolvedValue(mockSession);
      (createVote as Mock).mockRejectedValue(new Error('Database error'));

      const request = new NextRequest('http://localhost:3000/api/votes', {
        method: 'POST',
        body: JSON.stringify(validVoteData),
      });
      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(500);
      expect(data.error).toBe('Internal server error');
    });
  });
});
