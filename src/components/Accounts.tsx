import React, { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useTranslation } from "../useTranslation";
import { useStore, Account } from "../store";
import { formatRupiah } from "../utils/formatters";
import { usePresenceTransition } from "../utils/motion";
import { ConfirmationModal } from "./ConfirmationModal";
import { TransferModal } from "./TransferModal";

interface AccountsProps {
  showToast: (
    msg: string,
    type?: "success" | "error" | "warning" | "info"
  ) => void;
  onCreateGoalRequested?: () => void;
}

const QUICK_NAMES = [
  { name: "BCA", type: "bank" as const, icon: "account_balance" },
  { name: "BRI", type: "bank" as const, icon: "account_balance" },
  { name: "BNI", type: "bank" as const, icon: "account_balance" },
  { name: "Mandiri", type: "bank" as const, icon: "account_balance" },
  { name: "SeaBank", type: "bank" as const, icon: "account_balance" },
  { name: "GoPay", type: "ewallet" as const, icon: "smartphone" },
  { name: "OVO", type: "ewallet" as const, icon: "smartphone" },
  { name: "DANA", type: "ewallet" as const, icon: "smartphone" },
  { name: "ShopeePay", type: "ewallet" as const, icon: "smartphone" },
];

const QUICK_AMOUNTS = [0, 50000, 100000, 500000, 1000000, 5000000];

export const Accounts: React.FC<AccountsProps> = ({
  showToast,
  onCreateGoalRequested,
}) => {
  const { t, language } = useTranslation();
  const { accounts, setAccounts, savingGoals, triggerRefresh, refreshFlag } =
    useStore();

  const [isLoading, setIsLoading] = useState(false);
  const [modalMode, setModalMode] = useState<"add" | "edit" | null>(null);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [transferDefaultSourceId, setTransferDefaultSourceId] = useState<
    number | null
  >(null);

  const [formName, setFormName] = useState("");
  const [formType, setFormType] = useState<"cash" | "bank" | "ewallet">("bank");
  const [formIsSavings, setFormIsSavings] = useState(false);
  const [formOpeningBalance, setFormOpeningBalance] = useState<number>(0);
  const [formIcon, setFormIcon] = useState("account_balance");
  const [formColor, setFormColor] = useState("#2563EB");
  const [formIsDefault, setFormIsDefault] = useState(false);

  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    title: string;
    description?: string;
    confirmLabel?: string;
    confirmVariant?: "danger" | "primary";
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: "",
    onConfirm: () => {},
  });

  const modalPresence = usePresenceTransition(
    modalMode !== null,
    "--modal-close-dur",
    150
  );

  const loadAccounts = async () => {
    setIsLoading(true);
    try {
      const data: Account[] = await invoke("list_accounts", {
        includeArchived: true,
      });
      setAccounts(data);
    } catch (e) {
      showToast(String(e), "error");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAccounts();
  }, [refreshFlag]);

  useEffect(() => {
    if (!modalMode) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeFormModal();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [modalMode]);

  const closeFormModal = () => {
    setModalMode(null);
    setEditingAccount(null);
  };

  const openAddModal = () => {
    setEditingAccount(null);
    setFormName("");
    setFormType("bank");
    setFormIsSavings(false);
    setFormOpeningBalance(0);
    setFormIcon("account_balance");
    setFormColor("#2563EB");
    setFormIsDefault(accounts.length === 0);
    setModalMode("add");
  };

  const openEditModal = (acc: Account) => {
    setEditingAccount(acc);
    setFormName(acc.name);
    setFormType(
      acc.account_type === "cash" ||
        acc.account_type === "bank" ||
        acc.account_type === "ewallet"
        ? acc.account_type
        : "bank"
    );
    setFormIsSavings(acc.is_savings);
    setFormOpeningBalance(acc.opening_balance);
    setFormIcon(acc.icon || "account_balance");
    setFormColor(acc.color || "#2563EB");
    setFormIsDefault(acc.is_default);
    setModalMode("edit");
  };

  const handleSelectQuickName = (item: (typeof QUICK_NAMES)[0]) => {
    setFormName(item.name);
    setFormType(item.type);
    setFormIcon(item.icon);
  };

  const performUpdate = async () => {
    if (!editingAccount) return;
    try {
      await invoke("update_account", {
        id: editingAccount.id,
        name: formName.trim(),
        accountType: formType,
        openingBalance: formOpeningBalance,
        icon: formIcon,
        color: formColor,
        isSavings: formIsSavings,
      });
      if (formIsDefault && !editingAccount.is_default) {
        await invoke("set_default_account", { id: editingAccount.id });
      }
      showToast(t("acc_updated_toast"), "success");
      closeFormModal();
      triggerRefresh();
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      showToast(t("acc_name_required"), "warning");
      return;
    }

    if (modalMode === "add") {
      try {
        await invoke("create_account", {
          name: formName.trim(),
          accountType: formType,
          openingBalance: formOpeningBalance,
          icon: formIcon,
          color: formColor,
          isDefault: formIsDefault,
          isSavings: formIsSavings,
        });
        showToast(t("acc_created_toast"), "success");
        closeFormModal();
        triggerRefresh();
      } catch (err) {
        showToast(String(err), "error");
      }
      return;
    }

    if (editingAccount && formOpeningBalance !== editingAccount.opening_balance) {
      setConfirmState({
        isOpen: true,
        title: t("acc_confirm_change_balance_title"),
        description: t("acc_confirm_change_balance_desc"),
        confirmLabel: t("budget_confirm_continue"),
        confirmVariant: "primary",
        onConfirm: () => {
          setConfirmState((prev) => ({ ...prev, isOpen: false }));
          performUpdate();
        },
      });
    } else {
      performUpdate();
    }
  };

  const handleSetDefault = async (acc: Account) => {
    try {
      await invoke("set_default_account", { id: acc.id });
      showToast(t("acc_default_updated_toast", { name: acc.name }), "success");
      triggerRefresh();
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  const handleArchive = (acc: Account) => {
    if (acc.current_balance !== 0) {
      showToast(t("acc_archive_error_balance"), "warning");
      return;
    }
    setConfirmState({
      isOpen: true,
      title: t("acc_archive_confirm_title"),
      description: t("acc_archive_confirm_desc"),
      confirmLabel: t("acc_archive"),
      confirmVariant: "danger",
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, isOpen: false }));
        try {
          await invoke("archive_account", { id: acc.id });
          showToast(t("acc_archived_toast", { name: acc.name }), "success");
          triggerRefresh();
        } catch (err) {
          showToast(String(err), "error");
        }
      },
    });
  };

  const handleUnarchive = async (acc: Account) => {
    try {
      await invoke("unarchive_account", { id: acc.id });
      showToast(t("acc_unarchived_toast", { name: acc.name }), "success");
      triggerRefresh();
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  const activeAccounts = accounts.filter((a) => !a.is_archived);
  const dailyAccounts = activeAccounts.filter((a) => !a.is_savings);
  const savingsAccounts = activeAccounts.filter((a) => a.is_savings);
  const archivedAccounts = accounts.filter((a) => a.is_archived);

  const getAccountTypeLabel = (type: string) => {
    if (type === "cash") return t("acc_type_cash");
    if (type === "bank") return t("acc_type_bank");
    if (type === "ewallet") return t("acc_type_ewallet");
    return type;
  };

  const getAccountIconDefault = (type: string) => {
    if (type === "cash") return "payments";
    if (type === "bank") return "account_balance";
    if (type === "ewallet") return "smartphone";
    return "account_balance_wallet";
  };

  const editingConnectedGoals = editingAccount
    ? savingGoals.filter((g) => g.account_id === editingAccount.id)
    : [];

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-ink">
            {t("acc_title")}
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">{t("acc_subtitle")}</p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="h-10 px-4 rounded-lg bg-action text-action-ink hover:bg-action-hover text-xs font-semibold flex items-center gap-1.5 btn-press"
        >
          <span className="material-symbols-rounded text-[17px]">add</span>
          <span>{t("acc_add_btn").replace(/^\+\s*/, "")}</span>
        </button>
      </header>

      {isLoading && accounts.length === 0 ? (
        <div className="surface-card p-10 text-center text-xs text-ink-muted">
          {t("acc_loading")}
        </div>
      ) : activeAccounts.length === 0 ? (
        <div className="surface-card p-10 text-center text-xs text-ink-muted">
          {t("dash_no_accounts")}
        </div>
      ) : (
        <>
          {/* SECTION 1: DAILY ACCOUNTS */}
          {dailyAccounts.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-ink-secondary uppercase tracking-wider">
                  {t("acc_section_daily")} ({dailyAccounts.length})
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {dailyAccounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="surface-card p-4 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-subtle border border-hairline text-ink-secondary flex items-center justify-center shrink-0">
                            <span className="material-symbols-rounded text-[18px]">
                              {acc.icon || getAccountIconDefault(acc.account_type)}
                            </span>
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-ink truncate">
                              {acc.name}
                            </p>
                            <p className="text-[11px] text-ink-muted">
                              {getAccountTypeLabel(acc.account_type)}
                            </p>
                          </div>
                        </div>
                        {acc.is_default && (
                          <span className="px-2 py-0.5 rounded-md bg-subtle border border-hairline text-[11px] font-medium text-ink-secondary shrink-0">
                            {t("acc_default_badge")}
                          </span>
                        )}
                      </div>

                      <div>
                        <p className="font-display text-xl font-bold text-ink num-tabular">
                          {formatRupiah(acc.current_balance)}
                        </p>
                        <p className="text-[11px] text-ink-muted num-tabular mt-0.5">
                          {t("acc_opening_balance")}:{" "}
                          {formatRupiah(acc.opening_balance)}
                        </p>
                      </div>
                    </div>

                    {/* Single-Line Actions */}
                    <div className="pt-3 border-t border-hairline flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto">
                        <button
                          type="button"
                          onClick={() => openEditModal(acc)}
                          className="h-8 px-2.5 rounded-md border border-hairline bg-card hover:bg-hover text-xs font-medium text-ink whitespace-nowrap btn-press"
                        >
                          {t("action_edit")}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTransferDefaultSourceId(acc.id);
                            setIsTransferModalOpen(true);
                          }}
                          className="h-8 px-2.5 rounded-md border border-hairline bg-card hover:bg-hover text-xs font-medium text-ink-secondary hover:text-ink whitespace-nowrap btn-press"
                        >
                          {t("acc_transfer_btn")}
                        </button>
                        {!acc.is_default && (
                          <button
                            type="button"
                            onClick={() => handleSetDefault(acc)}
                            className="h-8 px-2.5 rounded-md text-xs font-medium text-accent hover:bg-accent-subtle whitespace-nowrap btn-press"
                          >
                            {t("acc_set_default")}
                          </button>
                        )}
                      </div>
                      {!acc.is_default && (
                        <button
                          type="button"
                          onClick={() => handleArchive(acc)}
                          title={t("acc_archive")}
                          aria-label={t("acc_archive")}
                          className="w-8 h-8 rounded-md flex items-center justify-center text-ink-muted hover:text-danger hover:bg-danger-subtle shrink-0 btn-press"
                        >
                          <span className="material-symbols-rounded text-[16px]">
                            archive
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* SECTION 2: SAVINGS ACCOUNTS */}
          {savingsAccounts.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-ink-secondary uppercase tracking-wider">
                  {t("acc_section_savings")} ({savingsAccounts.length})
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {savingsAccounts.map((acc) => {
                  const linkedGoals = savingGoals.filter(
                    (g) => g.account_id === acc.id
                  );
                  return (
                    <div
                      key={acc.id}
                      className="surface-card p-4 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-lg bg-accent-subtle border border-accent/20 text-accent flex items-center justify-center shrink-0">
                              <span className="material-symbols-rounded text-[18px]">
                                savings
                              </span>
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-ink truncate">
                                {acc.name}
                              </p>
                              <p className="text-[11px] text-ink-muted">
                                {getAccountTypeLabel(acc.account_type)} ·{" "}
                                {t("acc_badge_savings")}
                              </p>
                            </div>
                          </div>
                          <p className="font-display text-lg font-bold text-ink num-tabular shrink-0">
                            {formatRupiah(acc.current_balance)}
                          </p>
                        </div>

                        {/* Connected Saving Goals */}
                        <div className="pt-2.5 border-t border-hairline space-y-2">
                          <p className="text-[11px] font-medium text-ink-muted">
                            {t("acc_connected_goals")} ({linkedGoals.length})
                          </p>
                          {linkedGoals.length === 0 ? (
                            <p className="text-xs text-ink-muted">
                              {t("acc_no_goals")}
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {linkedGoals.map((g) => {
                                const pct =
                                  g.target_amount > 0
                                    ? Math.min(
                                        100,
                                        (g.current_amount / g.target_amount) *
                                          100
                                      )
                                    : 0;
                                return (
                                  <div
                                    key={g.id}
                                    className="p-2.5 rounded-lg bg-subtle border border-hairline space-y-1"
                                  >
                                    <div className="flex items-center justify-between text-xs">
                                      <span className="font-medium text-ink truncate">
                                        {g.name}
                                      </span>
                                      <span className="font-semibold text-accent num-tabular">
                                        {Math.round(pct)}%
                                      </span>
                                    </div>
                                    <div className="w-full h-1 rounded-full bg-hairline overflow-hidden">
                                      <div
                                        className="h-full bg-accent rounded-full"
                                        style={{ width: `${pct}%` }}
                                      />
                                    </div>
                                    <div className="flex items-center justify-between text-[11px] text-ink-muted num-tabular">
                                      <span>{formatRupiah(g.current_amount)}</span>
                                      <span>{formatRupiah(g.target_amount)}</span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Single-Line Actions */}
                      <div className="pt-3 border-t border-hairline flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditModal(acc)}
                            className="h-8 px-2.5 rounded-md border border-hairline bg-card hover:bg-hover text-xs font-medium text-ink whitespace-nowrap btn-press"
                          >
                            {t("action_edit")}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setTransferDefaultSourceId(acc.id);
                              setIsTransferModalOpen(true);
                            }}
                            className="h-8 px-2.5 rounded-md border border-hairline bg-card hover:bg-hover text-xs font-medium text-ink-secondary hover:text-ink whitespace-nowrap btn-press"
                          >
                            {t("acc_transfer_btn")}
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleArchive(acc)}
                          title={t("acc_archive")}
                          aria-label={t("acc_archive")}
                          className="w-8 h-8 rounded-md flex items-center justify-center text-ink-muted hover:text-danger hover:bg-danger-subtle shrink-0 btn-press"
                        >
                          <span className="material-symbols-rounded text-[16px]">
                            archive
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}

      {/* Archived Accounts */}
      {archivedAccounts.length > 0 && (
        <section className="space-y-2.5">
          <h3 className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
            {t("acc_archived")} ({archivedAccounts.length})
          </h3>
          <div className="surface-card divide-y divide-hairline overflow-hidden">
            {archivedAccounts.map((acc) => (
              <div
                key={acc.id}
                className="px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink-secondary truncate">
                    {acc.name}
                  </p>
                  <p className="text-xs text-ink-muted num-tabular">
                    {formatRupiah(acc.current_balance)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleUnarchive(acc)}
                  className="h-8 px-3 rounded-md border border-hairline bg-card hover:bg-hover text-xs font-medium text-ink btn-press"
                >
                  {t("acc_unarchive")}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Add / Edit Account Modal */}
      {modalPresence.shouldRender && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="account-modal-title"
          className={`t-modal-backdrop ${modalPresence.stateClass} fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto`}
          style={{ backgroundColor: "var(--backdrop-scrim)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeFormModal();
          }}
        >
          <div
            className={`t-modal ${modalPresence.stateClass} surface-overlay w-full max-w-md my-auto overflow-hidden`}
          >
            <div className="px-5 py-4 border-b border-hairline flex items-center justify-between">
              <h3
                id="account-modal-title"
                className="font-display text-lg font-semibold text-ink"
              >
                {modalMode === "edit"
                  ? t("acc_edit")
                  : t("acc_add_btn").replace(/^\+\s*/, "")}
              </h3>
              <button
                type="button"
                onClick={closeFormModal}
                aria-label={t("acc_cancel")}
                className="hit-target-40 w-8 h-8 rounded-lg flex items-center justify-center text-ink-muted hover:text-ink hover:bg-hover btn-press"
              >
                <span className="material-symbols-rounded text-[20px]">
                  close
                </span>
              </button>
            </div>

            <form
              onSubmit={handleSubmitForm}
              className="p-5 space-y-4 max-h-[82vh] overflow-y-auto"
            >
              {/* Name */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-ink-secondary">
                  {t("acc_name")}
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder={t("acc_name_placeholder")}
                  className="w-full h-10 px-3 rounded-lg bg-subtle border border-hairline text-sm text-ink focus:outline-none focus:bg-card focus:border-accent"
                />
                {modalMode === "add" && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {QUICK_NAMES.map((item) => (
                      <button
                        key={item.name}
                        type="button"
                        onClick={() => handleSelectQuickName(item)}
                        className={`h-7 px-2.5 rounded-md border text-[11px] font-medium btn-press ${
                          formName === item.name
                            ? "bg-accent-subtle border-accent text-accent font-semibold"
                            : "bg-card border-hairline text-ink-secondary hover:bg-hover"
                        }`}
                      >
                        {item.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Function: Daily vs Savings */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-ink-secondary">
                  {t("acc_function")}
                </label>
                <div className="grid grid-cols-2 p-0.5 bg-hover rounded-lg gap-1">
                  <button
                    type="button"
                    disabled={
                      modalMode === "edit" &&
                      Boolean(editingAccount?.is_savings) &&
                      editingConnectedGoals.length > 0
                    }
                    onClick={() => setFormIsSavings(false)}
                    className={`h-9 rounded-md text-xs font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                      !formIsSavings
                        ? "bg-card text-ink font-semibold shadow-xs"
                        : "text-ink-secondary hover:text-ink"
                    }`}
                  >
                    {t("acc_function_daily")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormIsSavings(true)}
                    className={`h-9 rounded-md text-xs font-medium transition-colors ${
                      formIsSavings
                        ? "bg-card text-ink font-semibold shadow-xs"
                        : "text-ink-secondary hover:text-ink"
                    }`}
                  >
                    {t("acc_function_savings")}
                  </button>
                </div>
                {modalMode === "edit" &&
                  editingAccount?.is_savings &&
                  editingConnectedGoals.length > 0 && (
                    <p className="text-[11px] text-warning bg-warning-subtle border border-warning/25 rounded-md p-2">
                      {t("acc_cannot_change_to_daily_warning")}
                    </p>
                  )}
                <p className="text-[11px] text-ink-muted">
                  {t("acc_function_hint")}
                </p>
              </div>

              {/* Account Type */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-ink-secondary">
                  {t("acc_type")}
                </label>
                <div className="grid grid-cols-3 p-0.5 bg-hover rounded-lg gap-1">
                  {(["cash", "bank", "ewallet"] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => {
                        setFormType(type);
                        setFormIcon(getAccountIconDefault(type));
                      }}
                      className={`h-9 rounded-md text-xs font-medium transition-colors ${
                        formType === type
                          ? "bg-card text-ink font-semibold shadow-xs"
                          : "text-ink-secondary hover:text-ink"
                      }`}
                    >
                      {getAccountTypeLabel(type)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Opening Balance */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-ink-secondary">
                    {t("acc_opening_balance")}
                  </label>
                  {modalMode === "edit" && (
                    <span className="text-[11px] text-warning">
                      {t("acc_opening_balance_confirm_hint")}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-ink-muted">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={
                      formOpeningBalance > 0
                        ? formOpeningBalance.toLocaleString("id-ID")
                        : ""
                    }
                    onChange={(e) => {
                      const raw = e.target.value.replace(/\D/g, "");
                      setFormOpeningBalance(raw ? parseInt(raw, 10) : 0);
                    }}
                    placeholder="0"
                    className="w-full h-10 pl-9 pr-3 rounded-lg bg-subtle border border-hairline text-sm font-semibold num-tabular text-ink focus:outline-none focus:bg-card focus:border-accent"
                  />
                </div>
                {modalMode === "add" && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {QUICK_AMOUNTS.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setFormOpeningBalance(amt)}
                        className={`h-7 px-2 rounded-md border text-[11px] font-medium num-tabular btn-press ${
                          formOpeningBalance === amt
                            ? "bg-accent-subtle border-accent text-accent font-semibold"
                            : "bg-card border-hairline text-ink-secondary hover:bg-hover"
                        }`}
                      >
                        {formatRupiah(amt, { compact: true, language })}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Set Default */}
              {!formIsSavings && (!editingAccount || !editingAccount.is_default) && (
                <label className="flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formIsDefault}
                    onChange={(e) => setFormIsDefault(e.target.checked)}
                    className="w-4 h-4 rounded accent-accent"
                  />
                  <span>{t("acc_set_default")}</span>
                </label>
              )}

              <div className="pt-4 border-t border-hairline flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeFormModal}
                  className="h-10 px-4 rounded-lg border border-hairline bg-card hover:bg-hover text-xs font-medium text-ink-secondary hover:text-ink btn-press"
                >
                  {t("acc_cancel")}
                </button>
                <button
                  type="submit"
                  className="h-10 px-5 rounded-lg bg-action text-action-ink hover:bg-action-hover text-xs font-semibold btn-press"
                >
                  {t("acc_save")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmationModal
        isOpen={confirmState.isOpen}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel={confirmState.confirmLabel}
        cancelLabel={t("acc_cancel")}
        confirmVariant={confirmState.confirmVariant}
        onConfirm={confirmState.onConfirm}
        onCancel={() =>
          setConfirmState((prev) => ({ ...prev, isOpen: false }))
        }
      />

      <TransferModal
        isOpen={isTransferModalOpen}
        onClose={() => setIsTransferModalOpen(false)}
        defaultSourceAccountId={transferDefaultSourceId}
        onSuccess={() => {
          showToast(t("transfer_success"), "success");
          triggerRefresh();
        }}
        onCreateGoalRequested={onCreateGoalRequested}
      />
    </div>
  );
};
