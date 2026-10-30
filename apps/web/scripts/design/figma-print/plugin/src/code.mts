/**
 * The plugin's main thread (docs/FIGMA_PRINT.md §3.3, §10). It opens the
 * panel, which decodes the plan this build carries and posts it; the main
 * thread proves it, prints it on the print the file last showed, and prints
 * again whenever the panel asks for a print. One print runs at a time; a
 * request during a print runs after it.
 */
import type { PlanBundle, PrintName } from '../../plan/schema.mts';
import { readBundle } from './bundle.mts';
import { capturesOn, removeCaptures } from './captures.mts';
import { messageOf } from './failure.mts';
import { ENTRY, read } from './keys.mts';
import { isToMain, type ToUi } from './messages.mts';
import { preparePages, type Pages } from './pages.mts';
import { progressSender, sendPngs, sendReport } from './receiver.mts';
import { printPlan } from './run.mts';
import { isPrintName, PRINTS, SETTINGS } from './settings.mts';
import { createTurns } from './slice.mts';

interface Session {
  bundle: PlanBundle | null;
  pages: Pages | null;
  print: PrintName | null;
  running: boolean;
  queued: PrintName | null;
}

const session: Session = { bundle: null, pages: null, print: null, running: false, queued: null };

const tell = (message: ToUi): void => {
  figma.ui.postMessage(message);
};

/** The editor's turns between slices, handed over through the panel (slice.mts). */
const turns = createTurns((turn) => {
  tell({ type: 'turn', turn });
});

const showState = (): void => {
  tell({
    type: 'state',
    prints: PRINTS,
    print: session.print,
    plan: session.bundle ? { revision: session.bundle.revision, commit: session.bundle.stamp.commit, measuredAt: session.bundle.stamp.measuredAt } : null,
    running: session.running,
  });
};

/** The print the file last showed, or the first one the settings name. */
function storedPrint(): PrintName | null {
  const stored = read(figma.root, ENTRY.print);
  return isPrintName(stored) && PRINTS.includes(stored) ? stored : (PRINTS[0] ?? null);
}

/** Tells the receiver: the report, then the PNGs once it took the report. */
async function deliver(bundle: PlanBundle, printed: Awaited<ReturnType<typeof printPlan>>): Promise<void> {
  const filed = await sendReport(bundle.file.receiver, printed.report);
  if (filed.isErr()) {
    tell({ type: 'receiver', ok: false, message: `the report did not reach the receiver: ${filed.error}` });
    return;
  }
  const pngs = await sendPngs(bundle.file.receiver, bundle.revision, printed.frames);
  const failed = pngs.failures.length === 0 ? '' : `; ${String(pngs.failures.length)} failed: ${pngs.failures.join('; ')}`;
  tell({ type: 'receiver', ok: pngs.failures.length === 0, message: `the receiver filed the report and ${String(pngs.sent)} PNGs${failed}` });
}

async function printOnce(bundle: PlanBundle, print: PrintName): Promise<void> {
  session.print = print;
  showState();
  const step = progressSender(bundle.file.receiver, bundle.revision);
  const printed = await printPlan(
    bundle,
    print,
    (done, total, label) => {
      tell({ type: 'progress', done, total, label });
      step(done, total, label);
    },
    turns.next,
  );
  session.pages = printed.pages ?? session.pages;
  tell({ type: 'report', report: printed.report });
  if (session.pages) tell({ type: 'captures', captures: capturesOn(session.pages) });
  await deliver(bundle, printed);
}

async function request(print: PrintName): Promise<void> {
  const { bundle } = session;
  if (!bundle) return;
  if (session.running) {
    session.queued = print;
    return;
  }
  session.running = true;
  try {
    let next: PrintName | null = print;
    while (next) {
      session.queued = null;
      await printOnce(bundle, next);
      next = session.queued;
    }
  } finally {
    session.running = false;
    showState();
  }
}

async function accept(value: unknown): Promise<void> {
  const bundle = readBundle(value, figma.fileKey);
  if (bundle.isErr()) {
    tell({ type: 'fatal', message: bundle.error });
    return;
  }
  session.bundle = bundle.value;
  const print = storedPrint();
  if (!print) {
    tell({ type: 'fatal', message: 'the settings name no print this plugin knows' });
    return;
  }
  await request(print);
}

async function remove(ids: readonly string[]): Promise<void> {
  const { bundle } = session;
  if (!bundle || session.running) {
    tell({ type: 'removed', removed: 0, kept: ids.length });
    return;
  }
  const pages = session.pages ?? (await preparePages(bundle.file)).unwrapOr(null);
  if (!pages) {
    tell({ type: 'removed', removed: 0, kept: ids.length });
    return;
  }
  session.pages = pages;
  const result = await removeCaptures(ids, pages);
  figma.commitUndo();
  tell({ type: 'removed', ...result });
  tell({ type: 'captures', captures: capturesOn(pages) });
}

async function handle(message: unknown): Promise<void> {
  if (!isToMain(message)) return;
  switch (message.type) {
    case 'plan':
      return accept(message.bundle);
    case 'decode-failed':
      tell({ type: 'fatal', message: `the plan this build carries does not decode: ${message.message}` });
      return;
    case 'print':
      return isPrintName(message.print) ? request(message.print) : undefined;
    case 'remove-captures':
      return remove(message.ids);
    case 'resume':
      turns.resume(message.turn);
      return;
  }
}

figma.showUI(__html__, { title: SETTINGS.panel.title, width: SETTINGS.panel.width, height: SETTINGS.panel.height, themeColors: true });
figma.ui.onmessage = (message: unknown) => {
  handle(message).catch((error: unknown) => {
    tell({ type: 'fatal', message: messageOf(error) });
  });
};
showState();
