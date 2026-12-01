import React, { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useStore } from "../store";
import { useTranslation } from "../useTranslation";
import { formatRupiah, getLocalTodayIso } from "../utils/formatters";
import { usePresenceTransition } from "../utils/motion";

interface TransferModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  defaultSourceAccountId?: number | null;
  defaultDestinationAccountId?: number | null;
  defaultGoalId?: number | null;
  onCreateGoalRequested?: () => void;
}

export const TransferModal: React.FC<TransferModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  defaultSourceAccountId,
  defaultDestinationAccountId,
  defaultGoalId,
  onCreateGoalRequested,
}) => {
  const { accounts, savingGoals } = useStore();
  const { t } = useTranslation();
  const { shouldRender, stateClass } = usePresenceTransition(
    isOpen,
    "--modal-close-dur",
    150
  );

  const activeAccounts = accounts.filter((a) => !a.is_archived);

  const [fromAccountId, setFromAccountId] = useState<number>(1);
  const [toAccountId, setToAccountId] = useState<number>(1);
  const [amount, setAmount] = useState<string>("");
  const [selectedGoalId, setSelectedGoalId] = useState<number | null>(null);
  const [note, setNote] = useState<string>("");
  const [transferDate, setTransferDate] = useState<string>(() => getLocalTodayIso());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setAmount("");
    setNote("");
    setTransferDate(getLocalTodayIso());

    const src =
      defaultSourceAccountId ??
      activeAccounts.find((a) => !a.is_savings)?.id ??
      activeAccounts[0]?.id ??
      1;
    setFromAccountId(src);

    const dest =
      defaultDestinationAccountId ??
      activeAccounts.find((a) => a.is_savings && a.id !== src)?.id ??
      activeAccounts.find((a) => a.id !== src)?.id ??
      src;
    setToAccountId(dest);
    setSelectedGoalId(defaultGoalId ?? null);
  }, [isOpen, defaultSourceAccountId, defaultDestinationAccountId, defaultGoalId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  if (!shouldRender) return null;

  const fromAccount = accounts.find((a) => a.id === fromAccountId);
  const toAccount = accounts.find((a) => a.id === toAccountId);
  const isFromSavings = fromAccount?.is_savings ?? false;
  const isToSavings = toAccount?.is_savings ?? false;
  const isSavingsToSavings = isFromSavings && isToSavings;

  const relevantSavingsAccountId = isToSavings
    ? toAccountId
    : isFromSavings
    ? fromAccountId
    : null;
  const relevantGoals = savingGoals.filter(
    (g) => g.account_id === relevantSavingsAccountId
  );

  const numericAmount = parseInt(amount.replace(/[^0-9]/g, ""), 10) || 0;
  const selectedGoal = savingGoals.find((g) => g.id === selectedGoalId);
  const isOverdrawingGoal =
    isFromSavings && selectedGoal && numericAmount > selectedGoal.current_amount;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (numericAmount <= 0) {
      setErrorMsg(t("err_amount_positive"));
      return;
    }
    if (fromAccountId === toAccountId) {
      setErrorMsg(t("transfer_same_account_error"));
      return;
    }
    if (isSavingsToSavings) {
      setErrorMsg(t("transfer_savings_to_savings_blocked"));
      return;
    }
    if ((isToSavings || isFromSavings) && !selectedGoalId) {
      setErrorMsg(
        isToSavings
          ? t("transfer_goal_for_deposit")
          : t("transfer_goal_for_withdrawal")
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await invoke("create_transfer", {
        fromAccountId,
        toAccountId,
        amount: numericAmount,
        transferDate,
        note: note.trim() || null,
        savingGoalId: isToSavings || isFromSavings ? selectedGoalId : null,
      });
      onSuccess();
      onClose();
    } catch (err: unknown) {
      console.error(err);
      setErrorMsg(
        typeof err === "string"
          ? err
          : err instanceof Error
          ? err.message
          : t("tx_save_error")
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="transfer-modal-title"
      className={`t-modal-backdrop ${stateClass} fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto`}
      style={{ backgroundColor: "var(--backdrop-scrim)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`t-modal ${stateClass} surface-overlay w-full max-w-lg my-auto overflow-hidden`}>
        <div className="px-5 py-4 border-b border-hairline flex items-center justify-between gap-3">
          <div>
            <h2
              id="transfer-modal-title"
              className="font-display text-lg font-semibold text-ink"
            >
              {t("transfer_title")}
            </h2>
            {(isToSavings || isFromSavings) && selectedGoal && (
              <p className="text-xs text-ink-secondary mt-0.5">
                {isToSavings
                  ? t("transfer_history_deposit", { goal: selectedGoal.name })
                  : t("transfer_history_withdrawal", { goal: selectedGoal.name })}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("form_cancel")}
            className="hit-target-40 w-8 h-8 rounded-lg flex items-center justify-center text-ink-muted hover:text-ink hover:bg-hover transition-colors btn-press"
          >
            <span className="material-symbols-rounded text-[20px]">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-danger-subtle border border-danger/20 text-danger text-xs flex items-center gap-2">
              <span className="material-symbols-rounded text-[16px] shrink-0">error</span>
              <span>{errorMsg}</span>
            </div>
          )}

          {isSavingsToSavings && (
            <div className="p-3 rounded-lg bg-warning-subtle border border-warning/25 text-warning text-xs flex items-start gap-2">
              <span className="material-symbols-rounded text-[16px] shrink-0">warning</span>
              <span>{t("transfer_savings_to_savings_blocked")}</span>
            </div>
          )}

          <div className="space-y-2">
            <label className="block text-xs font-medium text-ink-secondary">
              {t("transfer_from_account")}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {activeAccounts.map((acc) => {
                const isSelected = acc.id === fromAccountId;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => {
                      setFromAccountId(acc.id);
                      if (acc.id === toAccountId) {
                        const alt = activeAccounts.find((a) => a.id !== acc.id);
                        if (alt) setToAccountId(alt.id);
                      }
                      setSelectedGoalId(null);
                    }}
                    className={`p-2.5 rounded-lg border text-left flex flex-col gap-0.5 btn-press ${
                      isSelected
                        ? "bg-accent-subtle border-accent text-ink"
                        : "bg-card border-hairline hover:bg-hover text-ink"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold truncate">{acc.name}</span>
                      {acc.is_savings && (
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-subtle border border-hairline text-ink-secondary">
                          {t("acc_badge_savings")}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-ink-muted num-tabular">
                      {formatRupiah(acc.current_balance)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-ink-secondary">
              {t("transfer_to_account")}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {activeAccounts.map((acc) => {
                const isSelected = acc.id === toAccountId;
                const isSame = acc.id === fromAccountId;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    disabled={isSame}
                    onClick={() => {
                      setToAccountId(acc.id);
                      setSelectedGoalId(null);
                    }}
                    className={`p-2.5 rounded-lg border text-left flex flex-col gap-0.5 btn-press ${
                      isSame
                        ? "opacity-40 cursor-not-allowed bg-subtle border-hairline"
                        : isSelected
                        ? "bg-accent-subtle border-accent text-ink"
                        : "bg-card border-hairline hover:bg-hover text-ink"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold truncate">{acc.name}</span>
                      {acc.is_savings && (
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-subtle border border-hairline text-ink-secondary">
                          {t("acc_badge_savings")}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-ink-muted num-tabular">
                      {formatRupiah(acc.current_balance)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {(isToSavings || isFromSavings) && !isSavingsToSavings && (
            <div className="p-3.5 rounded-lg bg-subtle border border-hairline space-y-2">
              <label className="block text-xs font-medium text-ink">
                {isToSavings
                  ? t("transfer_goal_for_deposit")
                  : t("transfer_goal_for_withdrawal")}
              </label>
              {relevantGoals.length === 0 ? (
                <div className="text-xs text-ink-secondary flex flex-col gap-2">
                  <span>{t("transfer_no_goals_in_savings")}</span>
                  {onCreateGoalRequested && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onCreateGoalRequested();
                      }}
                      className="self-start h-8 px-3 rounded-md bg-action text-action-ink font-medium text-xs hover:bg-action-hover btn-press"
                    >
                      {t("transfer_create_goal_btn")}
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {relevantGoals.map((g) => {
                    const isSelected = g.id === selectedGoalId;
                    const pct =
                      g.target_amount > 0
                        ? Math.min(100, (g.current_amount / g.target_amount) * 100)
                        : 0;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setSelectedGoalId(g.id)}
                        className={`p-2.5 rounded-lg border text-left btn-press ${
                          isSelected
                            ? "bg-accent-subtle border-accent"
                            : "bg-card border-hairline hover:bg-hover"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-semibold text-ink truncate">
                            {g.name}
                          </span>
                          <span className="text-[11px] font-medium num-tabular text-accent">
                            {Math.round(pct)}%
                          </span>
                        </div>
                        <div className="w-full bg-hairline h-1 rounded-full overflow-hidden mb-1">
                          <div
                            className="bg-accent h-full rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[11px] text-ink-muted num-tabular">
                          {formatRupiah(g.current_amount)} / {formatRupiah(g.target_amount)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {isOverdrawingGoal && (
                <div className="p-2.5 rounded-md bg-warning-subtle border border-warning/25 text-warning text-xs flex items-center gap-1.5">
                  <span className="material-symbols-rounded text-[16px] shrink-0">info</span>
                  <span>
                    {t("transfer_soft_warning_overdraw", {
                      amount: formatRupiah(selectedGoal?.current_amount || 0),
                    })}
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="space-y-2">
            <label className="block text-xs font-medium text-ink-secondary">
              {t("transfer_amount")}
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-display font-semibold text-sm text-ink-muted">
                Rp
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={amount ? parseInt(amount, 10).toLocaleString("id-ID") : ""}
                onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))}
                placeholder="0"
                className="w-full h-11 pl-10 pr-4 rounded-lg bg-subtle border border-hairline focus:outline-none focus:bg-card focus:border-accent focus:ring-2 focus:ring-accent/15 text-lg font-display font-semibold num-tabular text-ink"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[50000, 100000, 250000, 500000, 1000000].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setAmount(String(numericAmount + val))}
                  className="h-7 px-2.5 rounded-md border border-hairline bg-card hover:bg-hover text-xs font-medium num-tabular text-ink-secondary hover:text-ink btn-press"
                >
                  +{val >= 1000000 ? `${val / 1000000}jt` : `${val / 1000}k`}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-ink-secondary">
                {t("transfer_date")}
              </label>
              <input
                type="date"
                value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-subtle border border-hairline focus:outline-none focus:bg-card focus:border-accent text-xs font-medium num-tabular text-ink"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-ink-secondary">
                {t("transfer_note")}
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t("transfer_note_placeholder")}
                className="w-full h-10 px-3 rounded-lg bg-subtle border border-hairline focus:outline-none focus:bg-card focus:border-accent text-sm text-ink placeholder:text-ink-muted/60"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-hairline flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-lg border border-hairline bg-card text-[13px] font-medium text-ink-secondary hover:bg-hover hover:text-ink btn-press"
            >
              {t("form_cancel")}
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isSavingsToSavings || numericAmount <= 0}
              className="h-10 px-5 rounded-lg bg-action text-action-ink text-[13px] font-semibold hover:bg-action-hover btn-press disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isSubmitting ? t("action_saving") : t("form_save")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
