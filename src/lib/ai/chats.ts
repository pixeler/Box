/**
 * Saved assistant conversations. One small store shared by the live panel and
 * the history list; the title is taken from the first thing the person asked,
 * which is what the conversation becomes about anyway.
 */
import type { AiMessage, AssistantStep } from './client';

export interface ChatMessage extends AiMessage {
  steps?: AssistantStep[];
}

export interface StoredChat {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
  tokens: number;
}

const CHATS_KEY = 'box:ai-chats';
export const NEW_CHAT_TITLE = 'گفتگوی تازه';
export const MAX_CHATS = 40;

const newId = (): string => {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
};

export const makeChat = (): StoredChat => {
  const now = Date.now();
  return { id: newId(), title: NEW_CHAT_TITLE, createdAt: now, updatedAt: now, messages: [], tokens: 0 };
};

/** A short, readable title from the first request. */
export const titleFromText = (text: string): string => {
  const clean = text
    .replace(/[*#`>\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return NEW_CHAT_TITLE;
  return clean.length > 42 ? `${clean.slice(0, 42).trimEnd()}…` : clean;
};

export const loadChats = (): StoredChat[] => {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CHATS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is StoredChat =>
          Boolean(
            item &&
              typeof item === 'object' &&
              typeof (item as StoredChat).id === 'string' &&
              Array.isArray((item as StoredChat).messages)
          )
      )
      .map((chat) => ({
        id: chat.id,
        title: typeof chat.title === 'string' && chat.title.trim() ? chat.title : NEW_CHAT_TITLE,
        createdAt: Number(chat.createdAt) || Date.now(),
        updatedAt: Number(chat.updatedAt) || Date.now(),
        tokens: Number(chat.tokens) || 0,
        messages: chat.messages,
      }))
      .filter((chat) => chat.messages.length > 0)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_CHATS);
  } catch {
    return [];
  }
};

export const saveChats = (chats: StoredChat[]): void => {
  try {
    localStorage.setItem(CHATS_KEY, JSON.stringify(chats.slice(0, MAX_CHATS)));
  } catch {
    /* Storage full or disabled: the open chat works, it just stops persisting. */
  }
};
