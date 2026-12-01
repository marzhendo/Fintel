import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useTranslation } from "../useTranslation";
import { useStore, Debt } from "../store";
import {
  formatDateLabel,
  formatRupiah,
  getLocalOffsetIso,
  getLocalTodayIso,
} from "../utils/formatters";
import { usePresenceTransition, useSlidingTabs } from "../utils/motion";
import { type ToastVariant } from "./Toast";

interface DebtsProps {
  showToast: (msg: string, variant?: ToastVariant, duration?: number) => void;
  openConfirm: (opts: {
    title: string;
    description?: string;
    confirmLabel?: string;
    confirmVariant?: "danger" | "primary";
    requireTyping?: string;
    onConfirm: () => void;
  }) => void;
  closeConfirm: () => void;
}

export function Debts({ showToast, openConfirm, closeConfirm }: DebtsProps) {
  const { t, language } = useTranslation();
  const { refreshFlag, triggerRefresh, accounts } = useStore();

  const [allDebts, setAllDebts] = useState<Debt[]>([]);
  const [viewType, setViewType] = useState<"receivable" | "payable">(
    "receivable"
  );
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Modal form states
  const [formType, setFormType] = useState<"receivable" | "payable">(
    "receivable"
  );
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [dueMode, setDueMode] = useState<
    "today" | "tomorrow" | "1week" | "custom" | "none"
  >("none");
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(
    null
  );

  const { containerRef: viewTabsRef, pillRef: viewTabsPillRef } =
    useSlidingTabs(viewType, language);

  const addModalPresence = usePresenceTransition(
    isAddModalOpen,
    "--modal-close-dur",
    150
  );

  const dailyAccounts = accounts.filter((a) => !a.is_archived && !a.is_savings);

  useEffect(() => {
    if (dailyAccounts.length > 0 && selectedAccountId === null) {
      const def =
        dailyAccounts.find((a) => a.is_default) ?? dailyAccounts[0] ?? null;
      if (def) setSelectedAccountId(def.id);
    }
  }, [accounts, selectedAccountId]);

  useEffect(() => {
    if (!isAddModalOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsAddModalOpen(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isAddModalOpen]);

  const fetchDebts = async () => {
    try {
      const data = await invoke<Debt[]>("list_debts", {
        filterType: null,
        filterStatus: null,
      });
      setAllDebts(data);
    } catch (e) {
      showToast(String(e), "error");
    }
  };

  useEffect(() => {
    fetchDebts();
  }, [refreshFlag]);

  const openAddModal = () => {
    setFormType(viewType);
    setName("");
    setAmount("");
    setDescription("");
    setDueDate("");
    setDueMode("none");
    setIsAddModalOpen(true);
  };

  const handleDueChipClick = (
    mode: "today" | "tomorrow" | "1week" | "custom"
  ) => {
    setDueMode(mode);
    if (mode === "today") setDueDate(getLocalTodayIso());
    else if (mode === "tomorrow") setDueDate(getLocalOffsetIso(1));
    else if (mode === "1week") setDueDate(getLocalOffsetIso(7));
  };

  const handleAddDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseInt(amount.replace(/\D/g, ""), 10) || 0;
    if (!name.trim() || numericAmount <= 0) return;

    try {
      await invoke("create_debt", {
        type: formType,
        counterpartyName: name.trim(),
        amount: numericAmount,
        description: description.trim() || null,
        dueDate: dueDate || null,
        accountId: selectedAccountId,
      });
      setIsAddModalOpen(false);
      setViewType(formType);
      triggerRefresh();
      showToast(t("debts_added_toast"), "success");
    } catch (e) {
      showToast(String(e), "error");
    }
  };

  const handleMarkPaid = (id: number, counterparty: string) => {
    openConfirm({
      title: t("debts_confirm_paid_title"),
      description: `${t("debts_confirm_paid_desc")} (${counterparty})`,
      confirmLabel: t("debts_mark_paid"),
      confirmVariant: "primary",
      onConfirm: async () => {
        closeConfirm();
        try {
          await invoke("mark_debt_paid", { id, accountId: selectedAccountId });
          triggerRefresh();
          showToast(t("debts_paid_toast"), "success");
        } catch (e) {
          showToast(String(e), "error");
        }
      },
    });
  };

  const todayIso = getLocalTodayIso();
  const soonIso = getLocalOffsetIso(3);

  const displayedDebts = allDebts
    .filter((d) => d.type === viewType)
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === "unpaid" ? -1 : 1;
      if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
      return b.id - a.id;
    });

  const totalReceivable = allDebts
    .filter((d) => d.type === "receivable" && d.status === "unpaid")
    .reduce((acc, d) => acc + d.amount, 0);
  const totalPayable = allDebts
    .filter((d) => d.type === "payable" && d.status === "unpaid")
    .reduce((acc, d) => acc + d.amount, 0);

  return (
    <div className="space-y-5 pb-12">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-semibold text-ink">
          {t("nav_debts")}
        </h2>
        <button
          type="button"
          onClick={openAddModal}
          className="h-10 px-4 rounded-lg bg-action text-action-ink hover:bg-action-hover text-xs font-semibold flex items-center gap-1.5 btn-press"
        >
          <span className="material-symbols-rounded text-[17px]">add</span>
          <span>{t("debts_add_btn").replace(/^\+\s*/, "")}</span>
        </button>
      </header>

      {/* Compact 2-Col KPI Strip */}
      <section className="surface-card grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-hairline overflow-hidden">
        <div className="p-4">
          <p className="text-xs font-medium text-ink-muted">
            {t("debts_receivable")} · {t("debts_status_unpaid")}
          </p>
          <p className="font-display text-2xl font-bold text-ink num-tabular mt-1">
            {formatRupiah(totalReceivable)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-medium text-ink-muted">
            {t("debts_payable")} · {t("debts_status_unpaid")}
          </p>
          <p className="font-display text-2xl font-bold text-ink num-tabular mt-1">
            {formatRupiah(totalPayable)}
          </p>
        </div>
      </section>

      {/* Sliding Filter Tabs */}
      <div className="flex items-center justify-between">
        <div ref={viewTabsRef} role="tablist" className="t-tabs">
          <span
            ref={viewTabsPillRef}
            className="t-tabs-pill"
            aria-hidden="true"
          />
          <button
            type="button"
            role="tab"
            aria-selected={viewType === "receivable"}
            onClick={() => setViewType("receivable")}
            className="t-tab text-xs font-medium"
          >
            {t("debts_receivable")}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewType === "payable"}
            onClick={() => setViewType("payable")}
            className="t-tab text-xs font-medium"
          >
            {t("debts_payable")}
          </button>
        </div>
      </div>

      {/* Full-Width Clean List */}
      <section className="surface-card overflow-hidden">
        {displayedDebts.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-2">
            <span className="material-symbols-rounded text-3xl text-ink-muted/60">
              account_balance_wallet
            </span>
            <p className="text-sm font-medium text-ink-secondary">
              {t("debts_empty")}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-hairline">
            {displayedDebts.map((d) => {
              const isUnpaid = d.status === "unpaid";
              const isOverdue =
                isUnpaid && Boolean(d.due_date && d.due_date < todayIso);
              const isDueSoon =
                isUnpaid &&
                !isOverdue &&
                Boolean(d.due_date && d.due_date <= soonIso);

              return (
                <div
                  key={d.id}
                  className="px-4 py-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 hover:bg-hover/40 transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-ink">
                        {d.counterparty_name}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                          isUnpaid
                            ? "bg-warning-subtle text-warning"
                            : "bg-positive-subtle text-positive"
                        }`}
                      >
                        {isUnpaid
                          ? t("debts_status_unpaid")
                          : t("debts_status_paid")}
                      </span>
                      {isOverdue && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-danger-subtle text-danger">
                          {t("debts_overdue_badge")}
                        </span>
                      )}
                      {isDueSoon && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-warning-subtle text-warning">
                          {t("debts_due_soon_badge")}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-muted">
                      {d.description && <span>{d.description}</span>}
                      {d.description && d.due_date && <span>·</span>}
                      {d.due_date && (
                        <span
                          className={`num-tabular ${
                            isOverdue ? "text-danger font-medium" : ""
                          }`}
                        >
                          {t("debts_due_label", {
                            date: formatDateLabel(d.due_date, language),
                          })}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`text-sm font-bold num-tabular ${
                        isUnpaid ? "text-ink" : "text-ink-muted line-through"
                      }`}
                    >
                      {formatRupiah(d.amount)}
                    </span>
                    {isUnpaid && (
                      <button
                        type="button"
                        onClick={() => handleMarkPaid(d.id, d.counterparty_name)}
                        className="h-9 px-3 rounded-lg border border-hairline bg-card hover:bg-hover text-xs font-semibold text-ink whitespace-nowrap btn-press"
                      >
                        {t("debts_mark_paid")}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Add Debt / Receivable Modal */}
      {addModalPresence.shouldRender && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-debt-title"
          className={`t-modal-backdrop ${addModalPresence.stateClass} fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto`}
          style={{ backgroundColor: "var(--backdrop-scrim)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsAddModalOpen(false);
          }}
        >
          <div
            className={`t-modal ${addModalPresence.stateClass} surface-overlay w-full max-w-md my-auto overflow-hidden`}
          >
            <div className="px-5 py-4 border-b border-hairline flex items-center justify-between">
              <h3
                id="add-debt-title"
                className="font-display text-lg font-semibold text-ink"
              >
                {t("debts_modal_title")}
              </h3>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                aria-label={t("form_cancel")}
                className="hit-target-40 w-8 h-8 rounded-lg flex items-center justify-center text-ink-muted hover:text-ink hover:bg-hover btn-press"
              >
                <span className="material-symbols-rounded text-[20px]">
                  close
                </span>
              </button>
            </div>

            <form
              onSubmit={handleAddDebt}
              className="p-5 space-y-4 max-h-[82vh] overflow-y-auto"
            >
              {/* Type Toggle */}
              <div className="grid grid-cols-2 p-0.5 bg-hover rounded-lg gap-1">
                <button
                  type="button"
                  onClick={() => setFormType("receivable")}
                  className={`h-9 rounded-md text-xs font-medium transition-colors ${
                    formType === "receivable"
                      ? "bg-card text-ink font-semibold shadow-xs"
                      : "text-ink-secondary hover:text-ink"
                  }`}
                >
                  {t("debts_receivable")}
                </button>
                <button
                  type="button"
                  onClick={() => setFormType("payable")}
                  className={`h-9 rounded-md text-xs font-medium transition-colors ${
                    formType === "payable"
                      ? "bg-card text-ink font-semibold shadow-xs"
                      : "text-ink-secondary hover:text-ink"
                  }`}
                >
                  {t("debts_payable")}
                </button>
              </div>

              {/* Counterparty */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-ink-secondary">
                  {t("debts_counterparty")}
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("debts_counterparty_placeholder")}
                  className="w-full h-10 px-3 rounded-lg bg-subtle border border-hairline text-sm text-ink focus:outline-none focus:bg-card focus:border-accent"
                />
              </div>

              {/* Amount */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-ink-secondary">
                  {t("debts_amount")}
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-ink-muted">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={
                      amount
                        ? parseInt(amount.replace(/\D/g, "") || "0", 10).toLocaleString(
                            "id-ID"
                          )
                        : ""
                    }
                    onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
                    placeholder="0"
                    className="w-full h-10 pl-9 pr-3 rounded-lg bg-subtle border border-hairline text-sm font-semibold num-tabular text-ink focus:outline-none focus:bg-card focus:border-accent"
                  />
                </div>
              </div>

              {/* Account */}
              {dailyAccounts.length > 0 && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-ink-secondary">
                    {t("form_account")}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {dailyAccounts.map((acc) => {
                      const isSelected = selectedAccountId === acc.id;
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => setSelectedAccountId(acc.id)}
                          className={`h-9 px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 btn-press ${
                            isSelected
                              ? "bg-accent-subtle border-accent text-ink font-semibold"
                              : "bg-card border-hairline text-ink hover:bg-hover"
                          }`}
                        >
                          <span>{acc.name}</span>
                          <span className="text-[11px] text-ink-muted num-tabular">
                            {formatRupiah(acc.current_balance)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Due Date */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-ink-secondary">
                    {t("debts_due_date")}
                  </label>
                  {dueDate && (
                    <button
                      type="button"
                      onClick={() => {
                        setDueDate("");
                        setDueMode("none");
                      }}
                      className="text-[11px] font-medium text-danger hover:underline"
                    >
                      {t("action_clear")}
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "today", label: t("debts_due_today") },
                      { id: "tomorrow", label: t("debts_due_tomorrow") },
                      { id: "1week", label: t("debts_due_1week") },
                      { id: "custom", label: t("debts_due_pick") },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleDueChipClick(opt.id)}
                      className={`h-8 px-2.5 rounded-md border text-xs font-medium btn-press ${
                        dueMode === opt.id
                          ? "bg-accent-subtle border-accent text-accent font-semibold"
                          : "bg-card border-hairline text-ink-secondary hover:bg-hover"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {dueMode === "custom" && (
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-subtle border border-hairline text-xs num-tabular text-ink focus:outline-none focus:bg-card focus:border-accent mt-1.5"
                  />
                )}
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-ink-secondary">
                  {t("debts_description")}
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t("debts_description_placeholder")}
                  className="w-full h-10 px-3 rounded-lg bg-subtle border border-hairline text-sm text-ink focus:outline-none focus:bg-card focus:border-accent"
                />
              </div>

              <div className="pt-4 border-t border-hairline flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="h-10 px-4 rounded-lg border border-hairline bg-card hover:bg-hover text-xs font-medium text-ink-secondary hover:text-ink btn-press"
                >
                  {t("form_cancel")}
                </button>
                <button
                  type="submit"
                  className="h-10 px-5 rounded-lg bg-action text-action-ink hover:bg-action-hover text-xs font-semibold btn-press"
                >
                  {t("form_save")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
