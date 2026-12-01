import React, { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useTranslation } from "../useTranslation";
import { useStore, SavingGoal } from "../store";
import { formatRupiah } from "../utils/formatters";
import { usePresenceTransition } from "../utils/motion";

interface SavingGoalModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingGoal?: SavingGoal | null;
  onSuccess: () => void;
  onNavigateToAccounts?: () => void;
}

const QUICK_GOAL_NAMES = [
  "Dana Darurat",
  "Liburan",
  "Beli Gadget",
  "Pendidikan",
  "Rumah",
];
const QUICK_AMOUNTS = [1000000, 5000000, 10000000, 20000000, 50000000];

export const SavingGoalModal: React.FC<SavingGoalModalProps> = ({
  isOpen,
  onClose,
  editingGoal,
  onSuccess,
  onNavigateToAccounts,
}) => {
  const { t, language } = useTranslation();
  const { accounts } = useStore();
  const { shouldRender, stateClass } = usePresenceTransition(
    isOpen,
    "--modal-close-dur",
    150
  );

  const [name, setName] = useState("");
  const [targetAmount, setTargetAmount] = useState<number>(0);
  const [targetAmountStr, setTargetAmountStr] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(
    null
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const savingsAccounts = accounts.filter(
    (a) => a.is_savings && !a.is_archived
  );

  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage(null);
    if (editingGoal) {
      setName(editingGoal.name);
      setTargetAmount(editingGoal.target_amount);
      setTargetAmountStr(editingGoal.target_amount.toLocaleString("id-ID"));
      setTargetDate(editingGoal.target_date || "");
      setSelectedAccountId(editingGoal.account_id);
    } else {
      setName("");
      setTargetAmount(0);
      setTargetAmountStr("");
      setTargetDate("");
      setSelectedAccountId(savingsAccounts[0]?.id ?? null);
    }
  }, [isOpen, editingGoal, accounts]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  if (!shouldRender) return null;

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, "");
    if (!raw) {
      setTargetAmount(0);
      setTargetAmountStr("");
      return;
    }
    const val = parseInt(raw, 10);
    setTargetAmount(val);
    setTargetAmountStr(val.toLocaleString("id-ID"));
  };

  const handleQuickAmount = (val: number) => {
    setTargetAmount(val);
    setTargetAmountStr(val.toLocaleString("id-ID"));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!name.trim()) {
      setErrorMessage(t("goal_name_required"));
      return;
    }
    if (targetAmount <= 0) {
      setErrorMessage(t("goal_amount_required"));
      return;
    }
    if (!selectedAccountId) {
      setErrorMessage(t("goal_no_savings_account"));
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingGoal) {
        await invoke("update_saving_goal", {
          id: editingGoal.id,
          name: name.trim(),
          targetAmount,
          targetDate: targetDate || null,
          accountId: selectedAccountId,
        });
      } else {
        await invoke("create_saving_goal", {
          name: name.trim(),
          targetAmount,
          targetDate: targetDate || null,
          accountId: selectedAccountId,
        });
      }
      onSuccess();
      onClose();
    } catch (err: unknown) {
      console.error(err);
      setErrorMessage(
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
      aria-labelledby="saving-goal-title"
      className={`t-modal-backdrop ${stateClass} fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto`}
      style={{ backgroundColor: "var(--backdrop-scrim)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`t-modal ${stateClass} surface-overlay w-full max-w-md my-auto overflow-hidden`}
      >
        <div className="px-5 py-4 border-b border-hairline flex items-center justify-between gap-3">
          <div>
            <h2
              id="saving-goal-title"
              className="font-display text-lg font-semibold text-ink"
            >
              {editingGoal
                ? t("goal_edit_title")
                : t("dash_add_goal").replace(/^\+\s*/, "")}
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              {t("goal_modal_subtitle")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("form_cancel")}
            className="hit-target-40 w-8 h-8 rounded-lg flex items-center justify-center text-ink-muted hover:text-ink hover:bg-hover btn-press"
          >
            <span className="material-symbols-rounded text-[20px]">close</span>
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-5 space-y-4 max-h-[82vh] overflow-y-auto"
        >
          {errorMessage && (
            <div className="p-3 rounded-lg bg-danger-subtle border border-danger/20 text-danger text-xs flex items-center gap-2">
              <span className="material-symbols-rounded text-[16px]">error</span>
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Goal Name */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-ink-secondary">
              {t("goal_name_label")}
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("goal_name_placeholder")}
              className="w-full h-10 px-3 rounded-lg bg-subtle border border-hairline text-sm text-ink focus:outline-none focus:bg-card focus:border-accent"
            />
            <div className="flex flex-wrap gap-1 pt-1">
              {QUICK_GOAL_NAMES.map((qName) => (
                <button
                  key={qName}
                  type="button"
                  onClick={() => setName(qName)}
                  className={`h-7 px-2.5 rounded-md border text-[11px] font-medium btn-press ${
                    name === qName
                      ? "bg-accent-subtle border-accent text-accent font-semibold"
                      : "bg-card border-hairline text-ink-secondary hover:bg-hover"
                  }`}
                >
                  {qName}
                </button>
              ))}
            </div>
          </div>

          {/* Target Amount */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-ink-secondary">
              {t("goal_target_amount_label")}
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-ink-muted">
                Rp
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={targetAmountStr}
                onChange={handleAmountChange}
                placeholder="0"
                className="w-full h-10 pl-9 pr-3 rounded-lg bg-subtle border border-hairline text-base font-display font-semibold num-tabular text-ink focus:outline-none focus:bg-card focus:border-accent"
              />
            </div>
            <div className="flex flex-wrap gap-1 pt-1">
              {QUICK_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => handleQuickAmount(amt)}
                  className={`h-7 px-2 rounded-md border text-[11px] font-medium num-tabular btn-press ${
                    targetAmount === amt
                      ? "bg-accent-subtle border-accent text-accent font-semibold"
                      : "bg-card border-hairline text-ink-secondary hover:bg-hover"
                  }`}
                >
                  {formatRupiah(amt, { compact: true, language })}
                </button>
              ))}
            </div>
          </div>

          {/* Savings Account Picker */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-ink-secondary">
              {t("goal_select_savings_account")}
            </label>
            {savingsAccounts.length === 0 ? (
              <div className="p-3.5 rounded-lg bg-warning-subtle border border-warning/25 text-xs text-ink space-y-2">
                <p>{t("goal_no_savings_account")}</p>
                {onNavigateToAccounts && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateToAccounts();
                    }}
                    className="h-8 px-3 rounded-md bg-action text-action-ink text-xs font-medium btn-press"
                  >
                    {t("goal_create_savings_account_btn")}
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {savingsAccounts.map((acc) => {
                  const isSelected = selectedAccountId === acc.id;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => setSelectedAccountId(acc.id)}
                      className={`p-2.5 rounded-lg border text-left flex flex-col gap-0.5 btn-press ${
                        isSelected
                          ? "bg-accent-subtle border-accent text-ink"
                          : "bg-card border-hairline hover:bg-hover text-ink"
                      }`}
                    >
                      <span className="text-xs font-semibold truncate">
                        {acc.name}
                      </span>
                      <span className="text-[11px] text-ink-muted num-tabular">
                        {formatRupiah(acc.current_balance)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Target Date */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-ink-secondary">
              {t("goal_target_date_label")}
            </label>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-subtle border border-hairline text-xs num-tabular text-ink focus:outline-none focus:bg-card focus:border-accent"
            />
          </div>

          <div className="pt-4 border-t border-hairline flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="h-10 px-4 rounded-lg border border-hairline bg-card hover:bg-hover text-xs font-medium text-ink-secondary hover:text-ink btn-press"
            >
              {t("form_cancel")}
            </button>
            <button
              type="submit"
              disabled={isSubmitting || savingsAccounts.length === 0}
              className="h-10 px-5 rounded-lg bg-action text-action-ink hover:bg-action-hover text-xs font-semibold btn-press disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isSubmitting ? t("action_saving") : t("goal_save_btn")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
