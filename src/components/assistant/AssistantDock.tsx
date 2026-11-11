import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import {
  RiAddLine,
  RiArrowDownSLine,
  RiArrowRightLine,
  RiCheckLine,
  RiCloseLine,
  RiErrorWarningLine,
  RiExternalLinkLine,
  RiKey2Line,
  RiMessage2Line,
  RiSendPlane2Line,
  RiSettings3Line,
  RiShieldCheckLine,
  RiSparklingLine,
  RiStopCircleLine,
  RiTimeLine,
} from '@remixicon/react';
import { AssistantMark, type AssistantMood } from './AssistantMark';
import { AssistantMessage } from './AssistantMessage';
import { ModelPicker } from './ModelPicker';
import { AssistantSettings } from './AssistantSettings';
import {
  isAiConfigured,
  loadAiConfig,
  providerPreset,
  type AiConfig,
} from '@/lib/ai/config';
import {
  compressMemory,
  runAssistant,
  type AssistantEntity,
  type AssistantStep,
} from '@/lib/ai/client';
import { loadMemory, saveMemory } from '@/lib/ai/memory';
import {
  NEW_CHAT_TITLE,
  loadChats,
  makeChat,
  saveChats,
  titleFromText,
  type ChatMessage,
  type StoredChat,
} from '@/lib/ai/chats';
import { navigate } from '@/lib/router';
import { toast } from '@/lib/toast';
import { cn } from '@/lib/utils';

const SUGGESTIONS = [
  'امروز چه کارهایی دارم؟',
  'برای یک کمپین تبلیغاتی برنامه و تسک بساز',
  'این هفته چه کاری عقب افتاده؟',
  'یک یادداشت برای اهداف این ماه بساز',
];

const chatTime = (chat: StoredChat): string => {
  const sameDay =
    new Date(chat.updatedAt).toDateString() === new Date(Date.now()).toDateString();
  return sameDay
    ? new Date(chat.updatedAt).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })
    : new Date(chat.updatedAt).toLocaleDateString('fa-IR', { day: 'numeric', month: 'short' });
};

const entitiesOf = (steps: AssistantStep[]): AssistantEntity[] =>
  steps.reduce<AssistantEntity[]>((list, step) => {
    const entity = step.entity;
    if (!entity) return list;
    if (list.some((item) => item.kind === entity.kind && item.id === entity.id)) return list;
    return [...list, entity];
  }, []);

/**
 * The assistant: one floating box in the corner of the app. It stays a face
 * until asked for something, and its first screen is a friendly invitation —
 * not a settings form. Everything it does to the app is listed under the reply,
 * with a chip that opens the task or note it just touched.
 */
export const AssistantDock: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'chat' | 'settings'>('chat');
  const [config, setConfig] = useState<AiConfig>(() => loadAiConfig());
  // Saved conversations, most recent first. The panel always has one open.
  const [chats, setChats] = useState<StoredChat[]>(() => {
    const stored = loadChats();
    return stored.length ? stored : [makeChat()];
  });
  const [activeChatId, setActiveChatId] = useState<string>(() => chats[0]?.id ?? '');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => chats[0]?.messages ?? []);
  const [steps, setSteps] = useState<AssistantStep[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Tokens this chat has used, as reported by the service. 0 hides the chip. */
  const [tokens, setTokens] = useState(() => chats[0]?.tokens ?? 0);
  /** A compact summary carried between chats so long use stays cheap. */
  const [memory, setMemory] = useState(() => loadMemory());
  /** Note text the person selected and sent here to be worked on. */
  const [selection, setSelection] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [busyFlip, setBusyFlip] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const typingTimer = useRef<number | null>(null);
  /** Message count at the last memory compression, so it does not run every turn. */
  const compressedAt = useRef(0);

  const configured = isAiConfigured(config);

  // The box is alive: it thinks while the model works, greets a click, peers
  // when the panel is open or the pointer is over it, winks when poked, nods
  // when a change lands and frowns when something fails.
  const [mood, setMood] = useState<AssistantMood>('idle');
  const [hovered, setHovered] = useState(false);
  const [acting, setActing] = useState<AssistantMood | null>(null);
  const [sleepy, setSleepy] = useState(false);
  const lastTouchRef = useRef(Date.now());

  useEffect(() => {
    if (acting) {
      setMood(acting);
      return;
    }
    setMood(
      busy
        ? busyFlip
          ? 'curious'
          : 'thinking'
        : typing
          ? 'typing'
          : hovered || open
            ? 'curious'
            : sleepy
              ? 'sleepy'
              : 'idle'
    );
  }, [acting, busy, busyFlip, hovered, open, sleepy, typing]);

  // While a request runs the face changes between thinking and peeking.
  useEffect(() => {
    if (!busy) {
      setBusyFlip(false);
      return;
    }
    const timer = window.setInterval(() => setBusyFlip((value) => !value), 2200);
    return () => window.clearInterval(timer);
  }, [busy]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSleepy(!busy && !open && Date.now() - lastTouchRef.current > 45000);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [busy, open]);

  const act = useCallback((moodName: AssistantMood, ms = 900) => {
    lastTouchRef.current = Date.now();
    setSleepy(false);
    setActing(moodName);
    window.setTimeout(() => setActing(null), ms);
  }, []);

  // Settings may be opened from elsewhere in the app (the note editor's "ask
  // AI" action, for one).
  useEffect(() => {
    const openAssistant = (event: Event) => {
      const detail = (event as CustomEvent<{ view?: 'chat' | 'settings' }>).detail;
      setOpen(true);
      setView(detail?.view === 'settings' ? 'settings' : 'chat');
      setConfig(loadAiConfig());
      lastTouchRef.current = Date.now();
      act('wink', 700);
    };
    window.addEventListener('box:open-assistant', openAssistant);
    return () => window.removeEventListener('box:open-assistant', openAssistant);
  }, [act]);

  // Selected note text arrives here, so the person chooses what to do with it.
  useEffect(() => {
    const askAboutSelection = (event: Event) => {
      const detail = (event as CustomEvent<{ text?: string }>).detail;
      const text = (detail?.text ?? '').trim();
      setOpen(true);
      setView('chat');
      setSelection(text || null);
      act(text ? 'curious' : 'wink', 700);
      window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 120);
    };
    window.addEventListener('box:ask-ai', askAboutSelection);
    return () => window.removeEventListener('box:ask-ai', askAboutSelection);
  }, [act]);

  const openPanel = useCallback(() => {
    setOpen(true);
    setView('chat');
    setSelection(null);
    act('happy', 800);
    window.setTimeout(
      () => (isAiConfigured(loadAiConfig()) ? inputRef.current?.focus({ preventScroll: true }) : undefined),
      80
    );
  }, [act]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const node = listRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [open, messages, steps, busy, view]);

  const openEntity = useCallback(
    (entity: AssistantEntity) => {
      act('nod', 700);
      if (entity.kind === 'task') {
        window.dispatchEvent(new CustomEvent('box:open-task', { detail: { id: entity.id } }));
        return;
      }
      if (entity.kind === 'project') {
        navigate({ tab: 'notebook', folderId: entity.id, noteId: null });
        return;
      }
      navigate({ tab: 'notebook', folderId: 'all_notes', noteId: entity.id });
    },
    [act]
  );

  /** Writes the open conversation back to its place in the saved list. */
  const commit = useCallback(
    (nextMessages: ChatMessage[], nextTokens: number, titleSeed?: string) => {
      setChats((previous) => {
        const now = Date.now();
        const existing = previous.find((chat) => chat.id === activeChatId);
        const current: StoredChat = {
          id: activeChatId,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
          messages: nextMessages,
          tokens: nextTokens,
          title:
            existing && existing.title !== NEW_CHAT_TITLE
              ? existing.title
              : titleSeed
                ? titleFromText(titleSeed)
                : NEW_CHAT_TITLE,
        };
        const list = [current, ...previous.filter((chat) => chat.id !== activeChatId)].sort(
          (a, b) => b.updatedAt - a.updatedAt
        );
        saveChats(list);
        return list;
      });
    },
    [activeChatId]
  );

  const openChat = useCallback((chat: StoredChat) => {
    setActiveChatId(chat.id);
    setMessages(chat.messages ?? []);
    setTokens(chat.tokens ?? 0);
    setSteps([]);
    setError(null);
    setHistoryOpen(false);
    setView('chat');
    setSelection(null);
  }, []);

  const startNewChat = useCallback(() => {
    if (busy) return;
    const fresh = makeChat();
    setChats((previous) => {
      // A conversation is only saved once it has something in it.
      const list = previous.filter((chat) => chat.messages.length > 0);
      saveChats(list);
      return list;
    });
    setActiveChatId(fresh.id);
    setMessages([]);
    setTokens(0);
    setSteps([]);
    setError(null);
    setView('chat');
    setHistoryOpen(false);
    setSelection(null);
    compressedAt.current = 0;
    window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 80);
  }, [busy]);

  const chatGroups = useMemo(() => {
    const startOfDay = (ms: number) => {
      const date = new Date(ms);
      date.setHours(0, 0, 0, 0);
      return date.getTime();
    };
    const today = startOfDay(Date.now());
    const buckets: { label: string; items: StoredChat[] }[] = [
      { label: 'امروز', items: [] },
      { label: 'دیروز', items: [] },
      { label: '۷ روز گذشته', items: [] },
      { label: 'قدیمی‌تر', items: [] },
    ];
    chats
      .filter((chat) => chat.messages.length > 0)
      .forEach((chat) => {
        const days = Math.round((today - startOfDay(chat.updatedAt)) / 86_400_000);
        const index = days <= 0 ? 0 : days === 1 ? 1 : days < 7 ? 2 : 3;
        buckets[index].items.push(chat);
      });
    return buckets.filter((bucket) => bucket.items.length > 0);
  }, [chats]);

  const send = async (raw: string) => {
    const text = raw.trim();
    if (!text || busy) return;
    if (!configured) {
      setView('settings');
      return;
    }

    setError(null);
    setInput('');
    setBusy(true);
    setSteps([]);

    const attached = selection;
    setSelection(null);
    const history = messages;

    const turnSteps: AssistantStep[] = [];
    const controller = new AbortController();
    abortRef.current = controller;

    setMessages([...history, { role: 'user', content: text }]);

    try {
      const result = await runAssistant({
        config,
        messages: history,
        userText: text,
        memory,
        context: attached || undefined,
        signal: controller.signal,
        onStep: (step) => {
          turnSteps.push(step);
          setSteps((previous) => [...previous, step]);
        },
      });
      const nextTokens = tokens + (result.tokens ?? 0);
      setTokens(nextTokens);
      const last = result.messages.length - 1;
      const nextMessages: ChatMessage[] = result.messages.map((message, index) =>
        index === last && message.role === 'assistant'
          ? { ...message, steps: turnSteps }
          : message
      );
      setMessages(nextMessages);
      commit(nextMessages, nextTokens, text);
      act(
        turnSteps.some((step) => !step.ok)
          ? 'oops'
          : turnSteps.length
            ? 'nod'
            : Math.random() > 0.5
              ? 'grin'
              : 'wink',
        800
      );

      // Once a chat gets long, fold the older part into the compact memory so
      // the next request ships a summary instead of the whole transcript.
      if (nextMessages.length >= 12 && nextMessages.length - compressedAt.current >= 6) {
        compressedAt.current = nextMessages.length;
        const transcript = nextMessages
          .filter(
            (message) =>
              (message.role === 'user' || message.role === 'assistant') && message.content
          )
          .map((message) => `${message.role === 'user' ? 'کاربر' : 'دستیار'}: ${message.content}`)
          .join('\n')
          .slice(-6000);
        void compressMemory(config, memory, transcript)
          .then((next) => {
            setMemory(next);
            saveMemory(next);
          })
          .catch(() => undefined);
      }
    } catch (caught) {
      const failed: ChatMessage[] = [...history, { role: 'user', content: text }];
      setMessages(failed);
      commit(failed, tokens, text);
      if ((caught as Error)?.name !== 'AbortError') {
        setError(caught instanceof Error ? caught.message : 'درخواست انجام نشد.');
        act('oops', 900);
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  };

  const handleSaved = (next: AiConfig) => {
    setConfig(next);
    setView('chat');
    act('happy', 800);
    window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 80);
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.show('کپی شد');
    } catch {
      toast.show('کپی نشد؛ دستی انتخاب کن');
    }
  };

  const activeChat = chats.find((chat) => chat.id === activeChatId);
  const chatTitle = activeChat?.title ?? NEW_CHAT_TITLE;

  const visibleMessages = messages.filter(
    (message) =>
      (message.role === 'user' || message.role === 'assistant') &&
      Boolean(message.content && message.content.trim())
  );

  const preset = providerPreset(config.provider);

  return (
    <div
      dir="rtl"
      className="pointer-events-none fixed bottom-0 right-0 z-[300] flex flex-col items-start gap-3 p-3 pb-4 max-sm:pb-[76px] md:pr-[calc(var(--app-sidebar-width,280px)+16px)] md:pb-5"
    >
      {open && (
        <section
          dir="rtl"
          aria-label="دستیار باکس"
          className="assistant-panel-in pointer-events-auto flex h-[min(610px,calc(100dvh-140px))] w-[min(400px,calc(100vw-24px))] flex-col overflow-hidden rounded-3xl border border-border/70 bg-card/95 shadow-2xl backdrop-blur-xl"
        >
          <header className="shrink-0 border-b border-border/60">
            <div className="flex items-center gap-2.5 px-3 py-2.5">
              <button
                type="button"
                onClick={() => act('wink', 650)}
                aria-label="جعبهٔ دستیار"
                className="shrink-0 rounded-xl transition-transform hover:scale-110 active:scale-95"
              >
                <AssistantMark className="size-8" mood={mood} />
              </button>
              <Popover.Root open={historyOpen} onOpenChange={setHistoryOpen}>
                <Popover.Trigger asChild>
                  <button
                    type="button"
                    aria-label="فهرست گفتگوها"
                    className="flex min-w-0 flex-1 items-center gap-1 rounded-lg px-1.5 py-1 text-right transition-colors hover:bg-secondary"
                  >
                    <span className="min-w-0 flex-1 truncate text-[12.5px] font-bold text-foreground">
                      {view === 'settings' ? 'تنظیمات دستیار' : chatTitle}
                    </span>
                    <RiArrowDownSLine className="size-3.5 shrink-0 text-muted-foreground" />
                  </button>
                </Popover.Trigger>
                <Popover.Portal>
                  <Popover.Content
                    dir="rtl"
                    side="bottom"
                    align="start"
                    sideOffset={8}
                    className="z-[420] w-[300px] rounded-2xl border border-border/70 bg-card/98 p-1.5 shadow-2xl backdrop-blur-xl"
                  >
                    <p className="px-2 pb-1 pt-1 text-[10px] font-semibold text-muted-foreground">
                      گفتگوها
                    </p>
                    <div className="max-h-[300px] overflow-y-auto">
                      {chatGroups.length === 0 && (
                        <p className="px-2 py-3 text-[10.5px] leading-relaxed text-muted-foreground">
                          هنوز گفتگویی ذخیره نشده؛ اولین پیام را بفرست.
                        </p>
                      )}
                      {chatGroups.map((group) => (
                        <div key={group.label} className="mb-1">
                          <p className="px-2 py-1 text-[9px] font-semibold text-muted-foreground/80">
                            {group.label}
                          </p>
                          {group.items.map((chat) => (
                            <button
                              key={chat.id}
                              type="button"
                              onClick={() => openChat(chat)}
                              className={cn(
                                'flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-right transition-colors hover:bg-secondary',
                                chat.id === activeChatId && 'bg-secondary/70'
                              )}
                            >
                              <RiMessage2Line className="size-3.5 shrink-0 text-muted-foreground" />
                              <span className="min-w-0 flex-1 truncate text-[11px] text-foreground">
                                {chat.title}
                              </span>
                              <span className="shrink-0 text-[9px] text-muted-foreground">
                                {chatTime(chat)}
                              </span>
                            </button>
                          ))}
                        </div>
                      ))}
                    </div>
                    <div className="mx-1 mb-1 flex items-center justify-between gap-2 rounded-xl bg-secondary/30 px-2 py-1.5">
                      <span className="flex min-w-0 items-center gap-1 text-[9.5px] text-muted-foreground">
                        <RiSparklingLine className="size-3 shrink-0 text-primary" />
                        <span className="truncate">
                          {memory
                            ? `حافظهٔ فشرده فعال · ${memory.length.toLocaleString('fa-IR')} نویسه`
                            : 'حافظه هنوز خالی است'}
                        </span>
                      </span>
                      {memory && (
                        <button
                          type="button"
                          onClick={() => {
                            setMemory('');
                            saveMemory('');
                          }}
                          className="shrink-0 text-[9px] text-muted-foreground transition-colors hover:text-destructive"
                        >
                          پاک کن
                        </button>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-1 border-t border-border/50 p-1">
                      <button
                        type="button"
                        onClick={startNewChat}
                        className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-primary/10 px-2 py-1.5 text-[10.5px] font-semibold text-primary transition-colors hover:bg-primary/15"
                      >
                        <RiAddLine className="size-3.5" />
                        گفتگوی تازه
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setHistoryOpen(false);
                          setView('settings');
                        }}
                        className="flex items-center gap-1 rounded-xl px-2 py-1.5 text-[10.5px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                      >
                        <RiSettings3Line className="size-3.5" />
                        تنظیمات
                      </button>
                    </div>
                  </Popover.Content>
                </Popover.Portal>
              </Popover.Root>
              {view === 'settings' && configured && (
                <button
                  type="button"
                  onClick={() => setView('chat')}
                  className="flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  aria-label="بازگشت به گفتگو"
                >
                  <RiArrowRightLine className="size-4" />
                </button>
              )}
              <button
                type="button"
                onClick={startNewChat}
                className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                aria-label="گفتگوی تازه"
                title="گفتگوی تازه"
              >
                <RiAddLine className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setView(view === 'settings' ? 'chat' : 'settings')}
                className={cn(
                  'flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground',
                  view === 'settings' && 'bg-secondary text-foreground'
                )}
                aria-label="تنظیمات دستیار"
              >
                <RiSettings3Line className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                aria-label="بستن دستیار"
              >
                <RiCloseLine className="size-4" />
              </button>
            </div>

            {view === 'chat' && configured && (
              <div className="flex items-center gap-1.5 border-t border-border/40 px-2.5 py-1.5">
                <ModelPicker config={config} onChange={setConfig} />
                {tokens > 0 && (
                  <span
                    title="مصرف توکن این گفتگو، بر اساس گزارش خود سرویس مدل؛ اگر سرویس مصرف را گزارش نکند این عدد نمایش داده نمی‌شود."
                    className="flex shrink-0 items-center gap-1 rounded-full bg-secondary/40 px-2 py-1 text-[9.5px] text-muted-foreground"
                  >
                    <RiTimeLine className="size-3" />
                    <span dir="ltr" className="font-semibold text-foreground">
                      {tokens.toLocaleString('fa-IR')}
                    </span>
                    توکن
                  </span>
                )}
              </div>
            )}
          </header>

          {view === 'settings' ? (
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              <AssistantSettings showIntro={!configured} onSaved={handleSaved} />
            </div>
          ) : (
            <>
              <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
                {selection && (
                  <div className="mb-3 rounded-2xl border border-primary/30 bg-primary/5 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] font-semibold text-primary">متن انتخاب‌شده</p>
                      <button
                        type="button"
                        onClick={() => setSelection(null)}
                        aria-label="برداشتن متن انتخاب‌شده"
                        className="flex size-5 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                      >
                        <RiCloseLine className="size-3.5" />
                      </button>
                    </div>
                    <p className="mt-1 max-h-24 overflow-y-auto whitespace-pre-wrap rounded-lg bg-card/70 px-2 py-1.5 text-[10.5px] leading-relaxed text-muted-foreground">
                      {selection.length > 320 ? `${selection.slice(0, 320)}…` : selection}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {[
                        'بهتر بنویس',
                        'خلاصه کن',
                        'بازنویسی رسمی',
                        'تحقیق کن',
                        'ترجمه به انگلیسی',
                      ].map((action) => (
                        <button
                          key={action}
                          type="button"
                          onClick={() => void send(action)}
                          className="rounded-full border border-primary/25 bg-card px-2 py-1 text-[10px] text-foreground transition-colors hover:border-primary/50 hover:bg-primary/10"
                        >
                          {action}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {!configured && visibleMessages.length === 0 ? (
                  <div className="space-y-3">
                    <div className="rounded-2xl border border-primary/25 bg-primary/5 p-3.5">
                      <div className="mb-2 flex items-center gap-2">
                        <AssistantMark className="size-11 shrink-0" mood="curious" />
                        <div>
                          <p className="text-[12.5px] font-bold text-foreground">
                            سلام، من جعبهٔ باکس‌ام.
                          </p>
                          <p className="text-[10.5px] text-muted-foreground">
                            آماده‌ام؛ فقط کلیدت را وصل کن.
                          </p>
                        </div>
                      </div>
                      <p className="text-[11.5px] leading-relaxed text-foreground">
                        کارها، یادداشت‌ها و پروژه‌هایت را می‌بینم: برایت برنامه می‌چینم، تسک و
                        یادداشت و پوشه می‌سازم و هرچه را لازم باشد ویرایش می‌کنم. تغییرها همان
                        لحظه در برنامه ذخیره می‌شوند.
                      </p>
                      <ul className="mt-2 space-y-1 text-[10.5px] leading-relaxed text-muted-foreground">
                        <li className="flex items-start gap-1.5">
                          <RiSparklingLine className="mt-0.5 size-3 shrink-0 text-primary" />
                          کارهای امروز و عقب‌افتاده‌ها را مرتب می‌کنم.
                        </li>
                        <li className="flex items-start gap-1.5">
                          <RiSparklingLine className="mt-0.5 size-3 shrink-0 text-primary" />
                          تسک را به یادداشت وصل می‌کنم و پوشه می‌سازم.
                        </li>
                        <li className="flex items-start gap-1.5">
                          <RiSparklingLine className="mt-0.5 size-3 shrink-0 text-primary" />
                          برای یک هدف، برنامهٔ چندمرحله‌ای می‌نویسم.
                        </li>
                      </ul>
                    </div>

                    <div className="rounded-2xl border border-border/60 bg-secondary/25 p-3">
                      <p className="flex items-center gap-1.5 text-[11px] font-bold text-foreground">
                        <RiShieldCheckLine className="size-3.5 text-emerald-500" />
                        با کلید خودت کار می‌کنم، خصوصی
                      </p>
                      <p className="mt-1 text-[10.5px] leading-relaxed text-muted-foreground">
                        درخواست‌ها مستقیم از همین دستگاه به سرویس مدل می‌روند؛ کلید فقط در همین
                        برنامه ذخیره می‌شود و به هیچ سرور دیگری فرستاده نمی‌شود. داده‌هایت هم فقط
                        وقتی که خودت بخواهی، در همان درخواست استفاده می‌شود.
                      </p>
                      <p className="mt-1.5 text-[10.5px] leading-relaxed text-muted-foreground">
                        Google AI Studio (Gemini) سطح رایگان سخاوتمندانه‌ای دارد و OpenRouter
                        مجموعاً چند مدل رایگان می‌دهد. یکی را بگیر و همین‌جا بچسبان.
                      </p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setView('settings')}
                          className="flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-[11px] font-bold text-primary-foreground transition-opacity hover:opacity-90"
                        >
                          <RiKey2Line className="size-3.5" />
                          افزودن کلید API
                        </button>
                        <a
                          href={preset.keyUrl || 'https://aistudio.google.com/app/apikey'}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1 rounded-xl border border-border/70 px-2.5 py-2 text-[10.5px] font-semibold text-foreground transition-colors hover:bg-secondary"
                        >
                          کلید رایگان Gemini
                          <RiExternalLinkLine className="size-3 text-muted-foreground" />
                        </a>
                      </div>
                    </div>
                  </div>
                ) : visibleMessages.length === 0 && !busy ? (
                  <div className="space-y-3">
                    <div className="rounded-2xl border border-border/60 bg-secondary/35 p-3">
                      <p className="mb-1 flex items-center gap-1.5 text-[12px] font-bold text-foreground">
                        <AssistantMark className="size-5" mood="happy" />
                        آماده‌ام. بگو چه می‌خواهی؟
                      </p>
                      <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                        می‌توانم کار بسازم، یادداشت بنویسم، پوشه درست کنم، تسک را به یادداشت وصل
                        کنم یا برنامهٔ هفته را مرتب کنم. هر چیزی که بسازم، همان‌جا لینکش را
                        می‌بینی و با یک کلیک باز می‌شود.
                      </p>
                      <p className="mt-1.5 text-[10px] text-muted-foreground">
                        مدل: {preset.label} · {config.model}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {SUGGESTIONS.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() => void send(suggestion)}
                          className="rounded-full border border-border/70 bg-card px-2.5 py-1.5 text-[11px] text-foreground transition-colors hover:border-primary/50 hover:bg-primary/5"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {visibleMessages.map((message, index) => {
                      const turnSteps = message.role === 'assistant' ? message.steps ?? [] : [];
                      return (
                        <div key={`${message.role}-${index}`} className="space-y-1.5">
                          <AssistantMessage
                            role={message.role === 'user' ? 'user' : 'assistant'}
                            text={message.content ?? ''}
                            entities={entitiesOf(turnSteps)}
                            onOpenEntity={openEntity}
                            onCopy={copy}
                          />
                          {turnSteps.length > 0 && (
                            <div className="me-auto w-full max-w-[92%] space-y-1 rounded-2xl border border-border/50 bg-secondary/20 p-2">
                              <p className="flex items-center gap-1 text-[9.5px] font-semibold text-muted-foreground">
                                <RiCheckLine className="size-3 text-emerald-500" />
                                {turnSteps.filter((step) => step.ok).length} تغییر در برنامه
                              </p>
                              {turnSteps.map((step, stepIndex) => (
                                <p
                                  key={`${step.name}-${stepIndex}`}
                                  className={cn(
                                    'flex items-start gap-1.5 text-[10px] leading-relaxed',
                                    step.ok ? 'text-muted-foreground' : 'text-destructive'
                                  )}
                                >
                                  <span
                                    className={cn(
                                      'mt-[5px] size-1.5 shrink-0 rounded-full',
                                      step.ok ? 'bg-emerald-500' : 'bg-destructive'
                                    )}
                                  />
                                  <span className="min-w-0">
                                    <span className="font-medium text-foreground">{step.label}</span>
                                    {' · '}
                                    {step.summary}
                                  </span>
                                </p>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {busy && (
                      <div className="me-auto flex max-w-[92%] items-center gap-2 rounded-2xl rounded-bl-md border border-border/60 bg-card px-3 py-2 text-[10.5px] text-muted-foreground">
                        <span className="flex gap-0.5">
                          <span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.2s]" />
                          <span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.1s]" />
                          <span className="size-1.5 animate-bounce rounded-full bg-primary" />
                        </span>
                        {steps.length > 0 ? steps[steps.length - 1].label : 'در حال فکر کردن…'}
                      </div>
                    )}

                    {error && (
                      <p className="flex items-start gap-1.5 rounded-xl bg-destructive/10 p-2.5 text-[11px] leading-relaxed text-destructive">
                        <RiErrorWarningLine className="mt-0.5 size-3.5 shrink-0" />
                        {error}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="shrink-0 border-t border-border/60 p-2.5">
                {configured ? (
                  <div className="flex items-end gap-1.5">
                    <textarea
                      ref={inputRef}
                      value={input}
                      onChange={(event) => {
                        setInput(event.target.value);
                        setTyping(true);
                        if (typingTimer.current) window.clearTimeout(typingTimer.current);
                        typingTimer.current = window.setTimeout(() => setTyping(false), 1100);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && !event.shiftKey) {
                          event.preventDefault();
                          void send(input);
                        }
                      }}
                      rows={1}
                      placeholder={
                        selection ? 'با این متن چه کار کنم؟' : 'چی لازم داری؟ (Enter برای ارسال)'
                      }
                      className="max-h-28 min-h-[38px] flex-1 resize-none rounded-2xl border border-border/70 bg-secondary/40 px-3 py-2 text-[12px] leading-relaxed text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-primary/60"
                    />
                    {busy ? (
                      <button
                        type="button"
                        onClick={() => abortRef.current?.abort()}
                        className="flex size-[38px] shrink-0 items-center justify-center rounded-2xl bg-secondary text-foreground transition-colors hover:bg-secondary/70"
                        aria-label="توقف"
                      >
                        <RiStopCircleLine className="size-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void send(input)}
                        disabled={!input.trim()}
                        className="flex size-[38px] shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
                        aria-label="ارسال"
                      >
                        <RiSendPlane2Line className="size-4 -scale-x-100" />
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setView('settings')}
                    className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-primary/30 bg-primary/5 px-3 py-2.5 text-[11.5px] font-bold text-primary transition-colors hover:bg-primary/10"
                  >
                    <RiKey2Line className="size-3.5" />
                    برای شروع، کلید API را وصل کن
                  </button>
                )}
              </div>
            </>
          )}
        </section>
      )}

      <button
        type="button"
        onClick={() => {
          lastTouchRef.current = Date.now();
          setSleepy(false);
          if (open) {
            setOpen(false);
            act('curious', 600);
          } else {
            openPanel();
          }
        }}
        onPointerEnter={() => {
          setHovered(true);
          lastTouchRef.current = Date.now();
          setSleepy(false);
        }}
        onPointerLeave={() => setHovered(false)}
        aria-label={open ? 'بستن دستیار' : 'باز کردن دستیار باکس'}
        aria-expanded={open}
        className={cn(
          'pointer-events-auto group relative flex size-[62px] items-center justify-center transition-transform duration-200 hover:scale-110 active:scale-95',
          open && 'scale-95'
        )}
      >
        <AssistantMark
          className="size-full drop-shadow-[0_10px_20px_rgba(0,0,0,0.35)]"
          mood={mood}
        />
      </button>
    </div>
  );
};
