import React, { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useTranslation } from "../useTranslation";
import {
  Category,
  SavingGoal,
  Transaction,
  BudgetOverview,
  Account,
} from "../store";
import { getCategoryIcon } from "../utils/categoryIcons";
import {
  formatRupiah,
  getLocalOffsetIso,
  getLocalTodayIso,
} from "../utils/formatters";
import { usePresenceTransition, useSlidingTabs } from "../utils/motion";

export type CatatMode = "expense" | "income" | "transfer";

interface TransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingTx?: Transaction | null;
  initialMode?: CatatMode;
  onSave: (data: {
    amount: number;
    type: "income" | "expense";
    categoryId: number;
    note: string;
    date: string;
    savingGoalId: number | null;
    accountId?: number | null;
  }) => Promise<void>;
  onTransferSuccess?: () => void;
  onCreateGoalRequested?: () => void;
  categories: Category[];
  savingGoals: SavingGoal[];
  budgetOverview: BudgetOverview | null;
  accounts: Account[];
}

export function TransactionModal({
  isOpen,
  onClose,
  editingTx,
  initialMode = "expense",
  onSave,
  onTransferSuccess,
  onCreateGoalRequested,
  categories,
  savingGoals,
  budgetOverview,
  accounts,
}: TransactionModalProps) {
  const { t, language } = useTranslation();

  const { shouldRender, stateClass } = usePresenceTransition(
    isOpen,
    "--modal-close-dur",
    150
  );

  const [mode, setMode] = useState<CatatMode>("expense");
  const [selectedGroup, setSelectedGroup] = useState<"fixed" | "wants">("fixed");
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null);

  // Transfer-specific state
  const [fromAccountId, setFromAccountId] = useState<number | null>(null);
  const [toAccountId, setToAccountId] = useState<number | null>(null);
  const [selectedGoalId, setSelectedGoalId] = useState<number | null>(null);

  // Shared amount / date / note
  const [amount, setAmount] = useState<number>(0);
  const [amountStr, setAmountStr] = useState<string>("");
  const [date, setDate] = useState<string>("");
  const [dateMode, setDateMode] = useState<"today" | "yesterday" | "custom">("today");
  const [note, setNote] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const activeAccounts = accounts.filter((a) => !a.is_archived);

  const { containerRef: tabsRef, pillRef: tabsPillRef } = useSlidingTabs(
    mode,
    `${isOpen}-${Boolean(editingTx)}-${language}`
  );

  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage(null);

    const today = getLocalTodayIso();
    const yesterday = getLocalOffsetIso(-1);
    const defaultDaily =
      activeAccounts.find((a) => a.is_default && !a.is_savings) ??
      activeAccounts.find((a) => !a.is_savings) ??
      activeAccounts[0] ??
      null;
    const defaultSavings = activeAccounts.find((a) => a.is_savings) ?? null;
    const fallbackDest =
      defaultSavings ??
      activeAccounts.find((a) => a.id !== defaultDaily?.id) ??
      null;

    if (editingTx) {
      const cat = categories.find((c) => c.id === editingTx.category_id);
      if (editingTx.transaction_type === "income") {
        setMode("income");
      } else {
        setMode("expense");
        setSelectedGroup(cat?.group_type === "wants" ? "wants" : "fixed");
      }
      setSelectedCategoryId(editingTx.category_id);
      setSelectedGoalId(editingTx.saving_goal_id ?? null);
      setSelectedAccountId(editingTx.account_id ?? defaultDaily?.id ?? null);
      setAmount(editingTx.amount);
      setAmountStr(editingTx.amount.toLocaleString("id-ID"));
      setDate(editingTx.transaction_date);
      setNote(editingTx.note || "");

      if (editingTx.transaction_date === today) setDateMode("today");
      else if (editingTx.transaction_date === yesterday) setDateMode("yesterday");
      else setDateMode("custom");
    } else {
      setMode(initialMode);
      setSelectedGroup("fixed");
      setSelectedCategoryId(null);
      setSelectedGoalId(null);
      setAmount(0);
      setAmountStr("");
      setDate(today);
      setDateMode("today");
      setNote("");
      setSelectedAccountId(defaultDaily?.id ?? null);
      setFromAccountId(defaultDaily?.id ?? null);
      setToAccountId(fallbackDest?.id ?? null);
    }
  }, [isOpen, editingTx, initialMode, categories, accounts]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  if (!shouldRender) return null;

  const handleModeChange = (nextMode: CatatMode) => {
    if (editingTx && nextMode === "transfer") return;
    setMode(nextMode);
    setSelectedCategoryId(null);
    setErrorMessage(null);
    if (nextMode === "transfer") {
      if (!fromAccountId) {
        const daily =
          activeAccounts.find((a) => !a.is_savings) ?? activeAccounts[0] ?? null;
        setFromAccountId(daily?.id ?? null);
      }
      if (!toAccountId || toAccountId === fromAccountId) {
        const dest =
          activeAccounts.find((a) => a.is_savings && a.id !== fromAccountId) ??
          activeAccounts.find((a) => a.id !== fromAccountId) ??
          null;
        setToAccountId(dest?.id ?? null);
      }
    }
  };

  const handleAddNominal = (addValue: number) => {
    const next = Math.max(0, (amount || 0) + addValue);
    setAmount(next);
    setAmountStr(next > 0 ? next.toLocaleString("id-ID") : "");
  };

  const handleAmountInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawDigits = e.target.value.replace(/\D/g, "");
    if (!rawDigits) {
      setAmount(0);
      setAmountStr("");
      return;
    }
    const val = parseInt(rawDigits, 10);
    setAmount(val);
    setAmountStr(val.toLocaleString("id-ID"));
  };

  const handleDateModeChange = (modeVal: "today" | "yesterday" | "custom") => {
    setDateMode(modeVal);
    if (modeVal === "today") setDate(getLocalTodayIso());
    else if (modeVal === "yesterday") setDate(getLocalOffsetIso(-1));
  };

  const getCategoryRemainingInfo = (
    catId: number
  ): { period: "weekly" | "monthly"; remaining: number } | null => {
    if (!budgetOverview) return null;
    const all = [
      ...budgetOverview.fixed.categories,
      ...budgetOverview.wants.categories,
      ...budgetOverview.savings.categories,
    ];
    const item = all.find((c) => c.category_id === catId);
    if (!item || item.effective_limit === 0) return null;
    return { period: item.period, remaining: item.remaining };
  };

  // Transfer derived flags
  const fromAccount = accounts.find((a) => a.id === fromAccountId) ?? null;
  const toAccount = accounts.find((a) => a.id === toAccountId) ?? null;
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
  const selectedGoal = savingGoals.find((g) => g.id === selectedGoalId) ?? null;
  const isOverdrawingGoal =
    mode === "transfer" &&
    isFromSavings &&
    selectedGoal !== null &&
    amount > selectedGoal.current_amount;

  // Categories for expense / income
  const filteredCategories = categories.filter((c) => {
    if (mode === "expense") {
      return (
        c.transaction_type === "expense" &&
        c.group_type === selectedGroup &&
        c.name !== "Tabungan" &&
        c.name !== "Investasi"
      );
    }
    if (mode === "income") {
      return c.transaction_type === "income";
    }
    return false;
  });

  // Accounts selectable for expense / income
  const txAccounts = accounts.filter(
    (a) => (!a.is_archived && !a.is_savings) || a.id === selectedAccountId
  );

  // Overdraw warning for daily expense
  const selectedTxAccount = accounts.find((a) => a.id === selectedAccountId);
  const showAccountOverdrawWarning =
    mode === "expense" &&
    selectedTxAccount &&
    amount > 0 &&
    amount > selectedTxAccount.current_balance;

  // Form validity
  const isTransferValid =
    amount > 0 &&
    date.trim() !== "" &&
    fromAccountId !== null &&
    toAccountId !== null &&
    fromAccountId !== toAccountId &&
    !isSavingsToSavings &&
    (!(isToSavings || isFromSavings) || selectedGoalId !== null);

  const isTxValid =
    amount > 0 && date.trim() !== "" && selectedCategoryId !== null;

  const isFormValid = mode === "transfer" ? isTransferValid : isTxValid;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFormValid || isSubmitting) return;

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      if (mode === "transfer") {
        if (fromAccountId === toAccountId) {
          setErrorMessage(t("transfer_same_account_error"));
          return;
        }
        if (isSavingsToSavings) {
          setErrorMessage(t("transfer_savings_to_savings_blocked"));
          return;
        }
        if ((isToSavings || isFromSavings) && !selectedGoalId) {
          setErrorMessage(
            isToSavings
              ? t("transfer_goal_for_deposit")
              : t("transfer_goal_for_withdrawal")
          );
          return;
        }

        await invoke("create_transfer", {
          fromAccountId,
          toAccountId,
          amount,
          transferDate: date,
          note: note.trim() || null,
          savingGoalId: isToSavings || isFromSavings ? selectedGoalId : null,
        });

        onTransferSuccess?.();
        onClose();
        return;
      }

      await onSave({
        amount,
        type: mode === "income" ? "income" : "expense",
        categoryId: selectedCategoryId!,
        note,
        date,
        savingGoalId: editingTx?.saving_goal_id ?? null,
        accountId: selectedAccountId,
      });
      onClose();
    } catch (err: unknown) {
      console.error(err);
      const msg =
        typeof err === "string"
          ? err
          : err instanceof Error
          ? err.message
          : t("tx_save_error");
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const tabOptions: { id: CatatMode; label: string }[] = editingTx
    ? [
        { id: "expense", label: t("form_type_expense") },
        { id: "income", label: t("form_type_income") },
      ]
    : [
        { id: "expense", label: t("form_type_expense") },
        { id: "income", label: t("form_type_income") },
        { id: "transfer", label: t("form_type_transfer") },
      ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="catat-modal-title"
      className={`t-modal-backdrop ${stateClass} fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto`}
      style={{ backgroundColor: "var(--backdrop-scrim)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`t-modal ${stateClass} surface-overlay w-full max-w-lg my-auto overflow-hidden`}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-hairline flex items-center justify-between gap-3">
          <h2
            id="catat-modal-title"
            className="font-display text-lg font-semibold text-ink"
          >
            {editingTx ? t("form_edit_tx") : t("catat_title")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("form_cancel")}
            className="hit-target-40 w-8 h-8 rounded-lg flex items-center justify-center text-ink-muted hover:text-ink hover:bg-hover transition-colors btn-press"
          >
            <span className="material-symbols-rounded text-[20px]">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Sliding Segmented Control: Pengeluaran / Pemasukan / Pindah Dana */}
          <div
            ref={tabsRef}
            role="tablist"
            className="t-tabs w-full grid"
            style={{
              gridTemplateColumns: `repeat(${tabOptions.length}, minmax(0, 1fr))`,
            }}
          >
            <span ref={tabsPillRef} className="t-tabs-pill" aria-hidden="true" />
            {tabOptions.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={mode === tab.id}
                onClick={() => handleModeChange(tab.id)}
                className="t-tab w-full text-[13px] font-medium flex items-center justify-center"
              >
                {tab.label}
              </button>
            ))}
          </div>

          {errorMessage && (
            <div className="p-3 rounded-lg bg-danger-subtle border border-danger/20 text-danger text-xs flex items-center gap-2">
              <span className="material-symbols-rounded text-[16px] shrink-0">
                error
              </span>
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Amount Input — Prominent & Tabular */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-ink-secondary">
              {mode === "transfer" ? t("transfer_amount") : t("tx_amount")}
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-display font-semibold text-base text-ink-muted">
                Rp
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={amountStr}
                onChange={handleAmountInputChange}
                placeholder="0"
                autoFocus
                className="w-full h-12 pl-11 pr-4 bg-subtle border border-hairline rounded-lg font-display font-semibold text-2xl num-tabular text-ink focus:outline-none focus:bg-card focus:border-accent focus:ring-2 focus:ring-accent/15 transition-colors placeholder:text-ink-muted/50"
              />
            </div>

            {/* Quick Nominal Chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(mode === "transfer"
                ? [50000, 100000, 250000, 500000, 1000000]
                : [5000, 10000, 20000, 50000, 100000]
              ).map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleAddNominal(val)}
                  className="h-7 px-2.5 rounded-md border border-hairline bg-card hover:bg-hover text-xs font-medium num-tabular text-ink-secondary hover:text-ink btn-press"
                >
                  +{val >= 1000000 ? `${val / 1000000}jt` : `${val / 1000}k`}
                </button>
              ))}
              {amount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setAmount(0);
                    setAmountStr("");
                  }}
                  className="h-7 px-2.5 rounded-md text-xs font-medium text-danger hover:bg-danger-subtle ml-auto btn-press"
                >
                  {t("action_reset")}
                </button>
              )}
            </div>
          </div>

          {/* TRANSFER FLOW */}
          {mode === "transfer" ? (
            <div className="space-y-4">
              {isSavingsToSavings && (
                <div className="p-3 rounded-lg bg-warning-subtle border border-warning/25 text-warning text-xs flex items-start gap-2">
                  <span className="material-symbols-rounded text-[16px] shrink-0">
                    warning
                  </span>
                  <span>{t("transfer_savings_to_savings_blocked")}</span>
                </div>
              )}

              {/* Source Account */}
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
                          <span className="text-xs font-semibold truncate">
                            {acc.name}
                          </span>
                          {acc.is_savings && (
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-subtle border border-hairline text-ink-secondary shrink-0">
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

              {/* Destination Account */}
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
                          <span className="text-xs font-semibold truncate">
                            {acc.name}
                          </span>
                          {acc.is_savings && (
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-subtle border border-hairline text-ink-secondary shrink-0">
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

              {/* Linked Saving Goal Selector */}
              {(isToSavings || isFromSavings) && !isSavingsToSavings && (
                <div className="p-3.5 rounded-lg bg-subtle border border-hairline space-y-2.5">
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
                          className="self-start h-8 px-3 rounded-md bg-action text-action-ink text-xs font-medium hover:bg-action-hover btn-press"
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
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <span className="text-xs font-semibold text-ink truncate">
                                {g.name}
                              </span>
                              <span className="text-[11px] font-medium num-tabular text-accent">
                                {Math.round(pct)}%
                              </span>
                            </div>
                            <div className="w-full h-1 bg-hairline rounded-full overflow-hidden mb-1">
                              <div
                                className="h-full bg-accent rounded-full"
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
                    <div className="p-2.5 rounded-md bg-warning-subtle border border-warning/25 text-warning text-xs flex items-center gap-2">
                      <span className="material-symbols-rounded text-[16px] shrink-0">
                        info
                      </span>
                      <span>
                        {t("transfer_soft_warning_overdraw", {
                          amount: formatRupiah(selectedGoal?.current_amount || 0),
                        })}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            /* EXPENSE / INCOME FLOW */
            <div className="space-y-4">
              {/* Group + Category */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-ink-secondary">
                    {t("form_category")}
                  </label>
                  {mode === "expense" && (
                    <div className="inline-flex items-center gap-1 bg-hover p-0.5 rounded-lg">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedGroup("fixed");
                          setSelectedCategoryId(null);
                        }}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                          selectedGroup === "fixed"
                            ? "bg-card text-ink shadow-xs"
                            : "text-ink-secondary hover:text-ink"
                        }`}
                      >
                        {t("form_group_fixed")}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedGroup("wants");
                          setSelectedCategoryId(null);
                        }}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                          selectedGroup === "wants"
                            ? "bg-card text-ink shadow-xs"
                            : "text-ink-secondary hover:text-ink"
                        }`}
                      >
                        {t("form_group_wants")}
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {filteredCategories.map((cat) => {
                    const isSelected = selectedCategoryId === cat.id;
                    const remainingInfo =
                      mode === "expense" ? getCategoryRemainingInfo(cat.id) : null;
                    const icon = getCategoryIcon(cat.name, cat.group_type);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategoryId(cat.id)}
                        className={`h-9 px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 btn-press ${
                          isSelected
                            ? "bg-accent-subtle border-accent text-accent font-semibold"
                            : "bg-card border-hairline text-ink hover:bg-hover"
                        }`}
                      >
                        <span className="material-symbols-rounded text-[16px]">
                          {icon}
                        </span>
                        <span>{cat.name}</span>
                        {remainingInfo !== null && (
                          <span
                            className={`text-[10px] num-tabular px-1.5 py-0.5 rounded ${
                              remainingInfo.remaining >= 0
                                ? "bg-positive-subtle text-positive"
                                : "bg-danger-subtle text-danger"
                            }`}
                          >
                            {remainingInfo.remaining >= 0
                              ? formatRupiah(remainingInfo.remaining, {
                                  compact: true,
                                  language,
                                })
                              : `-${formatRupiah(Math.abs(remainingInfo.remaining), {
                                  compact: true,
                                  language,
                                })}`}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Account Picker */}
              {txAccounts.length > 0 && (
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-ink-secondary">
                    {t("form_account")}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {txAccounts.map((acc) => {
                      const isSelected = selectedAccountId === acc.id;
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => setSelectedAccountId(acc.id)}
                          className={`h-9 px-3 rounded-lg border text-xs font-medium flex items-center gap-2 btn-press ${
                            isSelected
                              ? "bg-accent-subtle border-accent text-ink font-semibold"
                              : "bg-card border-hairline text-ink hover:bg-hover"
                          }`}
                        >
                          <span className="truncate">{acc.name}</span>
                          <span className="text-[11px] num-tabular text-ink-muted">
                            {formatRupiah(acc.current_balance)}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {showAccountOverdrawWarning && selectedTxAccount && (
                    <div className="p-2.5 rounded-lg bg-warning-subtle border border-warning/25 text-warning text-xs flex items-start gap-2">
                      <span className="material-symbols-rounded text-[16px] shrink-0">
                        warning
                      </span>
                      <span>
                        {t("form_account_overdraw_warning", {
                          amount: formatRupiah(amount),
                          account: selectedTxAccount.name,
                          balance: formatRupiah(selectedTxAccount.current_balance),
                        })}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Date + Note Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <label className="block text-xs font-medium text-ink-secondary">
                {t("form_date")}
              </label>
              <div className="flex items-center gap-1.5">
                {(["today", "yesterday", "custom"] as const).map((dm) => (
                  <button
                    key={dm}
                    type="button"
                    onClick={() => handleDateModeChange(dm)}
                    className={`h-9 px-2.5 rounded-lg border text-xs font-medium btn-press ${
                      dateMode === dm
                        ? "bg-accent-subtle border-accent text-accent font-semibold"
                        : "bg-card border-hairline text-ink-secondary hover:bg-hover hover:text-ink"
                    }`}
                  >
                    {dm === "today"
                      ? t("form_date_today")
                      : dm === "yesterday"
                      ? t("form_date_yesterday")
                      : t("form_date_pick")}
                  </button>
                ))}
              </div>
              {dateMode === "custom" && (
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full h-10 px-3 bg-subtle border border-hairline rounded-lg text-xs font-medium num-tabular text-ink focus:outline-none focus:bg-card focus:border-accent"
                />
              )}
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-ink-secondary">
                {t("form_note")}
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  mode === "transfer"
                    ? t("transfer_note_placeholder")
                    : t("form_note_placeholder")
                }
                className="w-full h-10 px-3 bg-subtle border border-hairline rounded-lg text-sm text-ink focus:outline-none focus:bg-card focus:border-accent focus:ring-2 focus:ring-accent/15 transition-colors placeholder:text-ink-muted/60"
              />
            </div>
          </div>

          {/* Footer */}
          <div className="pt-4 border-t border-hairline flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="h-10 px-4 rounded-lg border border-hairline bg-card text-[13px] font-medium text-ink-secondary hover:bg-hover hover:text-ink btn-press"
            >
              {t("form_cancel")}
            </button>
            <button
              type="submit"
              disabled={!isFormValid || isSubmitting}
              className="h-10 px-5 rounded-lg bg-action text-action-ink text-[13px] font-semibold hover:bg-action-hover btn-press disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isSubmitting ? t("action_saving") : t("form_save")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
