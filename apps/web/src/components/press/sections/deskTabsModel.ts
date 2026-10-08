/** The desk's two editions, read by the client tabs and the server that fills them. */
export type DeskTab = 'local' | 'national';

export const DESK_TABS: readonly DeskTab[] = ['local', 'national'];

/** The tab's id. */
export const deskTabId = (tab: DeskTab) => `desk-tab-${tab}`;

/** The panel a tab controls; the national one keeps the pre-tabs `#knesset-desk` anchor. */
export const deskPanelId = (tab: DeskTab) =>
  tab === 'national' ? 'knesset-desk' : 'desk-panel-local';
