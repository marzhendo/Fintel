import { useState, useEffect } from "react";
import { useTranslation } from "./useTranslation";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useStore, Transaction, BalanceResult, Category, BudgetOverview, Account, Transfer, SavingGoal } from "./store";
import { Dashboard, type ChartPoint } from "./components/Dashboard";
import { Transactions } from "./components/Transactions";
import { AIChat } from "./components/AIChat";
import { Settings } from "./components/Settings";
import { Debts } from "./components/Debts";
import { Budget } from "./components/Budget";
import { Accounts } from "./components/Accounts";
import { ConfirmationModal } from "./components/ConfirmationModal";
import { Toast, useToast } from "./components/Toast";
import { TransactionModal, type CatatMode } from "./components/TransactionModal";
import { SavingGoalModal } from "./components/SavingGoalModal";
import "./App.css";

interface ConfirmState {
  isOpen: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  confirmVariant?: "danger" | "primary";
  requireTyping?: string;
  onConfirm: () => void;
}

const DEFAULT_CONFIRM: ConfirmState = {
  isOpen: false,
  title: "",
  onConfirm: () => {},
};

function App() {
  const { t } = useTranslation();
  const {
    categories,
    transactions,
    transfers,
    balance,
    budgetStatus,
    budgetOverview,
    savingGoals,
    accounts,
    setCategories,
    setTransactions,
    setTransfers,
    setBalance,
    setBudgetStatus,
    setBudgetOverview,
    setSavingGoals,
    setAccounts,
    refreshFlag,
    fintelAdvice,
    setFintelAdvice,
  } = useStore();

  const [activeTab, setActiveTab] = useState("Dashboard");
  const [showModal, setShowModal] = useState(false);
  const [modalInitialMode, setModalInitialMode] = useState<CatatMode>("expense");
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingGoal | null>(null);

  // Filters for Transactions
  const [filterType, setFilterType] = useState<"all" | "income" | "expense" | "transfer">("all");
  const [filterRangeMode, setFilterRangeMode] = useState<"all" | "today" | "7days" | "month" | "custom">("all");
  const [filterCategoryId, setFilterCategoryId] = useState<number | null>(null);
  const [filterAccountId, setFilterAccountId] = useState<number | null>(null);
  const [filterStartDate, setFilterStartDate] = useState<string>("");
  const [filterEndDate, setFilterEndDate] = useState<string>("");

  // Confirmation Modal
  const [confirmState, setConfirmState] = useState<ConfirmState>(DEFAULT_CONFIRM);

  // Chart data
  const [chartData, setChartData] = useState<ChartPoint[]>([]);
  const [chartPeriod, setChartPeriod] = useState<"daily" | "monthly">("daily");

  // Toast
  const { toasts, showToast, dismissToast } = useToast();

  const applyRangeFilter = (mode: "all" | "today" | "7days" | "month" | "custom") => {
    setFilterRangeMode(mode);
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

    if (mode === "all") {
      setFilterStartDate("");
      setFilterEndDate("");
    } else if (mode === "today") {
      setFilterStartDate(todayStr);
      setFilterEndDate(todayStr);
    } else if (mode === "7days") {
      const past = new Date();
      past.setDate(past.getDate() - 7);
      const pastStr = `${past.getFullYear()}-${String(past.getMonth() + 1).padStart(2, "0")}-${String(past.getDate()).padStart(2, "0")}`;
      setFilterStartDate(pastStr);
      setFilterEndDate(todayStr);
    } else if (mode === "month") {
      const firstDay = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
      const lastDayObj = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      const lastDay = `${lastDayObj.getFullYear()}-${String(lastDayObj.getMonth() + 1).padStart(2, "0")}-${String(lastDayObj.getDate()).padStart(2, "0")}`;
      setFilterStartDate(firstDay);
      setFilterEndDate(lastDay);
    }
  };

  const fetchData = async () => {
    try {
      const cats = await invoke<Category[]>("get_categories");
      setCategories(cats);

      const accs = await invoke<Account[]>("list_accounts", { includeArchived: false });
      setAccounts(accs);

      const typeFilterParam = (filterType === "income" || filterType === "expense") ? filterType : null;
      const txs = (filterType === "transfer") ? [] : await invoke<Transaction[]>("list_transactions", {
        dateFilter: null,
        typeFilter: typeFilterParam,
        categoryIdFilter: filterCategoryId,
        startDate: filterStartDate || null,
        endDate: filterEndDate || null,
        accountIdFilter: filterAccountId,
      });
      setTransactions(txs);

      const trs = await invoke<Transfer[]>("list_transfers", {
        startDate: filterStartDate || null,
        endDate: filterEndDate || null,
        accountId: filterAccountId,
      });
      setTransfers(trs);

      const goals = await invoke<any[]>("list_saving_goals");
      setSavingGoals(goals);

      const d = new Date();
      const currentMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const bal = await invoke<BalanceResult>("get_balance", { currentMonth });
      setBalance(bal);

      const bs = await invoke<any>("get_budget_status", { currentMonth });
      setBudgetStatus(bs);

      const bo = await invoke<BudgetOverview>("get_budget_overview", { currentMonth });
      setBudgetOverview(bo);

      const cData = await invoke<any[]>("get_chart_data", { currentDate: currentMonth, periodType: chartPeriod });
      setChartData(cData);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchData();
  }, [filterType, filterCategoryId, filterAccountId, filterStartDate, filterEndDate, chartPeriod, refreshFlag]);

  useEffect(() => {
    const unlisten = listen("tray-hint", () => {
      showToast(t("tray_hint_desc"), "info", 5000);
    });
    return () => {
      unlisten.then((f) => f());
    };
  }, [t]);

  // Global keyboard shortcuts: N or Ctrl/Cmd+K opens unified + Catat modal
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      const isCtrlK = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k";
      const isPlainN =
        !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === "n";

      if (isCtrlK || (isPlainN && !isEditable)) {
        if (confirmState.isOpen || showGoalModal) return;
        e.preventDefault();
        setEditingTx(null);
        setModalInitialMode("expense");
        setShowModal(true);
      }
    };
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [confirmState.isOpen, showGoalModal]);

  const openConfirm = (opts: Omit<ConfirmState, "isOpen">) => {
    setConfirmState({ ...opts, isOpen: true });
  };

  const closeConfirm = () => setConfirmState(DEFAULT_CONFIRM);

  const checkBudgetAlerts = (newTxAmount: number, categoryId: number) => {
    const cat = categories.find((c) => c.id === categoryId);
    if (!cat) return;

    if (budgetOverview) {
      const allCats = [
        ...budgetOverview.fixed.categories,
        ...budgetOverview.wants.categories,
        ...budgetOverview.savings.categories,
      ];
      const catBudget = allCats.find((c) => c.category_id === categoryId);
      if (catBudget && catBudget.monthly_limit > 0) {
        if (catBudget.spent + newTxAmount > catBudget.monthly_limit) {
          showToast(t("toast_budget_exceeded", { category: cat.name }), "warning");
        }
        return;
      }
    }

    if (!budgetStatus) return;
    let currentSpent = 0;
    let ideal = 0;
    if (cat.group_type === "needs" || cat.group_type === "fixed") {
      currentSpent = budgetStatus.real.needs_spent;
      ideal = budgetStatus.ideal.needs;
    } else if (cat.group_type === "wants") {
      currentSpent = budgetStatus.real.wants_spent;
      ideal = budgetStatus.ideal.wants;
    } else if (cat.group_type === "savings") {
      currentSpent = budgetStatus.real.savings_amount;
      ideal = budgetStatus.ideal.savings;
    }

    if (currentSpent + newTxAmount > ideal && ideal > 0) {
      showToast(
        t("toast_budget_exceeded", {
          category: cat.name || cat.group_type || "",
        }),
        "warning"
      );
    }
  };

  const openNewTransaction = (initial: CatatMode = "expense") => {
    setEditingTx(null);
    setModalInitialMode(initial);
    setShowModal(true);
  };

  const openEditTransaction = (tx: Transaction) => {
    setEditingTx(tx);
    setShowModal(true);
  };

  const handleSaveTransaction = async (data: {
    amount: number;
    type: "income" | "expense";
    categoryId: number;
    note: string;
    date: string;
    savingGoalId: number | null;
    accountId?: number | null;
  }) => {
    try {
      if (data.type === "expense" && !editingTx) {
        checkBudgetAlerts(data.amount, data.categoryId);
      }

      if (editingTx) {
        await invoke("update_transaction", {
          id: editingTx.id,
          amount: data.amount,
          transactionType: data.type,
          categoryId: data.categoryId,
          note: data.note,
          transactionDate: data.date,
          savingGoalId: data.savingGoalId,
          accountId: data.accountId,
        });
        showToast(t("toast_tx_updated"), "success");
      } else {
        await invoke("create_transaction", {
          amount: data.amount,
          transactionType: data.type,
          categoryId: data.categoryId,
          note: data.note,
          transactionDate: data.date,
          savingGoalId: data.savingGoalId,
          accountId: data.accountId,
        });
        showToast(t("toast_tx_saved"), "success");
      }
      setShowModal(false);
      setEditingTx(null);
      fetchData();
    } catch (e) {
      showToast(t("toast_tx_save_failed", { error: String(e) }), "error");
      throw e;
    }
  };

  const handleDelete = (id: number) => {
    openConfirm({
      title: t("confirm_del_tx_title"),
      description: t("confirm_del_tx_desc"),
      confirmLabel: t("confirm_del_tx_yes"),
      confirmVariant: "danger",
      onConfirm: async () => {
        closeConfirm();
        try {
          await invoke("delete_transaction", { id });
          fetchData();
          showToast(t("toast_tx_deleted"), "success");
        } catch (e) {
          showToast(t("toast_tx_save_failed", { error: String(e) }), "error");
        }
      },
    });
  };

  const handleDeleteTransfer = (id: number) => {
    openConfirm({
      title: t("confirm_del_transfer_title"),
      description: t("confirm_del_transfer_desc"),
      confirmLabel: t("confirm_del_tx_yes"),
      confirmVariant: "danger",
      onConfirm: async () => {
        closeConfirm();
        try {
          await invoke("delete_transfer", { id });
          fetchData();
          showToast(t("toast_transfer_deleted"), "success");
        } catch (e) {
          showToast(t("toast_tx_save_failed", { error: String(e) }), "error");
        }
      },
    });
  };

  const handleDeleteGoal = (goalId: number, goalName: string) => {
    openConfirm({
      title: t("confirm_del_goal_named_title", { name: goalName }),
      description: t("confirm_del_goal_desc"),
      confirmLabel: t("confirm_del_tx_yes"),
      confirmVariant: "danger",
      onConfirm: async () => {
        closeConfirm();
        try {
          await invoke("delete_saving_goal", { id: goalId });
          fetchData();
          showToast(t("toast_goal_deleted", { name: goalName }), "success");
        } catch (e) {
          showToast(t("toast_tx_save_failed", { error: String(e) }), "error");
        }
      },
    });
  };

  const primaryNavTabs = [
    { id: "Dashboard", label: t("nav_dashboard"), icon: "dashboard" },
    { id: "Transactions", label: t("nav_transactions"), icon: "receipt_long" },
    { id: "Budget", label: t("nav_budget"), icon: "pie_chart" },
    { id: "Accounts", label: t("nav_accounts"), icon: "account_balance" },
    { id: "Debts", label: t("nav_debts"), icon: "account_balance_wallet" },
    { id: "AI Chat", label: t("nav_ai_chat"), icon: "smart_toy" },
  ];

  const [autoOpenAllocationModal, setAutoOpenAllocationModal] = useState(false);

  return (
    <div className="min-h-screen flex bg-canvas text-ink">
      {/* Slim Left Sidebar */}
      <nav
        aria-label="Primary"
        className="hidden md:flex flex-col h-screen fixed left-0 top-0 w-[228px] bg-sidebar border-r border-hairline px-3.5 py-5 z-40"
      >
        {/* Clean Wordmark (no tagline) */}
        <div className="flex items-center gap-2.5 px-2 mb-5">
          <img src="/icon.png" alt="Fintel" className="w-7 h-7 rounded-lg" />
          <span className="font-display font-bold text-lg text-ink tracking-tight">
            Fintel
          </span>
        </div>

        {/* Single Primary + Catat CTA */}
        <button
          type="button"
          onClick={() => openNewTransaction("expense")}
          className="w-full h-10 px-3.5 mb-5 bg-action text-action-ink hover:bg-action-hover rounded-lg font-semibold text-[13px] flex items-center justify-between btn-press"
        >
          <span className="flex items-center gap-1.5">
            <span className="material-symbols-rounded text-[18px]">add</span>
            <span>{t("nav_log_cta").replace(/^\+\s*/, "")}</span>
          </span>
          <kbd className="text-[10px] font-mono font-medium px-1.5 py-0.5 rounded bg-white/15 text-white/80">
            N
          </kbd>
        </button>

        {/* Primary Navigation */}
        <div className="flex-1 space-y-0.5 overflow-y-auto">
          {primaryNavTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-current={isActive ? "page" : undefined}
                className={`w-full h-10 flex items-center gap-2.5 px-2.5 rounded-lg text-[13px] btn-press ${
                  isActive
                    ? "bg-card text-ink font-semibold border border-hairline"
                    : "text-ink-secondary font-medium hover:bg-hover hover:text-ink border border-transparent"
                }`}
              >
                <span
                  className={`material-symbols-rounded text-[19px] ${
                    isActive ? "text-ink" : "text-ink-muted"
                  }`}
                  data-active={isActive ? "true" : "false"}
                >
                  {tab.icon}
                </span>
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Pinned Settings at Bottom */}
        <div className="pt-3 mt-3 border-t border-hairline">
          <button
            type="button"
            onClick={() => setActiveTab("Settings")}
            aria-current={activeTab === "Settings" ? "page" : undefined}
            className={`w-full h-10 flex items-center gap-2.5 px-2.5 rounded-lg text-[13px] btn-press ${
              activeTab === "Settings"
                ? "bg-card text-ink font-semibold border border-hairline"
                : "text-ink-secondary font-medium hover:bg-hover hover:text-ink border border-transparent"
            }`}
          >
            <span
              className={`material-symbols-rounded text-[19px] ${
                activeTab === "Settings" ? "text-ink" : "text-ink-muted"
              }`}
              data-active={activeTab === "Settings" ? "true" : "false"}
            >
              settings
            </span>
            <span className="truncate">{t("nav_settings")}</span>
          </button>
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="flex-1 ml-0 md:ml-[228px] p-6 sm:p-8 max-w-[1280px] mx-auto w-full space-y-6">
        {/* DASHBOARD TAB */}
        {activeTab === "Dashboard" && (
          <Dashboard
            balance={balance}
            budgetOverview={budgetOverview}
            budgetStatus={budgetStatus}
            savingGoals={savingGoals}
            chartData={chartData}
            chartPeriod={chartPeriod}
            onChartPeriodChange={setChartPeriod}
            fintelAdvice={fintelAdvice}
            onSetFintelAdvice={setFintelAdvice}
            onAddGoal={() => {
              setEditingGoal(null);
              setShowGoalModal(true);
            }}
            onEditGoal={(goal) => {
              setEditingGoal(goal);
              setShowGoalModal(true);
            }}
            onDeleteGoal={handleDeleteGoal}
            onNavigateToBudget={(openAutoAllocate) => {
              if (openAutoAllocate) setAutoOpenAllocationModal(true);
              setActiveTab("Budget");
            }}
            onNavigateToAccounts={() => setActiveTab("Accounts")}
            showToast={showToast}
          />
        )}

        {/* TRANSACTIONS TAB */}
        {activeTab === "Transactions" && (
          <Transactions
            transactions={transactions}
            transfers={transfers}
            categories={categories}
            accounts={accounts}
            filterType={filterType}
            onFilterTypeChange={setFilterType}
            filterRangeMode={filterRangeMode}
            onApplyRangeFilter={applyRangeFilter}
            filterCategoryId={filterCategoryId}
            onFilterCategoryChange={setFilterCategoryId}
            filterAccountId={filterAccountId}
            onFilterAccountChange={setFilterAccountId}
            filterStartDate={filterStartDate}
            filterEndDate={filterEndDate}
            onFilterStartDateChange={setFilterStartDate}
            onFilterEndDateChange={setFilterEndDate}
            onEditTransaction={openEditTransaction}
            onDeleteTransaction={handleDelete}
            onDeleteTransfer={handleDeleteTransfer}
          />
        )}

        {/* ACCOUNTS TAB */}
        {activeTab === "Accounts" && (
          <div className="h-full">
            <Accounts
              showToast={showToast}
              onCreateGoalRequested={() => {
                setEditingGoal(null);
                setShowGoalModal(true);
              }}
            />
          </div>
        )}

        {/* BUDGET TAB */}
        {activeTab === "Budget" && (
          <div className="h-full">
            <Budget
              showToast={showToast}
              autoOpenAllocationModal={autoOpenAllocationModal}
              onAllocationModalOpened={() => setAutoOpenAllocationModal(false)}
            />
          </div>
        )}

        {/* DEBTS TAB */}
        {activeTab === "Debts" && (
          <div className="h-full">
            <Debts showToast={showToast} openConfirm={openConfirm} closeConfirm={closeConfirm} />
          </div>
        )}

        {/* SETTINGS TAB */}
        {activeTab === "Settings" && (
          <Settings showToast={showToast} openConfirm={openConfirm} closeConfirm={closeConfirm} />
        )}

        {/* AI CHAT TAB */}
        {activeTab === "AI Chat" && (
          <div className="h-full">
            <AIChat showToast={showToast} />
          </div>
        )}
      </main>

      {/* Toast Notifications */}
      <Toast toasts={toasts} onDismiss={dismissToast} />

      {/* Confirmation Modal */}
      <ConfirmationModal
        isOpen={confirmState.isOpen}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel={confirmState.confirmLabel}
        confirmVariant={confirmState.confirmVariant}
        requireTyping={confirmState.requireTyping}
        onConfirm={confirmState.onConfirm}
        onCancel={closeConfirm}
      />

      {/* Unified + Catat Modal (Expense / Income / Transfer) */}
      <TransactionModal
        isOpen={showModal}
        onClose={() => {
          setShowModal(false);
          setEditingTx(null);
        }}
        editingTx={editingTx}
        initialMode={modalInitialMode}
        onSave={handleSaveTransaction}
        onTransferSuccess={() => {
          fetchData();
          showToast(t("transfer_success"), "success");
        }}
        onCreateGoalRequested={() => {
          setShowModal(false);
          setEditingGoal(null);
          setShowGoalModal(true);
        }}
        categories={categories}
        savingGoals={savingGoals}
        budgetOverview={budgetOverview}
        accounts={accounts}
      />

      {/* Saving Goal Modal */}
      <SavingGoalModal
        isOpen={showGoalModal}
        onClose={() => {
          setShowGoalModal(false);
          setEditingGoal(null);
        }}
        editingGoal={editingGoal}
        onSuccess={() => {
          fetchData();
          showToast(t("toast_goal_saved"), "success");
        }}
        onNavigateToAccounts={() => setActiveTab("Accounts")}
      />
    </div>
  );
}

export default App;
