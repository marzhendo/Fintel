import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useTranslation } from "../useTranslation";
import { useStore } from "../store";
import { formatMonthYearLabel, formatRupiah } from "../utils/formatters";

interface DailyExpenseTotal {
  date: string;
  total: number;
}

interface SpendingCalendarProps {
  selectedDate?: string | null;
  onDateClick: (date: string) => void;
}

export function SpendingCalendar({
  selectedDate,
  onDateClick,
}: SpendingCalendarProps) {
  const { t, language } = useTranslation();
  const { refreshFlag, transactions } = useStore();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [data, setData] = useState<DailyExpenseTotal[]>([]);

  useEffect(() => {
    const year = currentDate.getFullYear();
    const month = String(currentDate.getMonth() + 1).padStart(2, "0");
    invoke<DailyExpenseTotal[]>("get_daily_expense_totals", {
      month: `${year}-${month}`,
    })
      .then((res) => setData(Array.isArray(res) ? res : []))
      .catch(console.error);
  }, [currentDate, refreshFlag, transactions]);

  const positiveTotals = data.map((d) => d.total).filter((v) => v > 0);
  const maxExpense =
    positiveTotals.length > 0 ? Math.max(...positiveTotals) : 0;
  const minPositive =
    positiveTotals.length > 0 ? Math.min(...positiveTotals) : 0;

  const getIntensityClass = (amount: number): { cell: string; amountText: string } => {
    if (amount <= 0 || maxExpense <= 0) {
      return {
        cell: "bg-card text-ink border-hairline hover:bg-hover",
        amountText: "text-ink-muted",
      };
    }

    const norm =
      maxExpense > minPositive
        ? Math.sqrt((amount - minPositive) / (maxExpense - minPositive))
        : 0.5;

    if (norm <= 0.2) {
      return {
        cell: "bg-[#EFF6FF] text-ink border-[#DBEAFE] hover:bg-[#DBEAFE]",
        amountText: "text-[#1D4ED8]",
      };
    }
    if (norm <= 0.45) {
      return {
        cell: "bg-[#DBEAFE] text-ink border-[#BFDBFE] hover:bg-[#BFDBFE]",
        amountText: "text-[#1E40AF]",
      };
    }
    if (norm <= 0.7) {
      return {
        cell: "bg-[#93C5FD] text-[#0F172A] border-[#60A5FA]",
        amountText: "text-[#0F172A]",
      };
    }
    if (norm <= 0.9) {
      return {
        cell: "bg-[#2563EB] text-white border-[#1D4ED8]",
        amountText: "text-white/90",
      };
    }
    return {
      cell: "bg-[#111827] text-white border-[#111827]",
      amountText: "text-white/85",
    };
  };

  const year = currentDate.getFullYear();
  const monthIndex = currentDate.getMonth();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const firstDay = new Date(year, monthIndex, 1).getDay();

  const daysList: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) daysList.push(null);
  for (let i = 1; i <= daysInMonth; i++) daysList.push(i);

  const monthIso = `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
  const monthLabel = formatMonthYearLabel(monthIso, language, {
    longMonth: true,
  });

  const weekDays = [
    t("cal_sun"),
    t("cal_mon"),
    t("cal_tue"),
    t("cal_wed"),
    t("cal_thu"),
    t("cal_fri"),
    t("cal_sat"),
  ];

  return (
    <div className="surface-card p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-ink">
            {t("dash_spending_calendar")}
          </h3>
          <p className="text-xs text-ink-muted mt-0.5">{t("cal_subtitle")}</p>
        </div>

        <div className="flex items-center gap-1 bg-subtle p-0.5 rounded-lg border border-hairline">
          <button
            type="button"
            onClick={() => setCurrentDate(new Date(year, monthIndex - 1, 1))}
            aria-label={t("cal_prev_month")}
            className="w-8 h-8 rounded-md flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-hover btn-press"
          >
            <span className="material-symbols-rounded text-[18px]">
              chevron_left
            </span>
          </button>
          <span className="text-xs font-semibold text-ink w-32 text-center num-tabular">
            {monthLabel}
          </span>
          <button
            type="button"
            onClick={() => setCurrentDate(new Date(year, monthIndex + 1, 1))}
            aria-label={t("cal_next_month")}
            className="w-8 h-8 rounded-md flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-hover btn-press"
          >
            <span className="material-symbols-rounded text-[18px]">
              chevron_right
            </span>
          </button>
        </div>
      </div>

      {/* Compact 7-column grid */}
      <div className="grid grid-cols-7 gap-1.5">
        {weekDays.map((wd) => (
          <div
            key={wd}
            className="text-center text-[11px] font-medium text-ink-muted py-1"
          >
            {wd}
          </div>
        ))}

        {daysList.map((day, idx) => {
          if (!day) return <div key={`empty-${idx}`} className="h-11" />;
          const dateStr = `${year}-${String(monthIndex + 1).padStart(
            2,
            "0"
          )}-${String(day).padStart(2, "0")}`;
          const dailyTotal = data.find((d) => d.date === dateStr)?.total || 0;
          const isSelected = selectedDate === dateStr;
          const style = getIntensityClass(dailyTotal);

          return (
            <button
              key={dateStr}
              type="button"
              onClick={() => onDateClick(dateStr)}
              title={`${dateStr}: ${formatRupiah(dailyTotal)}`}
              className={`h-11 rounded-lg border flex flex-col items-center justify-center px-1 btn-press ${
                style.cell
              } ${isSelected ? "ring-2 ring-accent ring-offset-1" : ""}`}
            >
              <span className="text-xs font-semibold num-tabular leading-tight">
                {day}
              </span>
              {dailyTotal > 0 && (
                <span
                  className={`text-[10px] font-medium num-tabular leading-none mt-0.5 truncate max-w-full ${style.amountText}`}
                >
                  {formatRupiah(dailyTotal, {
                    compact: true,
                    prefix: false,
                    language,
                  })}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="pt-3 border-t border-hairline flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
        <span>{t("cal_hint")}</span>
        <div className="flex items-center gap-1">
          <span className="mr-1">{t("cal_low")}</span>
          <span className="w-3.5 h-3.5 rounded bg-card border border-hairline" />
          <span className="w-3.5 h-3.5 rounded bg-[#EFF6FF] border border-[#DBEAFE]" />
          <span className="w-3.5 h-3.5 rounded bg-[#DBEAFE] border border-[#BFDBFE]" />
          <span className="w-3.5 h-3.5 rounded bg-[#93C5FD] border border-[#60A5FA]" />
          <span className="w-3.5 h-3.5 rounded bg-[#2563EB] border border-[#1D4ED8]" />
          <span className="w-3.5 h-3.5 rounded bg-[#111827] border border-[#111827]" />
          <span className="ml-1">{t("cal_high")}</span>
        </div>
      </div>
    </div>
  );
}
