import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import {
  RiAddLine,
  RiArrowDownSLine,
  RiArrowLeftUpLine,
  RiArrowRightLine,
  RiArrowUpLine,
  RiCloseLine,
  RiErrorWarningLine,
  RiExternalLinkLine,
  RiKey2Line,
  RiMessage2Line,
  RiSettings3Line,
  RiShieldCheckLine,
  RiSparklingLine,
  RiStopFill,
} from '@remixicon/react';
import { Tooltip } from '@/components/ui/tooltip';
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

const StepSummary: React.FC<{ steps: AssistantStep[] }> = ({ steps }) => {
  const [expanded, setExpanded] = useState(false);
  const okCount = steps.filter((step) => step.ok).length;
  const hasError = okCount < steps.length;

  return (
    <div className="pt-0.5">
      <button
        type="button"
        onClick={() => setExpanded((value) => !value)}
        aria-expanded={expanded}
        className="inline-flex items-center gap-1.5 rounded-[7px] border border-border/60 bg-secondary/35 px-2 py-1 text-[10.5px] font-medium text-muted-foreground transition-colors hover:bg-secondary/70 hover:text-foreground"
      >
        <span
          className={cn(
            'size-1.5 rounded-full',
            hasError ? 'bg-destructive' : 'bg-emerald-400'
          )}
        />
        <span>{okCount.toLocaleString('fa-IR')} تغییر در برنامه</span>
        <RiArrowDownSLine
          className={cn(
            'size-3.5 text-subtle transition-transform duration-150',
            expanded && 'rotate-180'
          )}
        />
      </button>

      <div data-open={expanded ? 'true' : 'false'} className="sidebar-collapse">
        <div className="sidebar-collapse-inner">
          <div className="mt-1.5 space-y-1 rounded-[8px] border border-border/60 bg-secondary/20 px-2.5 py-2">
            {steps.map((step, stepIndex) => (
              <p
                key={`${step.name}-${stepIndex}`}
                className={cn(
                  'flex items-start gap-1.5 text-[10.5px] leading-relaxed',
                  step.ok ? 'text-muted-foreground' : 'text-destructive'
                )}
              >
                <span
                  className={cn(
                    'mt-[6px] size-1.5 shrink-0 rounded-full',
                    step.ok ? 'bg-emerald-400' : 'bg-destructive'
                  )}
                />
                <span className="min-w-0">
                  <span className="font-medium text-foreground">{step.label}</span>
                  {step.summary ? ` · ${step.summary}` : ''}
                </span>
              </p>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

const entitiesOf = (steps: AssistantStep[]): AssistantEntity[] =>
  steps.reduce<AssistantEntity[]>((list, step) => {
    const entity = step.entity;
    if (!entity) return list;
    if (list.some((item) => item.kind === entity.kind && item.id === entity.id)) return list;
    return [...list, entity];
  }, []);

interface AssistantDockProps {
  /** Renders docked inside the app's utility side panel instead of a floating corner bubble. */
  embedded?: boolean;
  onClose?: () => void;
  /** Hides the floating bubble while a full-screen window such as Settings is open. */
  hidden?: boolean;
}

/**
 * The assistant: either docked cleanly inside the desktop utility panel or
 * floating in the corner on mobile. Everything it does to the app is listed
 * under the reply, with a chip that opens the task or note it just touched.
 */
export const AssistantDock: React.FC<AssistantDockProps> = ({
  embedded = false,
  onClose,
  hidden = false,
}) => {
  const [open, setOpen] = useState(embedded);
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
  const [panelMounted, setPanelMounted] = useState(open);

  useEffect(() => {
    if (open) {
      setPanelMounted(true);
      return;
    }
    const timer = window.setTimeout(() => setPanelMounted(false), 140);
    return () => window.clearTimeout(timer);
  }, [open]);

  // Keep the composer textarea height synced with its content.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [input, open, view]);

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
    if (embedded || !open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [embedded, open]);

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
      toast.error('کپی نشد؛ دستی انتخاب کن');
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

  const showPanel = embedded || panelMounted;

  const panelSection = (
        <section
          dir="rtl"
          aria-label="دستیار باکس"
          className={cn(
            embedded
              ? 'flex h-full min-h-0 w-full flex-col overflow-hidden text-foreground'
              : 'assistant-dock-panel pointer-events-auto flex h-[min(600px,calc(100dvh-116px))] w-[min(410px,calc(100vw-24px))] flex-col overflow-hidden rounded-[14px] border border-border bg-popover/98 text-popover-foreground shadow-2xl backdrop-blur-xl',
            !embedded && (open ? 'assistant-panel-in' : 'assistant-panel-out')
          )}
        >
          <header className="flex h-12 shrink-0 items-center gap-1.5 border-b border-border/60 px-3">
            <button
              type="button"
              onClick={() => act('wink', 650)}
              aria-label="جعبهٔ دستیار"
              className="flex size-7 shrink-0 items-center justify-center rounded-[7px] transition-transform hover:scale-105 active:scale-95"
            >
              <AssistantMark className="size-6" mood={mood} />
            </button>

            <Popover.Root open={historyOpen} onOpenChange={setHistoryOpen}>
              <Popover.Trigger asChild>
                <button
                  type="button"
                  aria-label="فهرست گفتگوها"
                  className={cn(
                    'flex h-7 min-w-0 flex-1 items-center gap-1 rounded-[7px] px-1.5 text-right transition-colors hover:bg-foreground/[0.06]',
                    historyOpen && 'bg-foreground/[0.08]'
                  )}
                >
                  <span className="min-w-0 truncate text-[12.5px] font-semibold text-foreground">
                    {view === 'settings' ? 'تنظیمات دستیار' : chatTitle}
                  </span>
                  <RiArrowDownSLine
                    className={cn(
                      'size-3.5 shrink-0 text-subtle transition-transform duration-150',
                      historyOpen && 'rotate-180'
                    )}
                  />
                </button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  dir="rtl"
                  side="bottom"
                  align="start"
                  sideOffset={8}
                  className="z-[420] w-[290px] rounded-[10px] border border-border bg-popover p-1 text-popover-foreground shadow-2xl outline-none"
                >
                  <div className="flex items-center justify-between px-2 pb-1 pt-1.5">
                    <span className="text-[10.5px] font-medium text-subtle">گفتگوها</span>
                    <button
                      type="button"
                      onClick={startNewChat}
                      className="inline-flex items-center gap-1 rounded-[5px] px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                    >
                      <RiAddLine className="size-3" />
                      تازه
                    </button>
                  </div>

                  <div className="max-h-[270px] overflow-y-auto py-0.5">
                    {chatGroups.length === 0 && (
                      <p className="px-2 py-3 text-[11px] leading-relaxed text-subtle">
                        هنوز گفتگویی ذخیره نشده است.
                      </p>
                    )}
                    {chatGroups.map((group) => (
                      <div key={group.label} className="mb-1">
                        <p className="px-2 py-1 text-[10px] font-medium text-subtle">
                          {group.label}
                        </p>
                        {group.items.map((chat) => (
                          <button
                            key={chat.id}
                            type="button"
                            onClick={() => openChat(chat)}
                            className={cn(
                              'flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-right transition-colors hover:bg-secondary',
                              chat.id === activeChatId
                                ? 'bg-secondary/80 text-foreground'
                                : 'text-muted-foreground hover:text-foreground'
                            )}
                          >
                            <RiMessage2Line className="size-3.5 shrink-0 text-subtle" />
                            <span className="min-w-0 flex-1 truncate text-[12px]">
                              {chat.title}
                            </span>
                            <span className="shrink-0 text-[10px] tabular-nums text-subtle">
                              {chatTime(chat)}
                            </span>
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>

                  <div className="mt-1 flex items-center justify-between gap-2 border-t border-border/60 px-2 pb-1 pt-1.5">
                    <span className="flex min-w-0 items-center gap-1.5 text-[10px] text-subtle">
                      <RiSparklingLine className="size-3 shrink-0" />
                      <span className="truncate">
                        {memory
                          ? `حافظه فعال · ${memory.length.toLocaleString('fa-IR')} نویسه`
                          : 'حافظه خالی است'}
                      </span>
                    </span>
                    {memory && (
                      <button
                        type="button"
                        onClick={() => {
                          setMemory('');
                          saveMemory('');
                        }}
                        className="shrink-0 rounded px-1.5 py-0.5 text-[10px] text-subtle transition-colors hover:bg-destructive/10 hover:text-destructive"
                      >
                        پاک کردن
                      </button>
                    )}
                  </div>
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>

            <div className="flex shrink-0 items-center gap-0.5">
              {view === 'settings' && configured && (
                <Tooltip content="بازگشت به گفتگو" side="bottom">
                  <button
                    type="button"
                    onClick={() => setView('chat')}
                    className="flex size-7 items-center justify-center rounded-[7px] text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
                    aria-label="بازگشت به گفتگو"
                  >
                    <RiArrowRightLine className="size-4" />
                  </button>
                </Tooltip>
              )}
              <Tooltip content="گفتگوی تازه" side="bottom">
                <button
                  type="button"
                  onClick={startNewChat}
                  className="flex size-7 items-center justify-center rounded-[7px] text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
                  aria-label="گفتگوی تازه"
                >
                  <RiAddLine className="size-4" />
                </button>
              </Tooltip>
              <Tooltip content="تنظیمات دستیار" side="bottom">
                <button
                  type="button"
                  onClick={() => setView(view === 'settings' ? 'chat' : 'settings')}
                  className={cn(
                    'flex size-7 items-center justify-center rounded-[7px] text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground',
                    view === 'settings' && 'bg-foreground/[0.08] text-foreground'
                  )}
                  aria-label="تنظیمات دستیار"
                >
                  <RiSettings3Line className="size-[15px]" />
                </button>
              </Tooltip>
              <Tooltip content="بستن" side="bottom">
                <button
                  type="button"
                  onClick={() => (embedded ? onClose?.() : setOpen(false))}
                  className="flex size-7 items-center justify-center rounded-[7px] text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
                  aria-label="بستن دستیار"
                >
                  <RiCloseLine className="size-4" />
                </button>
              </Tooltip>
            </div>
          </header>

          {view === 'settings' ? (
            <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
              <AssistantSettings showIntro={!configured} onSaved={handleSaved} />
            </div>
          ) : (
            <>
              <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
                {selection && (
                  <div className="mb-3 rounded-[10px] border border-border/80 bg-secondary/40 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-medium text-muted-foreground">متن انتخاب‌شده</span>
                      <button
                        type="button"
                        onClick={() => setSelection(null)}
                        aria-label="برداشتن متن انتخاب‌شده"
                        className="flex size-5 items-center justify-center rounded-[5px] text-subtle transition-colors hover:bg-secondary hover:text-foreground"
                      >
                        <RiCloseLine className="size-3.5" />
                      </button>
                    </div>
                    <p className="mt-1.5 max-h-20 overflow-y-auto whitespace-pre-wrap rounded-[7px] bg-background/50 px-2.5 py-1.5 text-[11px] leading-relaxed text-muted-foreground">
                      {selection.length > 320 ? `${selection.slice(0, 320)}…` : selection}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1">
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
                          className="rounded-[6px] border border-border/70 bg-background/50 px-2 py-1 text-[10.5px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                        >
                          {action}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {!configured && visibleMessages.length === 0 ? (
                  <div className="flex min-h-full flex-col items-center justify-center px-2 py-6 text-center">
                    <AssistantMark className="size-12" mood="curious" />
                    <h2 className="mt-3 font-darvish text-[19px] font-semibold text-foreground">
                      سلام، من دستیار باکس‌ام
                    </h2>
                    <p className="mt-1.5 max-w-[290px] text-[12px] leading-6 text-muted-foreground">
                      کارها و یادداشت‌هایت را می‌بینم، برنامه می‌چینم و تغییرها را مستقیم ذخیره می‌کنم.
                    </p>

                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setView('settings')}
                        className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-primary px-3.5 text-[11.5px] font-semibold text-primary-foreground transition-opacity hover:opacity-90"
                      >
                        <RiKey2Line className="size-3.5" />
                        اتصال کلید API
                      </button>
                      <a
                        href={preset.keyUrl || 'https://aistudio.google.com/app/apikey'}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-8 items-center gap-1 rounded-[8px] border border-border/80 bg-secondary/40 px-3 text-[11.5px] font-medium text-foreground transition-colors hover:bg-secondary"
                      >
                        کلید رایگان Gemini
                        <RiExternalLinkLine className="size-3 text-subtle" />
                      </a>
                    </div>

                    <p className="mt-4 inline-flex items-center gap-1.5 text-[10.5px] text-subtle">
                      <RiShieldCheckLine className="size-3.5 text-emerald-400" />
                      کلید خصوصی فقط روی همین دستگاه ذخیره می‌شود
                    </p>
                  </div>
                ) : visibleMessages.length === 0 && !busy ? (
                  <div className="flex min-h-full flex-col justify-between py-2">
                    <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
                      <AssistantMark className="size-12" mood={mood} />
                      <h2 className="mt-3 font-darvish text-[19px] font-semibold text-foreground">
                        از کجا شروع کنیم؟
                      </h2>
                      <p className="mt-1 text-[11.5px] text-subtle">
                        کارها، یادداشت‌ها و برنامه‌ات آماده است
                      </p>
                    </div>

                    <div className="space-y-1">
                      {SUGGESTIONS.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() => void send(suggestion)}
                          className="group/sug flex w-full items-center justify-between gap-2 rounded-[8px] border border-border/50 bg-secondary/20 px-3 py-2 text-right text-[12px] text-muted-foreground transition-colors hover:border-border hover:bg-secondary/60 hover:text-foreground"
                        >
                          <span className="min-w-0 truncate">{suggestion}</span>
                          <RiArrowLeftUpLine className="size-3.5 shrink-0 text-subtle opacity-60 transition-opacity group-hover/sug:opacity-100" />
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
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
                          {turnSteps.length > 0 && <StepSummary steps={turnSteps} />}
                        </div>
                      );
                    })}

                    {busy && (
                      <div className="flex items-center gap-2 px-0.5 py-1 text-[11.5px] text-muted-foreground">
                        <span className="size-2 animate-pulse rounded-full bg-foreground/60" />
                        <span>{steps.length > 0 ? steps[steps.length - 1].label : 'در حال فکر کردن…'}</span>
                      </div>
                    )}

                    {error && (
                      <p className="flex items-start gap-2 rounded-[8px] border border-destructive/25 bg-destructive/10 px-3 py-2 text-[11.5px] leading-relaxed text-destructive">
                        <RiErrorWarningLine className="mt-0.5 size-3.5 shrink-0" />
                        <span>{error}</span>
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Unified Antigravity composer box */}
              <div className="shrink-0 px-3 pb-3 pt-1">
                {configured ? (
                  <div className="assistant-composer-box flex flex-col rounded-[11px] border border-border/80 bg-secondary/35 transition-colors focus-within:border-foreground/25">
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
                        selection ? 'با این متن چه کار کنم؟' : 'هر چیزی بپرس یا بساز…'
                      }
                      className="max-h-[120px] min-h-[40px] w-full resize-none bg-transparent px-3 pb-1 pt-2.5 text-[12.5px] leading-relaxed text-foreground outline-none placeholder:text-subtle"
                    />
                    <div className="flex items-center justify-between gap-2 px-2 pb-2 pt-1">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <ModelPicker config={config} onChange={setConfig} side="top" />
                        {tokens > 0 && (
                          <Tooltip
                            content="مصرف توکن این گفتگو بر اساس گزارش سرویس مدل"
                            side="top"
                          >
                            <span className="shrink-0 rounded-[5px] px-1.5 py-0.5 text-[10px] tabular-nums text-subtle">
                              {tokens.toLocaleString('fa-IR')} توکن
                            </span>
                          </Tooltip>
                        )}
                      </div>

                      {busy ? (
                        <Tooltip content="توقف پاسخ" side="top">
                          <button
                            type="button"
                            onClick={() => abortRef.current?.abort()}
                            className="flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground transition-colors hover:bg-secondary/80"
                            aria-label="توقف"
                          >
                            <RiStopFill className="size-3.5" />
                          </button>
                        </Tooltip>
                      ) : (
                        <Tooltip content="ارسال (Enter)" side="top" disabled={!input.trim()}>
                          <button
                            type="button"
                            onClick={() => void send(input)}
                            disabled={!input.trim()}
                            className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-30"
                            aria-label="ارسال"
                          >
                            <RiArrowUpLine className="size-4" />
                          </button>
                        </Tooltip>
                      )}
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setView('settings')}
                    className="flex h-9 w-full items-center justify-center gap-1.5 rounded-[10px] border border-border/80 bg-secondary/45 px-3 text-[12px] font-medium text-foreground transition-colors hover:bg-secondary"
                  >
                    <RiKey2Line className="size-3.5 text-muted-foreground" />
                    تنظیم کلید API برای شروع گفتگو
                  </button>
                )}
              </div>
            </>
          )}
        </section>
  );

  if (embedded) {
    return panelSection;
  }

  if (hidden) {
    return null;
  }

  return (
    <div
      dir="rtl"
      className="pointer-events-none fixed bottom-0 right-0 z-[300] flex flex-col items-start gap-2.5 p-3 pb-7 max-sm:pb-[82px] md:pr-[calc(var(--app-sidebar-width,280px)+14px)] md:pb-7"
    >
      {showPanel && panelSection}

      <Tooltip content={open ? 'بستن دستیار' : 'دستیار باکس'} side="left" sideOffset={8}>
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
            'pointer-events-auto group relative flex size-[46px] items-center justify-center transition-transform duration-200 hover:scale-[1.07] active:scale-95',
            open && 'scale-95'
          )}
        >
          <AssistantMark
            className="size-full drop-shadow-[0_8px_16px_rgba(0,0,0,0.4)]"
            mood={mood}
          />
        </button>
      </Tooltip>
    </div>
  );
};
