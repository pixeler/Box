/**
 * One notification for "the database changed outside the UI". Views that keep
 * their own copy of the data (the day screen, the notebook) listen for it, so a
 * write from the assistant or from an MCP client shows up immediately.
 */
export const DATA_CHANGED_EVENT = 'box:data-changed';

export function notifyDataChanged(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(DATA_CHANGED_EVENT));
}
