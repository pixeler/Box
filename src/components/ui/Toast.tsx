import React, { useState, useEffect, useRef } from 'react';
import { toast } from '@/lib/toast';
import { RiCheckLine } from '@remixicon/react';

export const ToastContainer: React.FC = () => {
  const [mounted, setMounted] = useState(false);
  const [state, setState] = useState<'open' | 'closed'>('closed');
  const [message, setMessage] = useState('');
  const hideTimerRef = useRef<number | null>(null);
  const unmountTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const unsubscribe = toast.subscribe((msg) => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      if (unmountTimerRef.current) window.clearTimeout(unmountTimerRef.current);

      setMessage(msg);
      setMounted(true);
      setState('open');

      hideTimerRef.current = window.setTimeout(() => {
        setState('closed');
        unmountTimerRef.current = window.setTimeout(() => {
          setMounted(false);
        }, 150);
      }, 2200);
    });

    return () => {
      unsubscribe();
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      if (unmountTimerRef.current) window.clearTimeout(unmountTimerRef.current);
    };
  }, []);

  if (!mounted) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-[950] flex justify-center px-4 select-none">
      <div
        data-state={state}
        className="app-toast pointer-events-auto flex items-center gap-2 rounded-full border border-border bg-popover/95 px-3.5 py-1.5 text-[12px] font-medium text-popover-foreground shadow-xl backdrop-blur-md"
      >
        <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
          <RiCheckLine className="h-2.5 w-2.5 stroke-[2.5]" />
        </span>
        <span>{message}</span>
      </div>
    </div>
  );
};
