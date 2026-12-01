import { useCallback, useEffect, useRef, useState } from "react";
import { prefersReducedMotion, readMotionMs } from "../utils/motion";

export type ToastVariant = "success" | "error" | "warning" | "info";

interface ToastItem {
  id: number;
  message: string;
  variant: ToastVariant;
  isOpen: boolean;
}

interface ToastProps {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}

const variantStyles: Record<
  ToastVariant,
  { icon: string; iconColor: string; accentBorder: string }
> = {
  success: {
    icon: "check_circle",
    iconColor: "text-positive",
    accentBorder: "border-l-positive",
  },
  error: {
    icon: "error",
    iconColor: "text-danger",
    accentBorder: "border-l-danger",
  },
  warning: {
    icon: "warning",
    iconColor: "text-warning",
    accentBorder: "border-l-warning",
  },
  info: {
    icon: "info",
    iconColor: "text-accent",
    accentBorder: "border-l-accent",
  },
};

export function Toast({ toasts, onDismiss }: ToastProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      role="region"
      aria-live="polite"
      className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((toast) => {
        const style = variantStyles[toast.variant];
        return (
          <div
            key={toast.id}
            role="status"
            className={`t-toast ${toast.isOpen ? "is-open" : ""} surface-overlay border-l-[3px] ${style.accentBorder} flex items-center gap-3 pl-3.5 pr-2.5 py-2.5 text-sm font-medium text-ink pointer-events-auto max-w-sm`}
          >
            <span
              className={`material-symbols-rounded text-[18px] flex-shrink-0 ${style.iconColor}`}
              data-active="true"
            >
              {style.icon}
            </span>
            <span className="flex-1 leading-snug text-[13px]">{toast.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Close"
              className="hit-target-40 flex-shrink-0 w-7 h-7 rounded-md flex items-center justify-center text-ink-muted hover:text-ink hover:bg-hover transition-colors btn-press"
            >
              <span className="material-symbols-rounded text-[16px]">close</span>
            </button>
          </div>
        );
      })}
    </div>
  );
}

let _toastId = 0;

export function useToast() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<number, number[]>>(new Map());

  const clearTimers = useCallback((id: number) => {
    const timers = timersRef.current.get(id);
    if (timers) {
      timers.forEach((t) => window.clearTimeout(t));
      timersRef.current.delete(id);
    }
  }, []);

  const dismiss = useCallback(
    (id: number) => {
      clearTimers(id);
      if (prefersReducedMotion()) {
        setToasts((prev) => prev.filter((t) => t.id !== id));
        return;
      }
      setToasts((prev) =>
        prev.map((t) => (t.id === id ? { ...t, isOpen: false } : t))
      );
      const closeMs = readMotionMs("--toast-close", 250);
      const removeTimer = window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
        clearTimers(id);
      }, closeMs);
      timersRef.current.set(id, [removeTimer]);
    },
    [clearTimers]
  );

  const showToast = useCallback(
    (message: string, variant: ToastVariant = "info", duration = 3500) => {
      const id = ++_toastId;
      const immediate = prefersReducedMotion();
      setToasts((prev) => [...prev, { id, message, variant, isOpen: immediate }]);

      if (!immediate) {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            setToasts((prev) =>
              prev.map((t) => (t.id === id ? { ...t, isOpen: true } : t))
            );
          });
        });
      }

      const autoTimer = window.setTimeout(() => {
        dismiss(id);
      }, duration);
      timersRef.current.set(id, [autoTimer]);
      return id;
    },
    [dismiss]
  );

  useEffect(() => {
    return () => {
      timersRef.current.forEach((timers) =>
        timers.forEach((t) => window.clearTimeout(t))
      );
      timersRef.current.clear();
    };
  }, []);

  return { toasts, showToast, dismissToast: dismiss };
}
