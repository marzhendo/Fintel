import { useState, useEffect, useMemo } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useTranslation } from "../useTranslation";
import {
  useStore,
  EnvelopePreview,
  AutoAllocationInputItem,
  AutoAllocationPreview,
  AllocationPercentItem,
} from "../store";
import { getCategoryIcon } from "../utils/categoryIcons";
import {
  formatMonthYearLabel,
  formatPercent,
  formatRupiah,
  formatWeekRangeLabel,
} from "../utils/formatters";
import { usePresenceTransition } from "../utils/motion";
import { ConfirmationModal } from "./ConfirmationModal";

interface CategoryBudgetSettingItem {
  category_id: number;
  category_name: string;
  group_type: string | null;
  limit_amount: number;
  period: "weekly" | "monthly";
  anchor_date: string | null;
  monthly_limit: number;
}

interface DraftItem {
  period: "weekly" | "monthly";
  amount: number;
}

interface AutoDraftItem {
  bp: number; // integer basis points (1% = 100 bp, 0.5% = 50 bp)
  period: "weekly" | "monthly";
  inputStr: string;
}

interface BudgetProps {
  showToast: (
    msg: string,
    variant?: "success" | "error" | "info" | "warning"
  ) => void;
  autoOpenAllocationModal?: boolean;
  onAllocationModalOpened?: () => void;
}

export function Budget({
  showToast,
  autoOpenAllocationModal,
  onAllocationModalOpened,
}: BudgetProps) {
  const { t, language } = useTranslation();
  const { budgetOverview, budgetStatus, triggerRefresh, refreshFlag } =
    useStore();

  const [categories, setCategories] = useState<CategoryBudgetSettingItem[]>([]);
  const [drafts, setDrafts] = useState<Record<number, DraftItem>>({});
  const [savedItems, setSavedItems] = useState<Record<number, DraftItem>>({});
  const [activeRowId, setActiveRowId] = useState<number | null>(null);

  const [income, setIncome] = useState<number>(0);
  const [isEditingIncome, setIsEditingIncome] = useState(false);
  const [incomeInput, setIncomeInput] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const [preview, setPreview] = useState<EnvelopePreview | null>(null);

  // Carry-over reset confirmation modal
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [confirmCarryAmount, setConfirmCarryAmount] = useState(0);
  const [pendingSaveList, setPendingSaveList] = useState<
    { category_id: number; period: "weekly" | "monthly"; amount: number }[]
  >([]);

  // Auto-Allocate modal state
  const [isAutoModalOpen, setIsAutoModalOpen] = useState(false);
  const [autoDrafts, setAutoDrafts] = useState<Record<number, AutoDraftItem>>(
    {}
  );
  const [autoPreview, setAutoPreview] = useState<AutoAllocationPreview | null>(
    null
  );
  const [isApplyingAuto, setIsApplyingAuto] = useState(false);

  const autoModalPresence = usePresenceTransition(
    isAutoModalOpen,
    "--modal-close-dur",
    150
  );

  const loadData = async () => {
    try {
      const items = await invoke<CategoryBudgetSettingItem[]>(
        "get_category_budgets"
      );
      setCategories(items);

      const draftMap: Record<number, DraftItem> = {};
      const savedMap: Record<number, DraftItem> = {};
      items.forEach((item) => {
        const period = item.period === "weekly" ? "weekly" : "monthly";
        const amount = item.limit_amount ?? item.monthly_limit ?? 0;
        draftMap[item.category_id] = { period, amount };
        savedMap[item.category_id] = { period, amount };
      });
      setDrafts(draftMap);
      setSavedItems(savedMap);

      const curIncome =
        budgetOverview?.monthly_income ?? budgetStatus?.income ?? 0;
      setIncome(curIncome);
      setIncomeInput(curIncome.toString());
    } catch (e) {
      showToast(String(e), "error");
    }
  };

  useEffect(() => {
    loadData();
  }, [refreshFlag, budgetOverview?.monthly_income, budgetStatus?.income]);

  useEffect(() => {
    if (!isAutoModalOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsAutoModalOpen(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isAutoModalOpen]);

  const openAutoAllocationModal = async () => {
    try {
      const savedPercents = await invoke<AllocationPercentItem[]>(
        "get_allocation_percents"
      );
      const bpMap = new Map<number, number>();
      savedPercents.forEach((p) => {
        if (p.bp > 0) bpMap.set(p.category_id, p.bp);
      });

      const nextAutoDrafts: Record<number, AutoDraftItem> = {};
      const previewInputs: AutoAllocationInputItem[] = [];

      categories.forEach((cat) => {
        const bp = bpMap.get(cat.category_id) ?? 0;
        const period = drafts[cat.category_id]?.period || "monthly";
        nextAutoDrafts[cat.category_id] = {
          bp,
          period,
          inputStr: bp > 0 ? (bp / 100).toString() : "",
        };
        previewInputs.push({ category_id: cat.category_id, bp, period });
      });

      setAutoDrafts(nextAutoDrafts);
      setIsAutoModalOpen(true);

      const initialPrev = await invoke<AutoAllocationPreview>(
        "preview_auto_allocation",
        { income, items: previewInputs }
      );
      setAutoPreview(initialPrev);
    } catch (e) {
      showToast(String(e), "error");
    }
  };

  useEffect(() => {
    if (autoOpenAllocationModal && categories.length > 0) {
      openAutoAllocationModal();
      onAllocationModalOpened?.();
    }
  }, [autoOpenAllocationModal, categories.length]);

  useEffect(() => {
    if (!isAutoModalOpen) return;
    const timer = setTimeout(async () => {
      const items: AutoAllocationInputItem[] = categories.map((cat) => {
        const d = autoDrafts[cat.category_id];
        return {
          category_id: cat.category_id,
          bp: d ? d.bp : 0,
          period: d ? d.period : "monthly",
        };
      });
      try {
        const res = await invoke<AutoAllocationPreview>(
          "preview_auto_allocation",
          { income, items }
        );
        setAutoPreview(res);
      } catch (e) {
        console.error("preview_auto_allocation failed:", e);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [isAutoModalOpen, autoDrafts, income, categories]);

  const handleAutoStepBp = (catId: number, deltaBp: number) => {
    setAutoDrafts((prev) => {
      const cur = prev[catId] || { bp: 0, period: "monthly", inputStr: "" };
      const nextBp = Math.max(0, Math.min(10000, cur.bp + deltaBp));
      return {
        ...prev,
        [catId]: {
          ...cur,
          bp: nextBp,
          inputStr: nextBp > 0 ? (nextBp / 100).toString() : "",
        },
      };
    });
  };

  const handleAutoPercentInput = (catId: number, rawVal: string) => {
    const normalized = rawVal.replace(",", ".");
    if (normalized.trim() === "") {
      setAutoDrafts((prev) => ({
        ...prev,
        [catId]: {
          ...(prev[catId] || { period: "monthly" }),
          bp: 0,
          inputStr: "",
        },
      }));
      return;
    }
    const parsed = parseFloat(normalized);
    if (isNaN(parsed) || parsed < 0) return;
    const clampedPct = Math.min(100, Math.max(0, parsed));
    const snappedBp = Math.round(clampedPct * 2) * 50;
    setAutoDrafts((prev) => ({
      ...prev,
      [catId]: {
        ...(prev[catId] || { period: "monthly" }),
        bp: snappedBp,
        inputStr: rawVal,
      },
    }));
  };

  const handleAutoPeriodToggle = (
    catId: number,
    period: "weekly" | "monthly"
  ) => {
    setAutoDrafts((prev) => {
      const cur = prev[catId] || { bp: 0, period: "monthly", inputStr: "" };
      return { ...prev, [catId]: { ...cur, period } };
    });
  };

  const handleApplyAutoAllocation = async () => {
    if (income <= 0) {
      showToast(t("budget_auto_no_income_error"), "error");
      return;
    }
    try {
      setIsApplyingAuto(true);
      const previewInputs: AutoAllocationInputItem[] = categories.map((cat) => {
        const d = autoDrafts[cat.category_id];
        return {
          category_id: cat.category_id,
          bp: d ? d.bp : 0,
          period: d ? d.period : "monthly",
        };
      });

      const finalPreview = await invoke<AutoAllocationPreview>(
        "preview_auto_allocation",
        { income, items: previewInputs }
      );
      if (finalPreview.error) {
        showToast(finalPreview.error, "error");
        return;
      }

      const savePercentItems: AllocationPercentItem[] = previewInputs.map(
        (i) => ({ category_id: i.category_id, bp: i.bp })
      );
      await invoke("save_allocation_percents", { items: savePercentItems });

      setDrafts((prev) => {
        const next = { ...prev };
        finalPreview.items.forEach((item) => {
          next[item.category_id] = { period: item.period, amount: item.amount };
        });
        return next;
      });

      setIsAutoModalOpen(false);
      showToast(t("budget_auto_loaded_toast"), "info");
    } catch (e) {
      showToast(String(e), "error");
    } finally {
      setIsApplyingAuto(false);
    }
  };

  const isDirty = useMemo(() => {
    return categories.some((c) => {
      const d = drafts[c.category_id];
      const s = savedItems[c.category_id];
      if (!d || !s) return false;
      return d.amount !== s.amount || d.period !== s.period;
    });
  }, [categories, drafts, savedItems]);

  useEffect(() => {
    const timer = setTimeout(async () => {
      const draftList = Object.entries(drafts).map(([catId, d]) => ({
        category_id: Number(catId),
        period: d.period,
        amount: d.amount,
      }));
      if (draftList.length === 0) return;
      try {
        const res = await invoke<EnvelopePreview>("preview_envelope", {
          income,
          drafts: draftList,
        });
        setPreview(res);
      } catch (e) {
        console.error("preview_envelope failed:", e);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [drafts, income]);

  const handleAmountChange = (catId: number, val: number) => {
    setDrafts((prev) => ({
      ...prev,
      [catId]: {
        period: prev[catId]?.period || "monthly",
        amount: Math.max(0, val),
      },
    }));
  };

  const handleStep = (catId: number, delta: number) => {
    setDrafts((prev) => {
      const cur = prev[catId] || { period: "monthly", amount: 0 };
      return {
        ...prev,
        [catId]: { ...cur, amount: Math.max(0, cur.amount + delta) },
      };
    });
  };

  const handlePeriodToggle = (catId: number, period: "weekly" | "monthly") => {
    setDrafts((prev) => {
      const cur = prev[catId] || { period: "monthly", amount: 0 };
      return { ...prev, [catId]: { ...cur, period } };
    });
  };

  const handleDiscard = () => {
    setDrafts({ ...savedItems });
    showToast(t("budget_discard_changes"), "info");
  };

  const handleSaveIncome = async () => {
    const parsed = parseInt(incomeInput.replace(/\D/g, ""), 10);
    if (isNaN(parsed) || parsed < 0) {
      showToast(t("budget_income_invalid"), "error");
      return;
    }
    try {
      await invoke("set_monthly_income", { amount: parsed });
      setIncome(parsed);
      setIsEditingIncome(false);
      triggerRefresh();
      showToast(t("set_income_saved"), "success");
    } catch (e) {
      showToast(String(e), "error");
    }
  };

  const executeSave = async (
    itemsToSave: {
      category_id: number;
      period: "weekly" | "monthly";
      amount: number;
    }[]
  ) => {
    try {
      setIsSaving(true);
      for (const item of itemsToSave) {
        await invoke("set_category_budget", {
          categoryId: item.category_id,
          period: item.period,
          amount: item.amount,
        });
      }
      const newSaved = { ...savedItems };
      itemsToSave.forEach((item) => {
        newSaved[item.category_id] = {
          period: item.period,
          amount: item.amount,
        };
      });
      setSavedItems(newSaved);
      triggerRefresh();
      showToast(t("budget_save_success"), "success");
    } catch (e) {
      showToast(String(e), "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveClick = async () => {
    if (preview?.exceeds_income) {
      showToast(t("budget_error_exceeded"), "error");
      return;
    }

    const changed = categories.filter((c) => {
      const d = drafts[c.category_id];
      const s = savedItems[c.category_id];
      if (!d || !s) return false;
      return d.amount !== s.amount || d.period !== s.period;
    });
    if (changed.length === 0) return;

    const allOverview = [
      ...(budgetOverview?.fixed.categories || []),
      ...(budgetOverview?.wants.categories || []),
      ...(budgetOverview?.savings.categories || []),
    ];

    let carryTotal = 0;
    changed.forEach((c) => {
      const item = allOverview.find((o) => o.category_id === c.category_id);
      if (item && item.carry_in > 0) carryTotal += item.carry_in;
    });

    const savePayload = changed.map((c) => ({
      category_id: c.category_id,
      period: drafts[c.category_id].period,
      amount: drafts[c.category_id].amount,
    }));

    if (carryTotal > 0) {
      setConfirmCarryAmount(carryTotal);
      setPendingSaveList(savePayload);
      setIsConfirmOpen(true);
    } else {
      await executeSave(savePayload);
    }
  };

  const fixedCategories = categories.filter((c) => c.group_type === "fixed");
  const wantsCategories = categories.filter((c) => c.group_type === "wants");

  const getOverviewItem = (catId: number) => {
    if (!budgetOverview) return null;
    const all = [
      ...budgetOverview.fixed.categories,
      ...budgetOverview.wants.categories,
      ...budgetOverview.savings.categories,
    ];
    return all.find((c) => c.category_id === catId) || null;
  };

  const hasUnsetCategories = useMemo(() => {
    if (!budgetOverview) {
      return categories.some(
        (c) => (savedItems[c.category_id]?.amount ?? 0) === 0
      );
    }
    const all = [
      ...budgetOverview.fixed.categories,
      ...budgetOverview.wants.categories,
    ];
    return all.some((c) => c.status === "unset" || c.base_limit === 0);
  }, [budgetOverview, categories, savedItems]);

  const totalAllocated = preview ? preview.total_monthly_equivalent : 0;
  const savingsRemaining = preview ? preview.savings_target : income;
  const savingsRatio = preview ? preview.savings_ratio * 100 : 0;
  const isExceeded = preview?.exceeds_income ?? false;
  const meetsGuideline = preview?.meets_guideline ?? false;

  const autoTotalBp = autoPreview?.total_bp ?? 0;
  const autoUsedPct = autoTotalBp / 100;
  const autoUnallocatedPct = (autoPreview?.unallocated_bp ?? 0) / 100;
  const isAutoOver80 = autoTotalBp > 8000;
  const isAutoInvalid =
    isAutoOver80 || Boolean(autoPreview?.error) || income <= 0;

  return (
    <div className="space-y-5 pb-12">
      {/* Rollover Reset Confirmation */}
      <ConfirmationModal
        isOpen={isConfirmOpen}
        title={t("budget_confirm_carry_reset_title")}
        description={t("budget_confirm_carry_reset_desc", {
          amount: formatRupiah(confirmCarryAmount),
        })}
        confirmLabel={t("budget_confirm_continue")}
        cancelLabel={t("form_cancel")}
        confirmVariant="primary"
        onConfirm={async () => {
          setIsConfirmOpen(false);
          await executeSave(pendingSaveList);
        }}
        onCancel={() => {
          setIsConfirmOpen(false);
          setPendingSaveList([]);
        }}
      />

      {/* Page Header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-ink">
            {t("budget_title")}
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">{t("budget_desc")}</p>
        </div>

        <button
          type="button"
          onClick={openAutoAllocationModal}
          className="h-10 px-4 rounded-lg border border-hairline bg-card hover:bg-hover text-xs font-semibold text-ink flex items-center gap-1.5 btn-press"
        >
          <span className="material-symbols-rounded text-[17px] text-ink-secondary">
            auto_awesome
          </span>
          <span>{t("budget_auto_allocate_btn")}</span>
        </button>
      </header>

      {/* Sticky Top Summary Strip */}
      <section className="sticky top-3 z-30 surface-overlay overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-hairline items-center">
          {/* Monthly Income (Inline Editable) */}
          <div className="p-4">
            <p className="text-[11px] font-medium text-ink-muted">
              {t("budget_income_title")}
            </p>
            {isEditingIncome ? (
              <div className="flex items-center gap-1.5 mt-1.5">
                <input
                  type="text"
                  inputMode="numeric"
                  value={
                    incomeInput
                      ? parseInt(
                          incomeInput.replace(/\D/g, "") || "0",
                          10
                        ).toLocaleString("id-ID")
                      : ""
                  }
                  onChange={(e) =>
                    setIncomeInput(e.target.value.replace(/\D/g, ""))
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSaveIncome();
                    if (e.key === "Escape") setIsEditingIncome(false);
                  }}
                  autoFocus
                  className="w-32 h-8 px-2 rounded-md border border-accent bg-card text-sm font-semibold num-tabular text-ink focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSaveIncome}
                  className="h-8 px-2.5 rounded-md bg-action text-action-ink text-xs font-semibold btn-press"
                >
                  {t("form_save")}
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingIncome(false)}
                  className="h-8 px-2 rounded-md text-xs text-ink-muted hover:text-ink hover:bg-hover"
                >
                  {t("form_cancel")}
                </button>
              </div>
            ) : (
              <div className="flex items-baseline gap-2 mt-1">
                <span className="font-display text-lg font-bold text-ink num-tabular">
                  {formatRupiah(income)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setIncomeInput(income.toString());
                    setIsEditingIncome(true);
                  }}
                  className="text-xs font-medium text-accent hover:underline"
                >
                  {t("action_change")}
                </button>
              </div>
            )}
          </div>

          {/* Total Allocated */}
          <div className="p-4">
            <p className="text-[11px] font-medium text-ink-muted">
              {t("budget_total_allocated")}
            </p>
            <p className="font-display text-lg font-bold text-ink num-tabular mt-1">
              {formatRupiah(totalAllocated)}
            </p>
          </div>

          {/* Remaining for Savings + Health Badge */}
          <div className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-ink-muted">
                {t("budget_savings_remaining")}
              </p>
              <span
                className={`text-[11px] font-semibold num-tabular px-1.5 py-0.5 rounded ${
                  isExceeded
                    ? "bg-danger-subtle text-danger"
                    : meetsGuideline
                    ? "bg-positive-subtle text-positive"
                    : "bg-warning-subtle text-warning"
                }`}
              >
                {formatPercent(savingsRatio, 1, language)}
              </span>
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <span
                className={`font-display text-lg font-bold num-tabular ${
                  savingsRemaining < 0 ? "text-danger" : "text-positive"
                }`}
              >
                {formatRupiah(savingsRemaining)}
              </span>
              <span className="text-[11px] text-ink-muted truncate">
                {isExceeded
                  ? t("budget_badge_exceeded")
                  : meetsGuideline
                  ? t("budget_badge_healthy")
                  : t("budget_badge_warning")}
              </span>
            </div>
          </div>

          {/* Save / Discard Actions */}
          <div className="p-4 flex items-center justify-end gap-2">
            {isDirty && (
              <button
                type="button"
                onClick={handleDiscard}
                disabled={isSaving}
                className="h-9 px-3 rounded-lg border border-hairline bg-card hover:bg-hover text-xs font-medium text-ink-secondary hover:text-ink btn-press"
              >
                {t("budget_discard_changes")}
              </button>
            )}
            <button
              type="button"
              onClick={handleSaveClick}
              disabled={isExceeded || isSaving || !isDirty}
              className="h-9 px-4 rounded-lg bg-action text-action-ink hover:bg-action-hover text-xs font-semibold btn-press disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
            >
              {isSaving ? t("action_saving") : t("budget_save_changes")}
            </button>
          </div>
        </div>

        {isExceeded && (
          <div className="px-4 py-2.5 bg-danger-subtle border-t border-danger/20 text-danger text-xs font-medium flex items-center gap-2">
            <span className="material-symbols-rounded text-[16px]">error</span>
            <span>{t("budget_error_exceeded")}</span>
          </div>
        )}
      </section>

      {/* Unset Categories Prompt */}
      {hasUnsetCategories && (
        <div className="px-4 py-3 rounded-xl bg-warning-subtle border border-warning/25 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-ink font-medium">
            {t("budget_unset_banner_desc")}
          </p>
          <button
            type="button"
            onClick={openAutoAllocationModal}
            className="text-xs font-semibold text-warning hover:underline shrink-0"
          >
            {t("budget_auto_allocate_btn")} →
          </button>
        </div>
      )}

      {/* Grouped Compact Rows: Fixed Monthly & Wants */}
      {(["fixed", "wants"] as const).map((groupKey) => {
        const groupCats =
          groupKey === "fixed" ? fixedCategories : wantsCategories;
        const title =
          groupKey === "fixed"
            ? t("budget_group_fixed")
            : t("budget_group_wants");

        return (
          <section key={groupKey} className="surface-card overflow-hidden">
            <div className="px-4 py-2.5 bg-subtle border-b border-hairline flex items-center justify-between">
              <h3 className="text-xs font-semibold text-ink-secondary uppercase tracking-wider">
                {title}
              </h3>
              <span className="text-[11px] text-ink-muted num-tabular">
                {groupCats.length}
              </span>
            </div>

            <div className="divide-y divide-hairline">
              {groupCats.map((cat) => {
                const draft = drafts[cat.category_id] || {
                  period: "monthly",
                  amount: 0,
                };
                const overviewItem = getOverviewItem(cat.category_id);
                const icon = getCategoryIcon(cat.category_name, groupKey);
                const isWeekly = draft.period === "weekly";
                const spent = overviewItem ? overviewItem.spent_in_period : 0;
                const remaining = overviewItem ? overviewItem.remaining : 0;
                const carryIn = overviewItem ? overviewItem.carry_in : 0;
                const status =
                  overviewItem?.status ||
                  (draft.amount === 0 ? "unset" : "aman");

                const barColor =
                  status === "over"
                    ? "bg-danger"
                    : status === "waspada"
                    ? "bg-warning"
                    : status === "unset"
                    ? "bg-hairline"
                    : "bg-positive";

                const statusLabel =
                  status === "over"
                    ? t("budget_status_over")
                    : status === "waspada"
                    ? t("budget_status_caution")
                    : status === "unset"
                    ? t("budget_status_unset")
                    : t("budget_status_safe");

                const statusBadgeClass =
                  status === "over"
                    ? "bg-danger-subtle text-danger"
                    : status === "waspada"
                    ? "bg-warning-subtle text-warning"
                    : status === "unset"
                    ? "bg-subtle text-ink-muted border border-hairline"
                    : "bg-positive-subtle text-positive";

                const windowLabel = isWeekly
                  ? overviewItem
                    ? `${t("budget_window_this_week")} · ${formatWeekRangeLabel(
                        overviewItem.window_start,
                        overviewItem.window_end,
                        language
                      )}`
                    : t("budget_window_this_week")
                  : overviewItem
                  ? formatMonthYearLabel(overviewItem.window_start, language)
                  : t("budget_window_this_month");

                const progressWidth =
                  overviewItem && overviewItem.effective_limit > 0
                    ? Math.min(100, Math.max(0, overviewItem.percentage))
                    : 0;

                const monthlyEquiv =
                  preview?.category_equivalents?.[cat.category_id] ??
                  draft.amount;
                const isFocused = activeRowId === cat.category_id;

                return (
                  <div
                    key={cat.category_id}
                    onFocus={() => setActiveRowId(cat.category_id)}
                    onClick={() => setActiveRowId(cat.category_id)}
                    className={`px-4 py-3.5 transition-colors ${
                      isFocused ? "bg-subtle/70" : "hover:bg-hover/40"
                    }`}
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      {/* Left: Icon, Name, Thin 4px Bar, Plain Status */}
                      <div className="flex items-start gap-3 flex-1 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-subtle border border-hairline text-ink-secondary flex items-center justify-center shrink-0 mt-0.5">
                          <span className="material-symbols-rounded text-[17px]">
                            {icon}
                          </span>
                        </div>

                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-ink">
                              {cat.category_name}
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${statusBadgeClass}`}
                            >
                              {statusLabel}
                            </span>
                            <span className="text-[11px] text-ink-muted">
                              {windowLabel}
                            </span>
                          </div>

                          {/* Thin 4px Progress Bar */}
                          <div className="w-full max-w-md h-1 rounded-full bg-hairline overflow-hidden">
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{ width: `${progressWidth}%` }}
                            />
                          </div>

                          {/* Plain Status + Rollover Line */}
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-muted num-tabular">
                            <span>
                              {t("budget_spent_label")} {formatRupiah(spent)}
                            </span>
                            {status !== "unset" && (
                              <>
                                <span>·</span>
                                <span
                                  className={
                                    remaining < 0
                                      ? "text-danger font-medium"
                                      : "text-ink-secondary font-medium"
                                  }
                                >
                                  {t("budget_remaining_label")}{" "}
                                  {formatRupiah(remaining)}
                                </span>
                              </>
                            )}
                            {isWeekly && carryIn > 0 && (
                              <>
                                <span>·</span>
                                <span className="text-positive font-medium">
                                  {t("budget_rollover_label", {
                                    amount: formatRupiah(carryIn),
                                  })}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right: Period Toggle + Currency Input */}
                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <div className="flex items-center gap-2">
                          <div className="inline-flex p-0.5 bg-hover rounded-lg text-xs">
                            <button
                              type="button"
                              onClick={() =>
                                handlePeriodToggle(cat.category_id, "weekly")
                              }
                              className={`h-8 px-2.5 rounded-md font-medium transition-colors ${
                                draft.period === "weekly"
                                  ? "bg-card text-ink font-semibold shadow-xs"
                                  : "text-ink-secondary hover:text-ink"
                              }`}
                            >
                              {t("budget_period_weekly")}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handlePeriodToggle(cat.category_id, "monthly")
                              }
                              className={`h-8 px-2.5 rounded-md font-medium transition-colors ${
                                draft.period === "monthly"
                                  ? "bg-card text-ink font-semibold shadow-xs"
                                  : "text-ink-secondary hover:text-ink"
                              }`}
                            >
                              {t("budget_period_monthly")}
                            </button>
                          </div>

                          <div className="relative w-36">
                            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-medium text-ink-muted">
                              Rp
                            </span>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={
                                draft.amount > 0
                                  ? draft.amount.toLocaleString("id-ID")
                                  : ""
                              }
                              onChange={(e) => {
                                const raw = e.target.value.replace(/\D/g, "");
                                handleAmountChange(
                                  cat.category_id,
                                  raw ? parseInt(raw, 10) : 0
                                );
                              }}
                              placeholder="0"
                              className="w-full h-9 pl-8 pr-2.5 text-sm font-semibold text-right rounded-lg border border-hairline bg-card text-ink num-tabular focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition-colors"
                            />
                          </div>
                        </div>

                        {/* Focus-Revealed Quick Steppers + Weekly Monthly Equivalent */}
                        <div className="flex items-center gap-2">
                          {isWeekly && (
                            <span className="text-[11px] text-ink-muted num-tabular">
                              {t("budget_hint_monthly_equiv", {
                                amount: formatRupiah(monthlyEquiv),
                              })}
                            </span>
                          )}
                          {isFocused && (
                            <div className="flex items-center gap-1">
                              {[-10000, -5000, 5000, 10000].map((delta) => (
                                <button
                                  key={delta}
                                  type="button"
                                  onClick={() =>
                                    handleStep(cat.category_id, delta)
                                  }
                                  className="h-7 px-2 rounded-md border border-hairline bg-card hover:bg-hover text-[11px] font-medium num-tabular text-ink-secondary hover:text-ink btn-press"
                                >
                                  {delta > 0
                                    ? `+${delta / 1000}k`
                                    : `${delta / 1000}k`}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      {/* AUTO-ALLOCATE MODAL */}
      {autoModalPresence.shouldRender && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="auto-alloc-title"
          className={`t-modal-backdrop ${autoModalPresence.stateClass} fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto`}
          style={{ backgroundColor: "var(--backdrop-scrim)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsAutoModalOpen(false);
          }}
        >
          <div
            className={`t-modal ${autoModalPresence.stateClass} surface-overlay w-full max-w-3xl overflow-hidden flex flex-col max-h-[88vh]`}
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-hairline flex items-center justify-between gap-4">
              <div>
                <h3
                  id="auto-alloc-title"
                  className="font-display text-lg font-semibold text-ink"
                >
                  {t("budget_auto_modal_title")}
                </h3>
                <p className="text-xs text-ink-muted mt-0.5">
                  {t("budget_auto_modal_desc")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAutoModalOpen(false)}
                aria-label={t("form_cancel")}
                className="hit-target-40 w-8 h-8 rounded-lg flex items-center justify-center text-ink-muted hover:text-ink hover:bg-hover btn-press"
              >
                <span className="material-symbols-rounded text-[20px]">
                  close
                </span>
              </button>
            </div>

            {/* 3-Metric Summary Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-hairline bg-subtle border-b border-hairline">
              <div className="px-4 py-3">
                <p className="text-[11px] font-medium text-ink-muted">
                  {t("budget_income_title")}
                </p>
                <p className="text-sm font-bold text-ink num-tabular mt-0.5">
                  {formatRupiah(income)}
                </p>
              </div>
              <div className="px-4 py-3">
                <p className="text-[11px] font-medium text-ink-muted">
                  {t("dash_savings")} (20%)
                </p>
                <p className="text-sm font-semibold text-positive num-tabular mt-0.5">
                  {formatRupiah(autoPreview?.locked_savings_amount ?? 0)}
                </p>
              </div>
              <div className="px-4 py-3">
                <p className="text-[11px] font-medium text-ink-muted">
                  {t("budget_auto_pool_80", {
                    amount: formatRupiah(autoPreview?.pool_amount ?? 0),
                  })}
                </p>
                <p className="text-sm font-semibold text-ink num-tabular mt-0.5">
                  {formatRupiah(autoPreview?.pool_amount ?? 0)}
                </p>
              </div>
            </div>

            {/* Body */}
            <div className="p-5 overflow-y-auto space-y-5 flex-1">
              {income <= 0 && (
                <div className="p-3 rounded-lg bg-danger-subtle border border-danger/20 text-danger text-xs font-medium flex items-center gap-2">
                  <span className="material-symbols-rounded text-[16px]">
                    error
                  </span>
                  <span>{t("budget_auto_no_income_error")}</span>
                </div>
              )}

              {(["fixed", "wants"] as const).map((groupKey) => {
                const groupCats =
                  groupKey === "fixed" ? fixedCategories : wantsCategories;
                const title =
                  groupKey === "fixed"
                    ? t("budget_group_fixed")
                    : t("budget_group_wants");

                return (
                  <div key={groupKey} className="space-y-2">
                    <h4 className="text-xs font-semibold text-ink-secondary uppercase tracking-wider">
                      {title}
                    </h4>
                    <div className="surface-card divide-y divide-hairline overflow-hidden">
                      {groupCats.map((cat) => {
                        const ad = autoDrafts[cat.category_id] || {
                          bp: 0,
                          period: "monthly",
                          inputStr: "",
                        };
                        const previewItem = autoPreview?.items.find(
                          (i) => i.category_id === cat.category_id
                        );

                        return (
                          <div
                            key={cat.category_id}
                            className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="min-w-[140px] flex-1">
                              <p className="text-xs font-semibold text-ink">
                                {cat.category_name}
                              </p>
                              <p className="text-[11px] text-ink-muted num-tabular mt-0.5">
                                {previewItem && ad.bp > 0
                                  ? ad.period === "weekly"
                                    ? t("budget_auto_weekly_preview", {
                                        amount: formatRupiah(previewItem.amount),
                                        equiv: formatRupiah(
                                          previewItem.monthly_equivalent
                                        ),
                                      })
                                    : t("budget_auto_monthly_preview", {
                                        amount: formatRupiah(previewItem.amount),
                                      })
                                  : t("budget_auto_zero_skipped")}
                              </p>
                            </div>

                            <div className="flex items-center gap-2">
                              <div className="inline-flex p-0.5 bg-hover rounded-md text-[11px]">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleAutoPeriodToggle(
                                      cat.category_id,
                                      "weekly"
                                    )
                                  }
                                  className={`px-2 py-1 rounded font-medium ${
                                    ad.period === "weekly"
                                      ? "bg-card text-ink font-semibold shadow-xs"
                                      : "text-ink-secondary"
                                  }`}
                                >
                                  {t("budget_period_weekly")}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleAutoPeriodToggle(
                                      cat.category_id,
                                      "monthly"
                                    )
                                  }
                                  className={`px-2 py-1 rounded font-medium ${
                                    ad.period === "monthly"
                                      ? "bg-card text-ink font-semibold shadow-xs"
                                      : "text-ink-secondary"
                                  }`}
                                >
                                  {t("budget_period_monthly")}
                                </button>
                              </div>

                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleAutoStepBp(cat.category_id, -50)
                                  }
                                  className="h-8 px-2 rounded-md border border-hairline bg-card hover:bg-hover text-[11px] font-medium num-tabular btn-press"
                                >
                                  -0,5%
                                </button>
                                <div className="relative w-16">
                                  <input
                                    type="number"
                                    min="0"
                                    max="80"
                                    step="0.5"
                                    value={ad.inputStr}
                                    onChange={(e) =>
                                      handleAutoPercentInput(
                                        cat.category_id,
                                        e.target.value
                                      )
                                    }
                                    placeholder="0"
                                    className="w-full h-8 pl-2 pr-5 text-xs font-semibold text-right rounded-md border border-hairline bg-subtle focus:bg-card focus:border-accent num-tabular text-ink focus:outline-none"
                                  />
                                  <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[11px] text-ink-muted">
                                    %
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleAutoStepBp(cat.category_id, 50)
                                  }
                                  className="h-8 px-2 rounded-md border border-hairline bg-card hover:bg-hover text-[11px] font-medium num-tabular btn-press"
                                >
                                  +0,5%
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 border-t border-hairline bg-card flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <span
                  className={`px-2.5 py-1 rounded-md font-semibold num-tabular ${
                    isAutoOver80
                      ? "bg-danger-subtle text-danger"
                      : "bg-positive-subtle text-positive"
                  }`}
                >
                  {t("budget_auto_used_counter", { used: autoUsedPct })}
                </span>
                {isAutoOver80 ? (
                  <span className="text-danger font-medium">
                    {autoPreview?.error || t("budget_auto_exceeded_error")}
                  </span>
                ) : (
                  autoUnallocatedPct > 0 && (
                    <span className="text-ink-muted">
                      {t("budget_auto_unallocated_note", {
                        rem: autoUnallocatedPct,
                      })}
                    </span>
                  )
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsAutoModalOpen(false)}
                  className="h-9 px-4 rounded-lg border border-hairline bg-card hover:bg-hover text-xs font-medium text-ink-secondary hover:text-ink btn-press"
                >
                  {t("form_cancel")}
                </button>
                <button
                  type="button"
                  onClick={handleApplyAutoAllocation}
                  disabled={isAutoInvalid || isApplyingAuto}
                  className="h-9 px-4 rounded-lg bg-action text-action-ink hover:bg-action-hover text-xs font-semibold btn-press disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {t("budget_auto_apply_btn")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
