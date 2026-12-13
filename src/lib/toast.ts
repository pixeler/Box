export type ToastKind = 'success' | 'error' | 'info';

export interface ToastMessage {
  text: string;
  kind: ToastKind;
}

type ToastListener = (toast: ToastMessage) => void;
const listeners = new Set<ToastListener>();

const push = (text: string, kind: ToastKind) => {
  listeners.forEach((fn) => fn({ text, kind }));
};

/**
 * One toast at a time. The screen reader announces the text, so the caller only
 * has to pick the right kind: a failure must not look like a success.
 */
export const toast = {
  show(text: string, kind: ToastKind = 'success') {
    push(text, kind);
  },
  success(text: string) {
    push(text, 'success');
  },
  error(text: string) {
    push(text, 'error');
  },
  info(text: string) {
    push(text, 'info');
  },
  subscribe(listener: ToastListener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
