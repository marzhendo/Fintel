export type FormatterLanguage = "id" | "en";

export interface FormatRupiahOptions {
  signed?: boolean;
  compact?: boolean;
  prefix?: boolean;
  language?: FormatterLanguage;
}

export interface FormatDateOptions {
  includeYear?: boolean;
  weekday?: boolean;
}

const idIntegerFormatter = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 0,
});

function formatCompactNumber(value: number, decSep: "," | "."): string {
  const rounded = Math.round(value * 10) / 10;
  if (Number.isInteger(rounded)) {
    return String(rounded);
  }
  return rounded.toFixed(1).replace(/\.0$/, "").replace(".", decSep);
}

/**
 * Formats Indonesian Rupiah consistently (`Rp 1.250.000`, `Rp 0`, `-Rp 25.000`, `+Rp 500.000`).
 * Always uses dot thousands separators in standard mode per brand guidelines.
 */
export function formatRupiah(amount: number, opts?: FormatRupiahOptions): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const rounded = Math.round(safeAmount);
  const normalized = rounded === 0 ? 0 : rounded;

  const sign =
    normalized < 0 ? "-" : normalized > 0 && opts?.signed ? "+" : "";
  const prefix = opts?.prefix === false ? "" : "Rp ";
  const abs = Math.abs(normalized);

  if (opts?.compact) {
    const lang: FormatterLanguage = opts.language ?? "id";
    const decSep: "," | "." = lang === "en" ? "." : ",";

    if (abs >= 999_500_000) {
      const suffix = lang === "en" ? "B" : "M";
      const val = formatCompactNumber(abs / 1_000_000_000, decSep);
      return `${sign}${prefix}${val}${suffix}`;
    }
    if (abs >= 999_500) {
      const suffix = lang === "en" ? "M" : "jt";
      const val = formatCompactNumber(abs / 1_000_000, decSep);
      return `${sign}${prefix}${val}${suffix}`;
    }
    if (abs >= 1_000) {
      const suffix = lang === "en" ? "k" : "rb";
      const val = formatCompactNumber(abs / 1_000, decSep);
      return `${sign}${prefix}${val}${suffix}`;
    }
    return `${sign}${prefix}${abs}`;
  }

  return `${sign}${prefix}${idIntegerFormatter.format(abs)}`;
}

/** Alias for formatRupiah to match PROJECT.md interface contract. */
export const formatCurrency = formatRupiah;

/**
 * Formats a percentage value with localized decimal separator and -0 / NaN guards.
 */
export function formatPercent(
  value: number,
  decimals = 0,
  language: FormatterLanguage = "id"
): string {
  const d = Number.isFinite(decimals)
    ? Math.min(4, Math.max(0, Math.trunc(decimals)))
    : 0;
  const safeValue = Number.isFinite(value) ? value : 0;
  const factor = 10 ** d;
  const rounded = Math.round(safeValue * factor) / factor;
  const normalized = rounded === 0 ? 0 : rounded;

  const locale = language === "en" ? "en-US" : "id-ID";
  return (
    new Intl.NumberFormat(locale, {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    }).format(normalized) + "%"
  );
}

interface ParsedDateResult {
  date: Date;
  isDateOnly: boolean;
}

function isValidCalendarDate(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  dt.setFullYear(y);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function parseDateSafe(raw: string): ParsedDateResult | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^[+-]?\d+(?:\.\d+)?$/.test(trimmed)) return null;

  // Date-only "YYYY-MM-DD" parsed in local timezone to prevent UTC day shift
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const y = Number(dateOnlyMatch[1]);
    const m = Number(dateOnlyMatch[2]);
    const d = Number(dateOnlyMatch[3]);
    if (isValidCalendarDate(y, m, d)) {
      const dt = new Date(y, m - 1, d);
      dt.setFullYear(y);
      return { date: dt, isDateOnly: true };
    }
    return null;
  }

  // SQLite timestamp "YYYY-MM-DD HH:MM" or "YYYY-MM-DD HH:MM:SS"
  const sqliteMatch = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (sqliteMatch) {
    const y = Number(sqliteMatch[1]);
    const m = Number(sqliteMatch[2]);
    const d = Number(sqliteMatch[3]);
    const hh = Number(sqliteMatch[4]);
    const mm = Number(sqliteMatch[5]);
    const ss = sqliteMatch[6] ? Number(sqliteMatch[6]) : 0;
    if (hh > 23 || mm > 59 || ss > 59) return null;
    if (isValidCalendarDate(y, m, d)) {
      const dt = new Date(y, m - 1, d, hh, mm, ss);
      dt.setFullYear(y);
      return { date: dt, isDateOnly: false };
    }
    return null;
  }

  // Reject impossible calendar dates on ISO YYYY-MM-DDT... timestamps (avoid Date rollover)
  const isoPrefixMatch = /^(\d{4})-(\d{2})-(\d{2})[Tt ]/.exec(trimmed);
  if (isoPrefixMatch) {
    const y = Number(isoPrefixMatch[1]);
    const m = Number(isoPrefixMatch[2]);
    const d = Number(isoPrefixMatch[3]);
    if (!isValidCalendarDate(y, m, d)) return null;
  }

  // ISO 8601 timestamp with time component
  const isoDt = new Date(trimmed);
  if (!Number.isNaN(isoDt.getTime())) {
    return { date: isoDt, isDateOnly: false };
  }

  return null;
}

/**
 * Formats an ISO date (`YYYY-MM-DD` or timestamp) into localized short date copy.
 */
export function formatDateLabel(
  isoDate: string,
  language: FormatterLanguage,
  opts?: FormatDateOptions
): string {
  if (typeof isoDate !== "string") return "";
  const trimmed = isoDate.trim();
  if (!trimmed) return "";

  const parsed = parseDateSafe(trimmed);
  if (!parsed) return trimmed;

  const includeYear = opts?.includeYear ?? true;
  const weekday = opts?.weekday ?? false;
  const locale = language === "en" ? "en-US" : "id-ID";

  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    ...(includeYear ? { year: "numeric" } : {}),
    ...(weekday ? { weekday: "short" } : {}),
  }).format(parsed.date);
}

/**
 * Formats a transaction group header relative to today: "Hari ini"/"Today",
 * "Kemarin"/"Yesterday", or localized weekday + date (including year if not current year).
 */
export function formatRelativeDateGroup(
  isoDate: string,
  language: FormatterLanguage,
  todayOverride?: Date
): string {
  if (typeof isoDate !== "string") return "";
  const trimmed = isoDate.trim();
  if (!trimmed) return "";

  const parsed = parseDateSafe(trimmed);
  if (!parsed) return trimmed;

  const today = todayOverride ?? new Date();
  const dt = parsed.date;

  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  if (isSameDay(dt, today)) {
    return language === "en" ? "Today" : "Hari ini";
  }

  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (isSameDay(dt, yesterday)) {
    return language === "en" ? "Yesterday" : "Kemarin";
  }

  return formatDateLabel(trimmed, language, {
    weekday: true,
    includeYear: dt.getFullYear() !== today.getFullYear(),
  });
}

/**
 * Formats `"YYYY-MM"` or `"YYYY-MM-DD"` into a localized month + year label.
 */
export function formatMonthYearLabel(
  isoMonthOrDate: string,
  language: FormatterLanguage,
  opts?: { longMonth?: boolean }
): string {
  if (typeof isoMonthOrDate !== "string") return "";
  const trimmed = isoMonthOrDate.trim();
  if (!trimmed) return "";

  const normalized = /^\d{4}-\d{2}$/.test(trimmed) ? `${trimmed}-01` : trimmed;
  const parsed = parseDateSafe(normalized);
  if (!parsed) return trimmed;

  const locale = language === "en" ? "en-US" : "id-ID";
  return new Intl.DateTimeFormat(locale, {
    month: opts?.longMonth ? "long" : "short",
    year: "numeric",
  }).format(parsed.date);
}

/**
 * Formats a weekly date window (`startIso` to `endIso`) concisely in `id` or `en`.
 */
export function formatWeekRangeLabel(
  startIso: string,
  endIso: string,
  language: FormatterLanguage
): string {
  const startParsed = parseDateSafe(startIso);
  const endParsed = parseDateSafe(endIso);
  if (!startParsed || !endParsed) {
    return `${startIso} – ${endIso}`;
  }

  const start = startParsed.date;
  const end = endParsed.date;
  const locale = language === "en" ? "en-US" : "id-ID";

  if (start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()) {
    const monthShort = new Intl.DateTimeFormat(locale, { month: "short" }).format(start);
    if (language === "en") {
      return `${monthShort} ${start.getDate()}–${end.getDate()}`;
    }
    return `${start.getDate()}–${end.getDate()} ${monthShort}`;
  }

  if (start.getFullYear() === end.getFullYear()) {
    const sLabel = formatDateLabel(startIso, language, { includeYear: false });
    const eLabel = formatDateLabel(endIso, language, { includeYear: false });
    return `${sLabel} – ${eLabel}`;
  }

  const sLabel = formatDateLabel(startIso, language, { includeYear: true });
  const eLabel = formatDateLabel(endIso, language, { includeYear: true });
  return `${sLabel} – ${eLabel}`;
}

/**
 * Formats `"HH:MM"`, `"HH:MM:SS"`, SQLite timestamps, or ISO timestamps into `"HH:MM"`.
 */
export function formatTimeLabel(
  isoOrHhmm: string,
  _language?: FormatterLanguage
): string {
  if (typeof isoOrHhmm !== "string") return "";
  const trimmed = isoOrHhmm.trim();
  if (!trimmed) return "";

  const hhmmMatch = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (hhmmMatch) {
    const hh = Number(hhmmMatch[1]);
    const mm = Number(hhmmMatch[2]);
    const ss = hhmmMatch[3] ? Number(hhmmMatch[3]) : 0;
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59 && ss >= 0 && ss <= 59) {
      return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
    }
    return trimmed;
  }

  const parsed = parseDateSafe(trimmed);
  if (parsed && !parsed.isDateOnly) {
    const hh = String(parsed.date.getHours()).padStart(2, "0");
    const mm = String(parsed.date.getMinutes()).padStart(2, "0");
    return `${hh}:${mm}`;
  }

  return trimmed;
}

/**
 * Returns local calendar date as `"YYYY-MM-DD"` (avoids UTC midnight day shifts).
 */
export function getLocalTodayIso(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Returns local calendar date offset by `offsetDays` from `baseDate` as `"YYYY-MM-DD"`.
 */
export function getLocalOffsetIso(
  offsetDays: number,
  baseDate: Date = new Date()
): string {
  const target = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate() + offsetDays
  );
  return getLocalTodayIso(target);
}
