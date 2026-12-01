import { useEffect, useMemo, useRef, useState } from "react";
import {
  type Account,
  type Category,
  type Transaction,
  type Transfer,
} from "../store";
import { useTranslation } from "../useTranslation";
import { getCategoryIcon } from "../utils/categoryIcons";
import {
  formatDateLabel,
  formatRelativeDateGroup,
  formatRupiah,
} from "../utils/formatters";
import { usePresenceTransition, useSlidingTabs } from "../utils/motion";
import { SpendingCalendar } from "./SpendingCalendar";

export type FilterType = "all" | "expense" | "income" | "transfer";
export type FilterRangeMode = "all" | "today" | "7days" | "month" | "custom";

interface TransactionsProps {
  transactions: Transaction[];
  transfers: Transfer[];
  categories: Category[];
  accounts: Account[];
  filterType: FilterType;
  onFilterTypeChange: (type: FilterType) => void;
  filterRangeMode: FilterRangeMode;
  onApplyRangeFilter: (mode: FilterRangeMode) => void;
  filterCategoryId: number | null;
  onFilterCategoryChange: (categoryId: number | null) => void;
  filterAccountId: number | null;
  onFilterAccountChange: (accountId: number | null) => void;
  filterStartDate: string;
  filterEndDate: string;
  onFilterStartDateChange: (date: string) => void;
  onFilterEndDateChange: (date: string) => void;
  onEditTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (id: number) => void;
  onDeleteTransfer: (id: number) => void;
}

type HistoryItem =
  | { kind: "tx"; data: Transaction; date: string; id: number }
  | { kind: "transfer"; data: Transfer; date: string; id: number };

type PopoverId = "date" | "category" | "account" | null;

export function Transactions({
  transactions,
  transfers,
  categories,
  accounts,
  filterType,
  onFilterTypeChange,
  filterRangeMode,
  onApplyRangeFilter,
  filterCategoryId,
  onFilterCategoryChange,
  filterAccountId,
  onFilterAccountChange,
  filterStartDate,
  filterEndDate,
  onFilterStartDateChange,
  onFilterEndDateChange,
  onEditTransaction,
  onDeleteTransaction,
  onDeleteTransfer,
}: TransactionsProps) {
  const { t, language } = useTranslation();
  const [searchQuery, setSearchQuery] = useState("");
  const [showCalendar, setShowCalendar] = useState(false);
  const [openPopover, setOpenPopover] = useState<PopoverId>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  const { containerRef: typeTabsRef, pillRef: typeTabsPillRef } =
    useSlidingTabs(filterType, language);

  const datePopover = usePresenceTransition(
    openPopover === "date",
    "--dropdown-close-dur",
    150
  );
  const categoryPopover = usePresenceTransition(
    openPopover === "category",
    "--dropdown-close-dur",
    150
  );
  const accountPopover = usePresenceTransition(
    openPopover === "account",
    "--dropdown-close-dur",
    150
  );

  // Close popovers on outside click or Escape
  useEffect(() => {
    if (!openPopover) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        toolbarRef.current &&
        !toolbarRef.current.contains(e.target as Node)
      ) {
        setOpenPopover(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenPopover(null);
    };
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [openPopover]);

  const singleSelectedDate =
    filterRangeMode === "custom" &&
    filterStartDate &&
    filterStartDate === filterEndDate
      ? filterStartDate
      : null;

  const hasActiveFilters =
    filterType !== "all" ||
    filterRangeMode !== "all" ||
    filterCategoryId !== null ||
    filterAccountId !== null ||
    searchQuery.trim() !== "";

  const handleResetFilters = () => {
    setSearchQuery("");
    onFilterTypeChange("all");
    onApplyRangeFilter("all");
    onFilterCategoryChange(null);
    onFilterAccountChange(null);
    setOpenPopover(null);
  };

  const handleCalendarDateClick = (clickedDate: string) => {
    if (singleSelectedDate === clickedDate) {
      onApplyRangeFilter("all");
    } else {
      onApplyRangeFilter("custom");
      onFilterStartDateChange(clickedDate);
      onFilterEndDateChange(clickedDate);
    }
  };

  // Merge, search-filter, sort, and group by date
  const groupedItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const items: HistoryItem[] = [];

    if (filterType !== "transfer") {
      transactions.forEach((tx) => {
        if (q) {
          const catName =
            categories.find((c) => c.id === tx.category_id)?.name ?? "";
          const haystack = `${tx.note ?? ""} ${catName} ${
            tx.account_name ?? ""
          }`.toLowerCase();
          if (!haystack.includes(q)) return;
        }
        items.push({
          kind: "tx",
          data: tx,
          date: tx.transaction_date,
          id: tx.id,
        });
      });
    }

    if (
      (filterType === "all" || filterType === "transfer") &&
      filterCategoryId === null
    ) {
      transfers.forEach((tr) => {
        if (q) {
          const haystack = `${tr.note ?? ""} ${tr.from_account_name} ${
            tr.to_account_name
          } ${tr.saving_goal_name ?? ""}`.toLowerCase();
          if (!haystack.includes(q)) return;
        }
        items.push({
          kind: "transfer",
          data: tr,
          date: tr.transfer_date,
          id: tr.id,
        });
      });
    }

    items.sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.id - a.id;
    });

    const groups: { date: string; items: HistoryItem[] }[] = [];
    for (const item of items) {
      const last = groups[groups.length - 1];
      if (last && last.date === item.date) {
        last.items.push(item);
      } else {
        groups.push({ date: item.date, items: [item] });
      }
    }
    return groups;
  }, [transactions, transfers, categories, filterType, filterCategoryId, searchQuery]);

  const activeCategory = categories.find((c) => c.id === filterCategoryId);
  const activeAccount = accounts.find((a) => a.id === filterAccountId);

  const dateButtonLabel =
    filterRangeMode === "all"
      ? t("tx_filter_date")
      : filterRangeMode === "today"
      ? t("filter_range_today")
      : filterRangeMode === "7days"
      ? t("filter_range_7days")
      : filterRangeMode === "month"
      ? t("filter_range_this_month")
      : singleSelectedDate
      ? formatDateLabel(singleSelectedDate, language, { includeYear: false })
      : t("filter_range_custom");

  const filteredCategories = categories.filter(
    (c) => filterType === "all" || c.transaction_type === filterType
  );

  const totalRenderedCount = groupedItems.reduce(
    (acc, g) => acc + g.items.length,
    0
  );

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <h2 className="font-display text-2xl font-semibold text-ink">
          {t("nav_transactions")}
        </h2>
        {singleSelectedDate && (
          <button
            type="button"
            onClick={() => onApplyRangeFilter("all")}
            className="h-8 px-2.5 rounded-md bg-accent-subtle border border-accent/30 text-accent text-xs font-medium flex items-center gap-1.5 btn-press"
          >
            <span>
              {t("tx_active_date_chip", {
                date: formatDateLabel(singleSelectedDate, language),
              })}
            </span>
            <span className="material-symbols-rounded text-[15px]">close</span>
          </button>
        )}
      </header>

      {/* Compact 1-Row Filter Toolbar */}
      <div
        ref={toolbarRef}
        className="surface-card p-2.5 flex flex-wrap items-center gap-2"
      >
        {/* Instant Search */}
        <div className="relative flex-1 min-w-[180px] max-w-xs">
          <span className="material-symbols-rounded text-[18px] text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
            search
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("tx_search_placeholder")}
            className="w-full h-9 pl-8 pr-8 rounded-lg bg-subtle border border-hairline text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:bg-card focus:border-accent transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label={t("action_clear")}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded flex items-center justify-center text-ink-muted hover:text-ink hover:bg-hover"
            >
              <span className="material-symbols-rounded text-[15px]">close</span>
            </button>
          )}
        </div>

        {/* Sliding Segmented Type Control */}
        <div ref={typeTabsRef} role="tablist" className="t-tabs">
          <span
            ref={typeTabsPillRef}
            className="t-tabs-pill"
            aria-hidden="true"
          />
          {(
            [
              { id: "all", label: t("tx_all") },
              { id: "expense", label: t("tx_tab_expense") },
              { id: "income", label: t("tx_tab_income") },
              { id: "transfer", label: t("transfer_title") },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filterType === tab.id}
              onClick={() => onFilterTypeChange(tab.id)}
              className="t-tab text-xs font-medium"
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Popover Filters */}
        <div className="flex flex-wrap items-center gap-1.5 ml-auto">
          {/* Date Range Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() =>
                setOpenPopover(openPopover === "date" ? null : "date")
              }
              aria-expanded={openPopover === "date"}
              className={`h-9 px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 btn-press ${
                filterRangeMode !== "all"
                  ? "bg-accent-subtle border-accent text-accent font-semibold"
                  : "bg-card border-hairline text-ink-secondary hover:bg-hover hover:text-ink"
              }`}
            >
              <span className="material-symbols-rounded text-[16px]">
                date_range
              </span>
              <span>{dateButtonLabel}</span>
              <span className="material-symbols-rounded text-[15px]">
                expand_more
              </span>
            </button>

            {datePopover.shouldRender && (
              <div
                data-origin="top-right"
                className={`t-dropdown ${datePopover.stateClass} surface-overlay absolute right-0 mt-1.5 w-60 p-2 z-30 space-y-1`}
              >
                {(
                  [
                    { id: "all", label: t("filter_range_all") },
                    { id: "today", label: t("filter_range_today") },
                    { id: "7days", label: t("filter_range_7days") },
                    { id: "month", label: t("filter_range_this_month") },
                    { id: "custom", label: t("filter_range_custom") },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onApplyRangeFilter(opt.id);
                      if (opt.id !== "custom") setOpenPopover(null);
                    }}
                    className={`w-full h-9 px-2.5 rounded-md text-xs font-medium flex items-center justify-between transition-colors ${
                      filterRangeMode === opt.id
                        ? "bg-accent-subtle text-accent font-semibold"
                        : "text-ink hover:bg-hover"
                    }`}
                  >
                    <span>{opt.label}</span>
                    {filterRangeMode === opt.id && (
                      <span className="material-symbols-rounded text-[16px]">
                        check
                      </span>
                    )}
                  </button>
                ))}

                {filterRangeMode === "custom" && (
                  <div className="pt-2 mt-1 border-t border-hairline space-y-2 px-1">
                    <input
                      type="date"
                      value={filterStartDate}
                      onChange={(e) => onFilterStartDateChange(e.target.value)}
                      className="w-full h-8 px-2 rounded-md border border-hairline bg-subtle text-xs num-tabular text-ink focus:outline-none focus:border-accent"
                    />
                    <input
                      type="date"
                      value={filterEndDate}
                      onChange={(e) => onFilterEndDateChange(e.target.value)}
                      className="w-full h-8 px-2 rounded-md border border-hairline bg-subtle text-xs num-tabular text-ink focus:outline-none focus:border-accent"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Category Popover */}
          {filterType !== "transfer" && (
            <div className="relative">
              <button
                type="button"
                onClick={() =>
                  setOpenPopover(openPopover === "category" ? null : "category")
                }
                aria-expanded={openPopover === "category"}
                className={`h-9 px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 btn-press ${
                  filterCategoryId !== null
                    ? "bg-accent-subtle border-accent text-accent font-semibold"
                    : "bg-card border-hairline text-ink-secondary hover:bg-hover hover:text-ink"
                }`}
              >
                <span className="material-symbols-rounded text-[16px]">
                  sell
                </span>
                <span className="max-w-[110px] truncate">
                  {activeCategory ? activeCategory.name : t("tx_filter_category")}
                </span>
                <span className="material-symbols-rounded text-[15px]">
                  expand_more
                </span>
              </button>

              {categoryPopover.shouldRender && (
                <div
                  data-origin="top-right"
                  className={`t-dropdown ${categoryPopover.stateClass} surface-overlay absolute right-0 mt-1.5 w-56 max-h-72 overflow-y-auto p-1.5 z-30 space-y-0.5`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onFilterCategoryChange(null);
                      setOpenPopover(null);
                    }}
                    className={`w-full h-9 px-2.5 rounded-md text-xs font-medium flex items-center justify-between transition-colors ${
                      filterCategoryId === null
                        ? "bg-accent-subtle text-accent font-semibold"
                        : "text-ink hover:bg-hover"
                    }`}
                  >
                    <span>{t("filter_all_categories")}</span>
                    {filterCategoryId === null && (
                      <span className="material-symbols-rounded text-[16px]">
                        check
                      </span>
                    )}
                  </button>
                  {filteredCategories.map((cat) => {
                    const isSelected = filterCategoryId === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          onFilterCategoryChange(isSelected ? null : cat.id);
                          setOpenPopover(null);
                        }}
                        className={`w-full h-9 px-2.5 rounded-md text-xs font-medium flex items-center justify-between gap-2 transition-colors ${
                          isSelected
                            ? "bg-accent-subtle text-accent font-semibold"
                            : "text-ink hover:bg-hover"
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <span className="material-symbols-rounded text-[16px] text-ink-muted">
                            {getCategoryIcon(cat.name, cat.group_type)}
                          </span>
                          <span className="truncate">{cat.name}</span>
                        </span>
                        {isSelected && (
                          <span className="material-symbols-rounded text-[16px] shrink-0">
                            check
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Account Popover */}
          {accounts.length > 0 && (
            <div className="relative">
              <button
                type="button"
                onClick={() =>
                  setOpenPopover(openPopover === "account" ? null : "account")
                }
                aria-expanded={openPopover === "account"}
                className={`h-9 px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 btn-press ${
                  filterAccountId !== null
                    ? "bg-accent-subtle border-accent text-accent font-semibold"
                    : "bg-card border-hairline text-ink-secondary hover:bg-hover hover:text-ink"
                }`}
              >
                <span className="material-symbols-rounded text-[16px]">
                  account_balance
                </span>
                <span className="max-w-[110px] truncate">
                  {activeAccount ? activeAccount.name : t("tx_filter_account")}
                </span>
                <span className="material-symbols-rounded text-[15px]">
                  expand_more
                </span>
              </button>

              {accountPopover.shouldRender && (
                <div
                  data-origin="top-right"
                  className={`t-dropdown ${accountPopover.stateClass} surface-overlay absolute right-0 mt-1.5 w-56 max-h-72 overflow-y-auto p-1.5 z-30 space-y-0.5`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onFilterAccountChange(null);
                      setOpenPopover(null);
                    }}
                    className={`w-full h-9 px-2.5 rounded-md text-xs font-medium flex items-center justify-between transition-colors ${
                      filterAccountId === null
                        ? "bg-accent-subtle text-accent font-semibold"
                        : "text-ink hover:bg-hover"
                    }`}
                  >
                    <span>{t("filter_all_accounts")}</span>
                    {filterAccountId === null && (
                      <span className="material-symbols-rounded text-[16px]">
                        check
                      </span>
                    )}
                  </button>
                  {accounts.map((acc) => {
                    const isSelected = filterAccountId === acc.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => {
                          onFilterAccountChange(isSelected ? null : acc.id);
                          setOpenPopover(null);
                        }}
                        className={`w-full h-9 px-2.5 rounded-md text-xs font-medium flex items-center justify-between gap-2 transition-colors ${
                          isSelected
                            ? "bg-accent-subtle text-accent font-semibold"
                            : "text-ink hover:bg-hover"
                        }`}
                      >
                        <span className="truncate">{acc.name}</span>
                        {isSelected && (
                          <span className="material-symbols-rounded text-[16px] shrink-0">
                            check
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Calendar Toggle */}
          <button
            type="button"
            onClick={() => setShowCalendar((prev) => !prev)}
            aria-pressed={showCalendar}
            className={`h-9 px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 btn-press ${
              showCalendar
                ? "bg-action text-action-ink border-action"
                : "bg-card border-hairline text-ink-secondary hover:bg-hover hover:text-ink"
            }`}
          >
            <span className="material-symbols-rounded text-[16px]">
              calendar_month
            </span>
            <span>{t("tx_calendar_toggle")}</span>
          </button>

          {/* Reset Filters */}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="h-9 px-2.5 rounded-lg text-xs font-medium text-ink-muted hover:text-ink hover:bg-hover btn-press"
            >
              {t("tx_filter_reset")}
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Spending Calendar */}
      {showCalendar && (
        <SpendingCalendar
          selectedDate={singleSelectedDate}
          onDateClick={handleCalendarDateClick}
        />
      )}

      {/* Date-Grouped Transaction Ledger */}
      <section className="surface-card overflow-hidden">
        {totalRenderedCount === 0 ? (
          <div className="py-14 px-6 text-center space-y-2">
            <span className="material-symbols-rounded text-3xl text-ink-muted/60">
              receipt_long
            </span>
            <p className="text-sm font-semibold text-ink">
              {hasActiveFilters
                ? t("tx_empty_filtered_title")
                : t("tx_empty_no_data_title")}
            </p>
            <p className="text-xs text-ink-muted max-w-sm mx-auto">
              {hasActiveFilters
                ? t("tx_empty_filtered_desc")
                : t("tx_empty_no_data_desc")}
            </p>
            {hasActiveFilters && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="h-9 px-3.5 rounded-lg border border-hairline bg-card hover:bg-hover text-xs font-medium text-ink btn-press"
                >
                  {t("tx_filter_reset")}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div>
            {groupedItems.map((group) => (
              <div key={group.date}>
                {/* Date Group Header */}
                <div className="px-4 py-2 bg-subtle border-y first:border-t-0 border-hairline flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink-secondary">
                    {formatRelativeDateGroup(group.date, language)}
                  </span>
                  <span className="text-[11px] text-ink-muted num-tabular">
                    {formatDateLabel(group.date, language)}
                  </span>
                </div>

                {/* Rows */}
                <div className="divide-y divide-hairline">
                  {group.items.map((item) => {
                    if (item.kind === "tx") {
                      const tx = item.data;
                      const cat = categories.find(
                        (c) => c.id === tx.category_id
                      );
                      const catName = cat?.name ?? "";
                      const icon = getCategoryIcon(catName, cat?.group_type);
                      const isIncome = tx.transaction_type === "income";
                      const title =
                        tx.note?.replace(/^AI:\s*/, "").trim() ||
                        catName ||
                        t("tx_no_description");

                      return (
                        <div
                          key={`tx-${tx.id}`}
                          className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-hover/60 group transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div
                              className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
                                isIncome
                                  ? "bg-positive-subtle border-positive/20 text-positive"
                                  : "bg-subtle border-hairline text-ink-secondary"
                              }`}
                            >
                              <span className="material-symbols-rounded text-[18px]">
                                {icon}
                              </span>
                            </div>

                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-ink truncate">
                                {title}
                              </p>
                              <div className="flex items-center gap-1.5 flex-wrap text-xs text-ink-muted mt-0.5">
                                {catName && <span>{catName}</span>}
                                {tx.account_name && (
                                  <>
                                    <span>·</span>
                                    <span>{tx.account_name}</span>
                                  </>
                                )}
                                {tx.source === "ai_chat" && (
                                  <>
                                    <span>·</span>
                                    <span className="inline-flex items-center gap-0.5 text-ink-secondary">
                                      <span className="material-symbols-rounded text-[13px]">
                                        auto_awesome
                                      </span>
                                      {t("tx_source_ai")}
                                    </span>
                                  </>
                                )}
                                {tx.related_debt_id && (
                                  <>
                                    <span>·</span>
                                    <span className="px-1.5 py-0.5 rounded bg-subtle border border-hairline text-[10px] font-medium text-ink-secondary">
                                      {t("tx_debt_badge")}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <span
                              className={`text-sm font-semibold num-tabular text-right ${
                                isIncome ? "text-positive" : "text-ink"
                              }`}
                            >
                              {isIncome
                                ? formatRupiah(tx.amount, { signed: true })
                                : formatRupiah(-tx.amount)}
                            </span>

                            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={() => onEditTransaction(tx)}
                                aria-label={t("action_edit")}
                                className="w-8 h-8 rounded-md flex items-center justify-center text-ink-muted hover:text-ink hover:bg-hover btn-press"
                              >
                                <span className="material-symbols-rounded text-[16px]">
                                  edit
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteTransaction(tx.id)}
                                aria-label={t("action_delete")}
                                className="w-8 h-8 rounded-md flex items-center justify-center text-ink-muted hover:text-danger hover:bg-danger-subtle btn-press"
                              >
                                <span className="material-symbols-rounded text-[16px]">
                                  delete
                                </span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    }

                    // Transfer Row
                    const tr = item.data;
                    const trTitle =
                      tr.saving_effect === "deposit"
                        ? t("transfer_history_deposit", {
                            goal: tr.saving_goal_name || t("dash_saving_goals"),
                          })
                        : tr.saving_effect === "withdrawal"
                        ? t("transfer_history_withdrawal", {
                            goal: tr.saving_goal_name || t("dash_saving_goals"),
                          })
                        : `${tr.from_account_name} → ${tr.to_account_name}`;

                    const trBadge =
                      tr.saving_effect === "deposit"
                        ? t("tx_transfer_deposit_badge")
                        : tr.saving_effect === "withdrawal"
                        ? t("tx_transfer_withdrawal_badge")
                        : t("transfer_history_label");

                    return (
                      <div
                        key={`tr-${tr.id}`}
                        className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-hover/60 group transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="w-9 h-9 rounded-lg border border-hairline bg-subtle text-ink-secondary flex items-center justify-center shrink-0">
                            <span className="material-symbols-rounded text-[18px]">
                              sync_alt
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-ink truncate">
                              {trTitle}
                            </p>
                            <div className="flex items-center gap-1.5 flex-wrap text-xs text-ink-muted mt-0.5">
                              <span>
                                {tr.from_account_name} → {tr.to_account_name}
                              </span>
                              <span>·</span>
                              <span className="px-1.5 py-0.5 rounded bg-subtle border border-hairline text-[10px] font-medium text-ink-secondary">
                                {trBadge}
                              </span>
                              {tr.note && (
                                <>
                                  <span>·</span>
                                  <span className="truncate">{tr.note}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-sm font-semibold num-tabular text-ink-secondary text-right">
                            {formatRupiah(tr.amount)}
                          </span>
                          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => onDeleteTransfer(tr.id)}
                              aria-label={t("action_delete")}
                              className="w-8 h-8 rounded-md flex items-center justify-center text-ink-muted hover:text-danger hover:bg-danger-subtle btn-press"
                            >
                              <span className="material-symbols-rounded text-[16px]">
                                delete
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
