/**
 * A compact, model-written memory of past conversations. It lives next to the
 * chats in localStorage and is handed to every request instead of the whole
 * history, so long-running use costs a fixed number of tokens.
 */
const KEY = 'box:ai-memory';

export const MEMORY_LIMIT = 1600;

export const loadMemory = (): string => {
  try {
    return (localStorage.getItem(KEY) || '').trim().slice(0, MEMORY_LIMIT);
  } catch {
    return '';
  }
};

export const saveMemory = (memory: string): void => {
  try {
    const clean = memory.trim().slice(0, MEMORY_LIMIT);
    if (clean) localStorage.setItem(KEY, clean);
    else localStorage.removeItem(KEY);
  } catch {
    // Storage may be full or blocked; the chat still works without memory.
  }
};
