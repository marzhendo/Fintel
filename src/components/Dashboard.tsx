import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  type BalanceResult,
  type BudgetOverview,
  type BudgetStatus,
  type SavingGoal,
} from "../store";
import { useTranslation } from "../useTranslation";
import {
  formatDateLabel,
  formatMonthYearLabel,
  formatPercent,
  formatRupiah,
} from "../utils/formatters";
import { useSlidingTabs } from "../utils/motion";
import { type ToastVariant } from "./Toast";

export interface ChartPoint {
  label: string;
  income: number;
  expense: number;
}

interface DashboardProps {
  balance: BalanceResult | null;
  budgetOverview: BudgetOverview | null;
  budgetStatus: BudgetStatus | null;
  savingGoals: SavingGoal[];
  chartData: ChartPoint[];
  chartPeriod: "daily" | "monthly";
  onChartPeriodChange: (period: "daily" | "monthly") => void;
  fintelAdvice: string | null;
  onSetFintelAdvice: (advice: string | null) => void;
  onAddGoal: () => void;
  onEditGoal: (goal: SavingGoal) => void;
  onDeleteGoal: (goalId: number, goalName: string) => void;
  onNavigateToBudget: (openAutoAllocate?: boolean) => void;
  onNavigateToAccounts: () => void;
  showToast: (message: string, variant?: ToastVariant, duration?: number) => void;
}

export function Dashboard({
  balance,
  budgetOverview,
  budgetStatus,
  savingGoals,
  chartData,
  chartPeriod,
  onChartPeriodChange,
  fintelAdvice,
  onSetFintelAdvice,
  onAddGoal,
  onEditGoal,
  onDeleteGoal,
  onNavigateToBudget,
  onNavigateToAccounts,
  showToast,
}: DashboardProps) {
  const { t, language } = useTranslation();
  const [isLoadingAdvice, setIsLoadingAdvice] = useState(false);

  const { containerRef: chartTabsRef, pillRef: chartTabsPillRef } =
    useSlidingTabs(chartPeriod, language);

  const now = new Date();
  const currentMonthIso = `${now.getFullYear()}-${String(
    now.getMonth() + 1
  ).padStart(2, "0")}`;
  const currentMonthLabel = formatMonthYearLabel(currentMonthIso, language, {
    longMonth: true,
  });

  const weeklyCategories = budgetOverview
    ? [
        ...budgetOverview.fixed.categories,
        ...budgetOverview.wants.categories,
        ...budgetOverview.savings.categories,
      ].filter((c) => c.period === "weekly" && c.base_limit > 0)
    : [];

  const hasUnsetBudgetCategories = budgetOverview
    ? [
        ...budgetOverview.fixed.categories,
        ...budgetOverview.wants.categories,
      ].some((c) => c.status === "unset" || c.base_limit === 0)
    : false;

  const hasBudgetPlan =
    (budgetOverview && budgetOverview.monthly_income > 0) ||
    (budgetStatus && budgetStatus.income > 0);

  const daysUntilMonday = (8 - now.getDay()) % 7 || 7;
  const resetLabel =
    daysUntilMonday === 1
      ? t("dash_weekly_reset_tomorrow")
      : t("dash_weekly_reset_days", { days: daysUntilMonday });

  // Monthly budget groups
  const fixedSpent = budgetOverview
    ? budgetOverview.fixed.total_spent
    : budgetStatus?.real.needs_spent || 0;
  const fixedLimit = budgetOverview
    ? budgetOverview.fixed.total_limit
    : budgetStatus?.ideal.needs || 0;

  const wantsSpent = budgetOverview
    ? budgetOverview.wants.total_spent
    : budgetStatus?.real.wants_spent || 0;
  const wantsLimit = budgetOverview
    ? budgetOverview.wants.total_limit
    : budgetStatus?.ideal.wants || 0;

  const savingsSpent = budgetOverview
    ? budgetOverview.savings.total_spent
    : budgetStatus?.real.savings_amount || 0;
  const savingsLimit = budgetOverview
    ? budgetOverview.savings.total_limit
    : budgetStatus?.ideal.savings || 0;

  const budgetGroups = [
    {
      key: "fixed",
      label: t("dash_fixed"),
      spent: fixedSpent,
      limit: fixedLimit,
      isSavings: false,
    },
    {
      key: "wants",
      label: t("dash_wants"),
      spent: wantsSpent,
      limit: wantsLimit,
      isSavings: false,
    },
    {
      key: "savings",
      label: t("dash_savings"),
      spent: savingsSpent,
      limit: savingsLimit,
      isSavings: true,
    },
  ];

  const handleRefreshAdvice = async () => {
    if (isLoadingAdvice) return;
    setIsLoadingAdvice(true);
    try {
      const advice = await invoke<string>("generate_fintel_advice", {
        currentMonth: currentMonthIso,
      });
      onSetFintelAdvice(advice);
    } catch (e) {
      onSetFintelAdvice(t("dash_advice_error"));
      showToast(String(e), "error");
    } finally {
      setIsLoadingAdvice(false);
    }
  };

  const monthlyNet = balance?.monthly_balance ?? 0;

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <header className="flex items-baseline justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <h2 className="font-display text-2xl font-semibold text-ink">
            {t("nav_dashboard")}
          </h2>
          <span className="text-xs font-medium text-ink-muted">
            {currentMonthLabel}
          </span>
        </div>
        <button
          type="button"
          onClick={onNavigateToAccounts}
          className="text-xs font-medium text-ink-secondary hover:text-ink transition-colors flex items-center gap-1"
        >
          <span>{t("nav_accounts")}</span>
          <span className="material-symbols-rounded text-[15px]">
            arrow_forward
          </span>
        </button>
      </header>

      {/* ZONE 1: Balance & Monthly Cash Flow KPI Strip */}
      <section className="surface-card grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-hairline overflow-hidden">
        {/* Total Balance + Available / Savings split */}
        <div className="p-5 sm:col-span-2 lg:col-span-1">
          <p className="text-xs font-medium text-ink-muted">
            {t("dash_total_balance")}
          </p>
          <p className="font-display text-2xl font-bold text-ink num-tabular mt-1">
            {formatRupiah(balance?.balance ?? 0)}
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2.5 text-[11px] text-ink-secondary num-tabular">
            <span>
              {t("dash_balance_available")}:{" "}
              <strong className="font-semibold text-ink">
                {formatRupiah(balance?.available_balance ?? 0)}
              </strong>
            </span>
            <span className="text-border-strong">·</span>
            <span>
              {t("dash_balance_savings")}:{" "}
              <strong className="font-semibold text-ink">
                {formatRupiah(balance?.savings_balance ?? 0)}
              </strong>
            </span>
          </div>
        </div>

        {/* Monthly Income */}
        <div className="p-5">
          <p className="text-xs font-medium text-ink-muted">
            {t("dash_monthly_income")}
          </p>
          <p className="font-display text-xl font-semibold text-positive num-tabular mt-1.5">
            {formatRupiah(balance?.monthly_income ?? 0, { signed: true })}
          </p>
          <p className="text-[11px] text-ink-muted mt-2">
            {currentMonthLabel}
          </p>
        </div>

        {/* Monthly Expense */}
        <div className="p-5">
          <p className="text-xs font-medium text-ink-muted">
            {t("dash_monthly_expense")}
          </p>
          <p className="font-display text-xl font-semibold text-ink num-tabular mt-1.5">
            {formatRupiah(balance?.monthly_expense ?? 0)}
          </p>
          <p className="text-[11px] text-ink-muted mt-2">
            {currentMonthLabel}
          </p>
        </div>

        {/* Monthly Net */}
        <div className="p-5">
          <p className="text-xs font-medium text-ink-muted">
            {t("dash_monthly_net")}
          </p>
          <p
            className={`font-display text-xl font-semibold num-tabular mt-1.5 ${
              monthlyNet > 0
                ? "text-positive"
                : monthlyNet < 0
                ? "text-danger"
                : "text-ink"
            }`}
          >
            {formatRupiah(monthlyNet, { signed: true })}
          </p>
          <p className="text-[11px] text-ink-muted mt-2">
            {t("dash_income")} − {t("dash_expense")}
          </p>
        </div>
      </section>

      {/* ZONE 2: Unified Budget Health & Weekly Limits */}
      <section className="surface-card p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h3 className="font-display text-sm font-semibold text-ink">
              {t("dash_budget_health")}
            </h3>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-subtle border border-hairline text-ink-secondary">
              {resetLabel}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {hasUnsetBudgetCategories && (
              <button
                type="button"
                onClick={() => onNavigateToBudget(true)}
                className="h-8 px-3 rounded-lg bg-warning-subtle border border-warning/25 text-warning text-xs font-medium hover:bg-warning/15 btn-press"
              >
                {t("budget_auto_allocate_btn")}
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigateToBudget(false)}
              className="h-8 px-3 rounded-lg border border-hairline bg-card hover:bg-hover text-xs font-medium text-ink-secondary hover:text-ink btn-press"
            >
              {t("nav_budget")} →
            </button>
          </div>
        </div>

        {/* Monthly 3-Group Health Bars */}
        {hasBudgetPlan && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {budgetGroups.map((group) => {
              const rawPct =
                group.limit > 0 ? (group.spent / group.limit) * 100 : 0;
              const pct = Math.min(rawPct, 100);
              const barColor = group.isSavings
                ? rawPct >= 100
                  ? "bg-positive"
                  : rawPct >= 80
                  ? "bg-warning"
                  : "bg-accent"
                : rawPct > 100
                ? "bg-danger"
                : rawPct >= 80
                ? "bg-warning"
                : "bg-positive";
              const pctTextColor = group.isSavings
                ? rawPct >= 100
                  ? "text-positive"
                  : "text-ink"
                : rawPct > 100
                ? "text-danger"
                : rawPct >= 80
                ? "text-warning"
                : "text-ink";

              return (
                <div
                  key={group.key}
                  className="p-3.5 rounded-lg bg-subtle border border-hairline space-y-2"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-medium text-ink-secondary">
                      {group.label}
                    </span>
                    <span
                      className={`text-xs font-semibold num-tabular ${pctTextColor}`}
                    >
                      {formatPercent(rawPct, 0, language)}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-hairline overflow-hidden">
                    <div
                      className={`h-full rounded-full ${barColor}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-ink-muted num-tabular">
                    {t("dash_of_limit", {
                      spent: formatRupiah(group.spent),
                      limit: formatRupiah(group.limit),
                    })}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {/* Weekly Category Envelopes */}
        <div className="pt-4 border-t border-hairline space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-medium text-ink-muted uppercase tracking-wider">
              {t("dash_weekly_envelopes")}
            </h4>
          </div>

          {weeklyCategories.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {weeklyCategories.map((c) => {
                const pct = Math.min(c.percentage, 100);
                const barColor =
                  c.status === "over"
                    ? "bg-danger"
                    : c.status === "waspada"
                    ? "bg-warning"
                    : "bg-positive";
                const remainingColor =
                  c.remaining < 0 ? "text-danger" : "text-positive";

                return (
                  <div
                    key={c.category_id}
                    className="p-3 rounded-lg border border-hairline bg-card space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-ink truncate">
                        {c.category_name}
                      </span>
                      <span
                        className={`text-xs font-semibold num-tabular shrink-0 ${remainingColor}`}
                      >
                        {c.remaining >= 0
                          ? t("dash_weekly_remaining", {
                              amount: formatRupiah(c.remaining),
                            })
                          : t("dash_weekly_over", {
                              amount: formatRupiah(Math.abs(c.remaining)),
                            })}
                      </span>
                    </div>
                    <div className="w-full h-1 rounded-full bg-hairline overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-ink-muted num-tabular">
                      <span>
                        {t("dash_used_percent", {
                          percent: Math.round(c.percentage),
                        })}
                      </span>
                      <span>
                        {t("dash_limit_label", {
                          amount: formatRupiah(c.effective_limit),
                        })}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-subtle border border-hairline">
              <p className="text-xs text-ink-secondary">
                {t("dash_no_weekly_categories")}
              </p>
              <button
                type="button"
                onClick={() => onNavigateToBudget(false)}
                className="text-xs font-medium text-accent hover:underline"
              >
                {t("dash_go_to_budget")}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* ZONE 3: Cash Flow Chart (2/3) + Compact Saving Goals (1/3) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Cash Flow Line Chart */}
        <section className="surface-card p-5 lg:col-span-2 flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h3 className="font-display text-sm font-semibold text-ink">
              {t("dash_cash_flow")}
            </h3>
            <div ref={chartTabsRef} role="tablist" className="t-tabs">
              <span
                ref={chartTabsPillRef}
                className="t-tabs-pill"
                aria-hidden="true"
              />
              <button
                type="button"
                role="tab"
                aria-selected={chartPeriod === "daily"}
                onClick={() => onChartPeriodChange("daily")}
                className="t-tab text-xs font-medium"
              >
                {t("dash_chart_daily")}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={chartPeriod === "monthly"}
                onClick={() => onChartPeriodChange("monthly")}
                className="t-tab text-xs font-medium"
              >
                {t("dash_chart_monthly")}
              </button>
            </div>
          </div>

          <div className="h-60 w-full text-xs">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={chartData}
                  margin={{ top: 6, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#E5E7EB"
                  />
                  <XAxis
                    dataKey="label"
                    stroke="#64748B"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="#64748B"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    width={64}
                    tickFormatter={(val: number) =>
                      formatRupiah(val, { compact: true, language })
                    }
                  />
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => [
                      formatRupiah(Number(value) || 0),
                      String(name),
                    ]}
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      border: "1px solid #E5E7EB",
                      borderRadius: "8px",
                      boxShadow:
                        "0px 8px 20px -4px oklch(0 0 0 / 0.08), 0px 2px 6px -1px oklch(0 0 0 / 0.04)",
                      fontSize: "12px",
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="income"
                    stroke="#059669"
                    strokeWidth={2}
                    dot={{ r: 3, fill: "#059669" }}
                    activeDot={{ r: 5 }}
                    name={t("dash_income")}
                  />
                  <Line
                    type="monotone"
                    dataKey="expense"
                    stroke="#DC2626"
                    strokeWidth={2}
                    dot={{ r: 3, fill: "#DC2626" }}
                    activeDot={{ r: 5 }}
                    name={t("dash_expense")}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-ink-muted">
                {t("dash_no_chart_data")}
              </div>
            )}
          </div>

          <div className="flex items-center gap-4 mt-3 pt-3 border-t border-hairline text-xs text-ink-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-positive" />
              {t("dash_income")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-danger" />
              {t("dash_expense")}
            </span>
          </div>
        </section>

        {/* Compact Saving Goals */}
        <section className="surface-card p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="font-display text-sm font-semibold text-ink">
              {t("dash_saving_goals")}
            </h3>
            <button
              type="button"
              onClick={onAddGoal}
              className="h-8 px-2.5 rounded-md border border-hairline bg-card hover:bg-hover text-xs font-medium text-ink-secondary hover:text-ink flex items-center gap-1 btn-press"
            >
              <span className="material-symbols-rounded text-[15px]">add</span>
              <span>{t("dash_add_goal").replace(/^\+\s*/, "")}</span>
            </button>
          </div>

          {savingGoals.length > 0 ? (
            <div className="divide-y divide-hairline flex-1 overflow-y-auto">
              {savingGoals.map((goal) => {
                const pct =
                  goal.target_amount > 0
                    ? Math.min((goal.current_amount / goal.target_amount) * 100, 100)
                    : 0;
                return (
                  <div key={goal.id} className="py-3 first:pt-1 last:pb-0 group">
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-ink truncate">
                          {goal.name}
                        </p>
                        <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-ink-muted">
                          {goal.account_name && (
                            <span className="truncate">{goal.account_name}</span>
                          )}
                          {goal.account_name && goal.target_date && (
                            <span>·</span>
                          )}
                          {goal.target_date && (
                            <span className="num-tabular">
                              {t("dash_goal_due", {
                                date: formatDateLabel(goal.target_date, language),
                              })}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-xs font-semibold num-tabular text-accent">
                          {Math.round(pct)}%
                        </span>
                        <div className="flex items-center opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => onEditGoal(goal)}
                            aria-label={t("action_edit")}
                            className="w-6 h-6 rounded flex items-center justify-center text-ink-muted hover:text-ink hover:bg-hover"
                          >
                            <span className="material-symbols-rounded text-[14px]">
                              edit
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteGoal(goal.id, goal.name)}
                            aria-label={t("action_delete")}
                            className="w-6 h-6 rounded flex items-center justify-center text-ink-muted hover:text-danger hover:bg-danger-subtle"
                          >
                            <span className="material-symbols-rounded text-[14px]">
                              delete
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="w-full h-1.5 rounded-full bg-hairline overflow-hidden mb-1.5">
                      <div
                        className="h-full rounded-full bg-accent"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] num-tabular">
                      <span className="font-medium text-ink">
                        {formatRupiah(goal.current_amount)}
                      </span>
                      <span className="text-ink-muted">
                        {formatRupiah(goal.target_amount)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
              <p className="text-xs text-ink-muted">{t("dash_no_goals")}</p>
            </div>
          )}
        </section>
      </div>

      {/* ZONE 4: Quiet On-Demand AI Advice Card */}
      <section className="surface-card p-5">
        <div className="flex items-center justify-between gap-3 mb-2.5">
          <div className="flex items-center gap-2">
            <span className="material-symbols-rounded text-[18px] text-ink-secondary">
              auto_awesome
            </span>
            <h3 className="font-display text-sm font-semibold text-ink">
              {t("dash_fintel_advice")}
            </h3>
          </div>
          <button
            type="button"
            onClick={handleRefreshAdvice}
            disabled={isLoadingAdvice}
            className="h-9 px-3.5 rounded-lg border border-hairline bg-card hover:bg-hover text-xs font-medium text-ink btn-press disabled:opacity-50"
          >
            {t("dash_refresh_advice")}
          </button>
        </div>

        <div className="text-[13px] text-ink-secondary leading-relaxed">
          {isLoadingAdvice ? (
            <span
              className="t-shimmer text-xs font-medium"
              data-text={t("dash_fetching_advice")}
            >
              {t("dash_fetching_advice")}
            </span>
          ) : fintelAdvice ? (
            <p className="whitespace-pre-wrap text-ink">{fintelAdvice}</p>
          ) : (
            <p className="text-ink-muted">
              {t("dash_advice_prompt", { action: t("dash_refresh_advice") })}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
