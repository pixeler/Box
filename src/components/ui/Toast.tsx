import React, { useState, useEffect, useRef } from 'react';
import { toast, type ToastKind, type ToastMessage } from '@/lib/toast';
import { RiCheckLine, RiErrorWarningLine, RiInformationLine } from '@remixicon/react';

const ICONS: Record<ToastKind, { Icon: React.ElementType; className: string }> = {
  success: { Icon: RiCheckLine, className: 'bg-emerald-500/20 text-emerald-400' },
  error: { Icon: RiErrorWarningLine, className: 'bg-rose-500/20 text-rose-400' },
  info: { Icon: RiInformationLine, className: 'bg-sky-500/20 text-sky-400' },
};

export const ToastContainer: React.FC = () => {
  const [mounted, setMounted] = useState(false);
  const [state, setState] = useState<'open' | 'closed'>('closed');
  const [current, setCurrent] = useState<ToastMessage>({ text: '', kind: 'success' });
  const hideTimerRef = useRef<number | null>(null);
  const unmountTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const unsubscribe = toast.subscribe((msg) => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      if (unmountTimerRef.current) window.clearTimeout(unmountTimerRef.current);

      setCurrent(msg);
      setMounted(true);
      setState('open');

      // A failure stays a little longer, so it is not missed.
      const visibleFor = msg.kind === 'error' ? 3200 : 2200;
      hideTimerRef.current = window.setTimeout(() => {
        setState('closed');
        unmountTimerRef.current = window.setTimeout(() => {
          setMounted(false);
        }, 150);
      }, visibleFor);
    });

    return () => {
      unsubscribe();
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      if (unmountTimerRef.current) window.clearTimeout(unmountTimerRef.current);
    };
  }, []);

  const { Icon, className: iconClassName } = ICONS[current.kind];

  // The live region stays in the page so a screen reader announces new text.
  return (
    <div
      aria-live={current.kind === 'error' ? 'assertive' : 'polite'}
      className="pointer-events-none fixed inset-x-0 top-4 z-[950] flex justify-center px-4 select-none"
    >
      {mounted && (
        <div
          data-state={state}
          data-kind={current.kind}
          role={current.kind === 'error' ? 'alert' : 'status'}
          className="app-toast pointer-events-auto flex items-center gap-2 rounded-full border border-border bg-popover/95 px-3.5 py-1.5 text-[12px] font-medium text-popover-foreground shadow-xl backdrop-blur-md"
        >
          <span
            className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full ${iconClassName}`}
          >
            <Icon className="h-2.5 w-2.5 stroke-[2.5]" />
          </span>
          <span>{current.text}</span>
        </div>
      )}
    </div>
  );
};
