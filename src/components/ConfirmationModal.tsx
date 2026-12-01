import { useEffect, useRef, useState } from "react";
import { useTranslation } from "../useTranslation";
import { usePresenceTransition } from "../utils/motion";

export interface ConfirmationModalProps {
  isOpen: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmVariant?: "danger" | "primary";
  requireTyping?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmationModal({
  isOpen,
  title,
  description,
  confirmLabel,
  cancelLabel,
  confirmVariant = "danger",
  requireTyping,
  onConfirm,
  onCancel,
}: ConfirmationModalProps) {
  const { t } = useTranslation();
  const [typedValue, setTypedValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const { shouldRender, stateClass } = usePresenceTransition(
    isOpen,
    "--modal-close-dur",
    150
  );

  useEffect(() => {
    if (isOpen) {
      setTypedValue("");
      if (requireTyping) {
        const timer = window.setTimeout(() => inputRef.current?.focus(), 100);
        return () => window.clearTimeout(timer);
      }
    }
  }, [isOpen, requireTyping]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onCancel]);

  if (!shouldRender) return null;

  const resolvedConfirmLabel = confirmLabel ?? t("confirm_del_tx_yes");
  const resolvedCancelLabel = cancelLabel ?? t("form_cancel");
  const isConfirmDisabled = requireTyping ? typedValue !== requireTyping : false;

  const confirmBtnClass =
    confirmVariant === "danger"
      ? "bg-danger text-white hover:bg-danger/90"
      : "bg-action text-action-ink hover:bg-action-hover";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      className={`t-modal-backdrop ${stateClass} fixed inset-0 z-50 flex items-center justify-center p-4`}
      style={{ backgroundColor: "var(--backdrop-scrim)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className={`t-modal ${stateClass} surface-overlay w-full max-w-sm overflow-hidden`}>
        <div className="p-5">
          <div className="flex items-start gap-3">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${
                confirmVariant === "danger"
                  ? "bg-danger-subtle text-danger"
                  : "bg-accent-subtle text-accent"
              }`}
            >
              <span className="material-symbols-rounded text-[20px]">
                {confirmVariant === "danger" ? "delete" : "info"}
              </span>
            </div>
            <div className="min-w-0 flex-1 pt-0.5">
              <h3
                id="confirm-modal-title"
                className="font-display text-base font-semibold text-ink leading-snug"
              >
                {title}
              </h3>
              {description && (
                <p className="text-[13px] text-ink-secondary leading-relaxed mt-1.5">
                  {description}
                </p>
              )}
            </div>
          </div>

          {requireTyping && (
            <div className="mt-4">
              <p className="text-xs text-ink-secondary mb-2">
                {t("confirm_type_to_continue", { keyword: requireTyping })}
              </p>
              <input
                ref={inputRef}
                type="text"
                value={typedValue}
                onChange={(e) => setTypedValue(e.target.value)}
                className="w-full h-10 px-3 border border-hairline rounded-lg bg-subtle text-sm font-mono text-ink focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition-colors"
                placeholder={requireTyping}
                autoComplete="off"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-2 mt-5 pt-4 border-t border-hairline">
            <button
              type="button"
              onClick={onCancel}
              className="h-10 px-4 rounded-lg border border-hairline bg-card text-[13px] font-medium text-ink-secondary hover:bg-hover hover:text-ink btn-press"
            >
              {resolvedCancelLabel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={isConfirmDisabled}
              className={`h-10 px-4 rounded-lg text-[13px] font-semibold btn-press disabled:opacity-40 disabled:cursor-not-allowed ${confirmBtnClass}`}
            >
              {resolvedConfirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
