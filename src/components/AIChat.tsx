import React, { useState, useEffect, useRef } from "react";
import { useTranslation } from "../useTranslation";
import { invoke } from "@tauri-apps/api/core";
import { useStore } from "../store";
import { formatRupiah, getLocalTodayIso } from "../utils/formatters";
import { useSuccessCheck } from "../utils/motion";
import { type ToastVariant } from "./Toast";

interface ParsedDraft {
  amount: number;
  type: "income" | "expense";
  date: string;
  note?: string;
  category_guess?: string;
  category_id?: number;
  category_name?: string;
  account_guess?: string;
  account_id: number | null;
  account_name: string | null;
  is_savings_deposit: boolean;
  saving_goal_id?: number | null;
  saving_goal_name?: string | null;
}

interface ChatMessage {
  id: number;
  sender: "user" | "ai";
  text: string;
  parsed?: ParsedDraft;
  status?: "saved" | "cancelled";
}

function SavedBadge() {
  const checkRef = useSuccessCheck(true);
  return (
    <span
      ref={checkRef}
      className="t-success-check inline-flex items-center justify-center w-5 h-5 rounded-full bg-positive-subtle text-positive shrink-0"
      aria-hidden="true"
    >
      <svg
        width="12"
        height="12"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3.5 8.5L6.5 11.5L12.5 4.5" />
      </svg>
    </span>
  );
}

let _msgId = 0;

export function AIChat({
  showToast,
}: {
  showToast: (m: string, v?: ToastVariant, duration?: number) => void;
}) {
  const { t } = useTranslation();
  const [ollamaReady, setOllamaReady] = useState<boolean | null>(null);
  const [activeModel, setActiveModel] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const { categories, triggerRefresh, accounts, savingGoals } = useStore();

  const checkOllamaStatus = async () => {
    setOllamaReady(null);
    try {
      const ok = await invoke<boolean>("check_ollama");
      setOllamaReady(ok);
      if (ok) {
        const models = await invoke<string[]>("get_ollama_models").catch(
          () => [] as string[]
        );
        setActiveModel(models[0] ?? null);
      } else {
        setActiveModel(null);
      }
    } catch {
      setOllamaReady(false);
      setActiveModel(null);
    }
  };

  useEffect(() => {
    checkOllamaStatus();
  }, []);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, loading]);

  const submitPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    setMessages((prev) => [
      ...prev,
      { id: ++_msgId, sender: "user", text: trimmed },
    ]);
    setInput("");
    setLoading(true);

    try {
      const today = getLocalTodayIso();
      const parsed = await invoke<ParsedDraft>("parse_transaction_intent", {
        text: trimmed,
        todayDate: today,
      });

      const isSavings = Boolean(
        parsed.is_savings_deposit ||
          parsed.category_guess?.toLowerCase().includes("tabung") ||
          trimmed.toLowerCase().includes("nabung") ||
          trimmed.toLowerCase().includes("tabungan")
      );

      if (isSavings) {
        const dailyAccounts = accounts.filter(
          (a) => !a.is_savings && !a.is_archived
        );
        let matchedAccount = null;
        if (parsed.account_guess) {
          const guessAcc = parsed.account_guess.toLowerCase();
          matchedAccount = dailyAccounts.find(
            (a) =>
              a.name.toLowerCase().includes(guessAcc) ||
              guessAcc.includes(a.name.toLowerCase())
          );
        }
        if (!matchedAccount && dailyAccounts.length === 1) {
          matchedAccount = dailyAccounts[0];
        }

        let matchedGoal = null;
        if (parsed.saving_goal_name || (parsed as unknown as { goal_guess?: string }).goal_guess) {
          const guessGoal = (
            (parsed as unknown as { goal_guess?: string }).goal_guess ||
            parsed.saving_goal_name ||
            ""
          ).toLowerCase();
          matchedGoal = savingGoals.find(
            (g) =>
              g.name.toLowerCase().includes(guessGoal) ||
              guessGoal.includes(g.name.toLowerCase())
          );
        }
        if (!matchedGoal && savingGoals.length === 1) {
          matchedGoal = savingGoals[0];
        }

        const parsedWithSavings: ParsedDraft = {
          ...parsed,
          is_savings_deposit: true,
          account_id: matchedAccount ? matchedAccount.id : null,
          account_name: matchedAccount ? matchedAccount.name : null,
          saving_goal_id: matchedGoal ? matchedGoal.id : null,
          saving_goal_name: matchedGoal ? matchedGoal.name : null,
          note:
            parsed.note ||
            (matchedGoal
              ? t("transfer_history_deposit", { goal: matchedGoal.name })
              : t("tx_transfer_deposit_badge")),
        };

        setMessages((prev) => [
          ...prev,
          {
            id: ++_msgId,
            sender: "ai",
            text: t("ai_confirm_savings_intro"),
            parsed: parsedWithSavings,
          },
        ]);
      } else {
        const guessed = (parsed.category_guess || "").toLowerCase();
        const matchedCat = categories.find(
          (c) =>
            c.name.toLowerCase().includes(guessed) ||
            guessed.includes(c.name.toLowerCase())
        );

        let matchedAccount = null;
        if (parsed.account_guess) {
          const guessAcc = parsed.account_guess.toLowerCase();
          matchedAccount = accounts.find(
            (a) =>
              !a.is_archived &&
              (a.name.toLowerCase().includes(guessAcc) ||
                guessAcc.includes(a.name.toLowerCase()))
          );
        }
        if (!matchedAccount) {
          matchedAccount =
            accounts.find((a) => a.is_default && !a.is_archived) ||
            accounts.find((a) => !a.is_archived) ||
            null;
        }

        const parsedWithId: ParsedDraft = {
          ...parsed,
          is_savings_deposit: false,
          category_id: matchedCat ? matchedCat.id : categories[0]?.id || 1,
          category_name: matchedCat ? matchedCat.name : categories[0]?.name,
          account_id: matchedAccount ? matchedAccount.id : null,
          account_name: matchedAccount ? matchedAccount.name : null,
        };

        setMessages((prev) => [
          ...prev,
          {
            id: ++_msgId,
            sender: "ai",
            text: t("ai_confirm_tx_intro"),
            parsed: parsedWithId,
          },
        ]);
      }
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        { id: ++_msgId, sender: "ai", text: String(e) },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    submitPrompt(input);
  };

  const updateDraft = (msgIndex: number, patch: Partial<ParsedDraft>) => {
    setMessages((prev) =>
      prev.map((msg, idx) =>
        idx === msgIndex && msg.parsed
          ? { ...msg, parsed: { ...msg.parsed, ...patch } }
          : msg
      )
    );
  };

  const confirmTransaction = async (parsed: ParsedDraft, msgIndex: number) => {
    try {
      await invoke("create_transaction", {
        amount: parsed.amount,
        transactionType: parsed.type,
        categoryId: parsed.category_id,
        note: parsed.note || parsed.category_guess,
        transactionDate: parsed.date,
        source: "ai_chat",
        accountId: parsed.account_id || null,
      });
      triggerRefresh();
      showToast(t("toast_tx_saved"), "success");
      setMessages((prev) =>
        prev.map((msg, idx) =>
          idx === msgIndex
            ? {
                ...msg,
                text: `${t("ai_saved")} · ${formatRupiah(parsed.amount)}`,
                parsed: undefined,
                status: "saved",
              }
            : msg
        )
      );
    } catch (e) {
      showToast(t("toast_tx_save_failed", { error: String(e) }), "error");
    }
  };

  const confirmSavingsDeposit = async (
    parsed: ParsedDraft,
    msgIndex: number
  ) => {
    if (!parsed.account_id) {
      showToast(t("ai_select_daily_account_hint"), "warning");
      return;
    }
    if (!parsed.saving_goal_id) {
      showToast(t("ai_select_goal_hint"), "warning");
      return;
    }

    const targetGoal = savingGoals.find((g) => g.id === parsed.saving_goal_id);
    if (!targetGoal || !targetGoal.account_id) {
      showToast(t("tx_goal_unlinked_error"), "error");
      return;
    }

    try {
      await invoke("create_transfer", {
        fromAccountId: parsed.account_id,
        toAccountId: targetGoal.account_id,
        amount: parsed.amount,
        transferDate: parsed.date,
        note:
          parsed.note ||
          t("transfer_history_deposit", { goal: targetGoal.name }),
        savingGoalId: parsed.saving_goal_id,
      });
      triggerRefresh();
      showToast(t("transfer_success"), "success");
      setMessages((prev) =>
        prev.map((msg, idx) =>
          idx === msgIndex
            ? {
                ...msg,
                text: t("ai_saved_deposit_msg", {
                  amount: formatRupiah(parsed.amount),
                  goal: targetGoal.name,
                }),
                parsed: undefined,
                status: "saved",
              }
            : msg
        )
      );
    } catch (e) {
      showToast(String(e), "error");
    }
  };

  const dailyAccounts = accounts.filter((a) => !a.is_savings && !a.is_archived);
  const promptChips = [
    t("ai_chip_1"),
    t("ai_chip_2"),
    t("ai_chip_3"),
    t("ai_chip_4"),
  ];

  const statusText =
    ollamaReady === null
      ? t("ai_status_checking")
      : ollamaReady
      ? activeModel
        ? t("ai_status_online", { model: activeModel })
        : t("ai_status_online_no_model")
      : t("ai_status_offline");

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] space-y-4">
      {/* Header with Honest Ollama Status */}
      <header className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <h2 className="font-display text-2xl font-semibold text-ink">
          {t("nav_ai_chat")}
        </h2>

        <button
          type="button"
          onClick={checkOllamaStatus}
          className="h-8 px-3 rounded-lg border border-hairline bg-card hover:bg-hover text-xs font-medium text-ink-secondary flex items-center gap-2 btn-press"
        >
          <span
            className={`w-2 h-2 rounded-full ${
              ollamaReady === null
                ? "bg-ink-muted"
                : ollamaReady
                ? "bg-positive"
                : "bg-danger"
            }`}
          />
          <span className="num-tabular">{statusText}</span>
        </button>
      </header>

      {/* Offline 1-line hint */}
      {ollamaReady === false && (
        <div className="px-4 py-2.5 rounded-xl bg-subtle border border-hairline text-xs text-ink-secondary flex items-center gap-2 shrink-0">
          <span className="material-symbols-rounded text-[16px] text-ink-muted">
            info
          </span>
          <span>{t("ai_status_offline_hint")}</span>
        </div>
      )}

      {/* Main Chat Surface */}
      <div className="surface-card flex-1 flex flex-col overflow-hidden min-h-0">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 py-10 space-y-4">
              <div className="w-11 h-11 rounded-xl bg-subtle border border-hairline flex items-center justify-center text-ink-secondary">
                <span className="material-symbols-rounded text-[22px]">
                  smart_toy
                </span>
              </div>
              <div className="space-y-1 max-w-sm">
                <h3 className="font-display text-base font-semibold text-ink">
                  {t("ai_empty_title")}
                </h3>
                <p className="text-xs text-ink-muted leading-relaxed">
                  {t("ai_empty_subtitle")}
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 max-w-lg pt-1">
                {promptChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      if (ollamaReady) {
                        submitPrompt(chip);
                      } else {
                        setInput(chip);
                      }
                    }}
                    className="h-9 px-3 rounded-lg border border-hairline bg-card hover:bg-hover text-xs font-medium text-ink-secondary hover:text-ink btn-press"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, i) => (
            <div
              key={m.id}
              className={`flex ${
                m.sender === "user" ? "justify-end" : "justify-start"
              }`}
            >
              <div
                className={`max-w-[85%] sm:max-w-[75%] rounded-xl px-4 py-3 ${
                  m.sender === "user"
                    ? "bg-action text-action-ink"
                    : "bg-subtle border border-hairline text-ink"
                }`}
              >
                <div className="flex items-center gap-2">
                  {m.status === "saved" && <SavedBadge />}
                  <p
                    className={`text-[13px] leading-relaxed ${
                      m.status === "cancelled"
                        ? "text-ink-muted"
                        : m.sender === "user"
                        ? "text-action-ink font-medium"
                        : "text-ink"
                    }`}
                  >
                    {m.text}
                  </p>
                </div>

                {/* Native Precision Neutral Inline Confirmation Card */}
                {m.parsed && (
                  <div className="mt-3 p-4 surface-card space-y-3.5 text-ink">
                    <div className="flex items-center justify-between pb-2.5 border-b border-hairline">
                      <h4 className="font-display text-xs font-semibold text-ink">
                        {m.parsed.is_savings_deposit
                          ? t("ai_confirm_savings_heading")
                          : t("ai_confirm_tx_heading")}
                      </h4>
                    </div>

                    {/* Amount */}
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-ink-secondary">
                        {t("tx_amount")}
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-ink-muted">
                          Rp
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={
                            m.parsed.amount > 0
                              ? m.parsed.amount.toLocaleString("id-ID")
                              : ""
                          }
                          onChange={(e) => {
                            const raw = e.target.value.replace(/\D/g, "");
                            updateDraft(i, {
                              amount: raw ? parseInt(raw, 10) : 0,
                            });
                          }}
                          className="w-full h-9 pl-9 pr-3 rounded-lg border border-hairline bg-subtle focus:bg-card focus:border-accent text-sm font-semibold num-tabular text-ink focus:outline-none"
                        />
                      </div>
                    </div>

                    {m.parsed.is_savings_deposit ? (
                      <>
                        {/* Daily Account Chips */}
                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-medium text-ink-secondary">
                            {t("ai_from_daily_account")}
                          </label>
                          <div className="flex flex-wrap gap-1.5">
                            {dailyAccounts.map((acc) => {
                              const isSelected =
                                m.parsed?.account_id === acc.id;
                              return (
                                <button
                                  key={acc.id}
                                  type="button"
                                  onClick={() =>
                                    updateDraft(i, {
                                      account_id: acc.id,
                                      account_name: acc.name,
                                    })
                                  }
                                  className={`h-8 px-2.5 rounded-md border text-xs font-medium btn-press ${
                                    isSelected
                                      ? "bg-accent-subtle border-accent text-accent font-semibold"
                                      : "bg-card border-hairline text-ink hover:bg-hover"
                                  }`}
                                >
                                  {acc.name}
                                </button>
                              );
                            })}
                          </div>
                          {!m.parsed.account_id && (
                            <p className="text-[11px] text-warning">
                              {t("ai_select_daily_account_hint")}
                            </p>
                          )}
                        </div>

                        {/* Target Goal Chips */}
                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-medium text-ink-secondary">
                            {t("ai_to_saving_goal")}
                          </label>
                          <div className="flex flex-wrap gap-1.5">
                            {savingGoals.map((goal) => {
                              const isSelected =
                                m.parsed?.saving_goal_id === goal.id;
                              return (
                                <button
                                  key={goal.id}
                                  type="button"
                                  onClick={() =>
                                    updateDraft(i, {
                                      saving_goal_id: goal.id,
                                      saving_goal_name: goal.name,
                                    })
                                  }
                                  className={`h-8 px-2.5 rounded-md border text-xs font-medium btn-press ${
                                    isSelected
                                      ? "bg-accent-subtle border-accent text-accent font-semibold"
                                      : "bg-card border-hairline text-ink hover:bg-hover"
                                  }`}
                                >
                                  {goal.name}
                                  {goal.account_name && (
                                    <span className="text-ink-muted font-normal ml-1">
                                      ({goal.account_name})
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                          {!m.parsed.saving_goal_id && (
                            <p className="text-[11px] text-warning">
                              {t("ai_select_goal_hint")}
                            </p>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                        {/* Type */}
                        <div className="grid grid-cols-2 p-0.5 bg-hover rounded-lg gap-1">
                          <button
                            type="button"
                            onClick={() => updateDraft(i, { type: "expense" })}
                            className={`h-8 rounded-md text-xs font-medium transition-colors ${
                              m.parsed.type === "expense"
                                ? "bg-card text-ink font-semibold shadow-xs"
                                : "text-ink-secondary"
                            }`}
                          >
                            {t("form_type_expense")}
                          </button>
                          <button
                            type="button"
                            onClick={() => updateDraft(i, { type: "income" })}
                            className={`h-8 rounded-md text-xs font-medium transition-colors ${
                              m.parsed.type === "income"
                                ? "bg-card text-ink font-semibold shadow-xs"
                                : "text-ink-secondary"
                            }`}
                          >
                            {t("form_type_income")}
                          </button>
                        </div>

                        {/* Category Chips */}
                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-medium text-ink-secondary">
                            {t("form_category")}
                          </label>
                          <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                            {categories
                              .filter(
                                (c) => c.transaction_type === m.parsed?.type
                              )
                              .map((cat) => {
                                const isSelected =
                                  m.parsed?.category_id === cat.id;
                                return (
                                  <button
                                    key={cat.id}
                                    type="button"
                                    onClick={() =>
                                      updateDraft(i, {
                                        category_id: cat.id,
                                        category_name: cat.name,
                                      })
                                    }
                                    className={`h-7 px-2.5 rounded-md border text-[11px] font-medium btn-press ${
                                      isSelected
                                        ? "bg-accent-subtle border-accent text-accent font-semibold"
                                        : "bg-card border-hairline text-ink hover:bg-hover"
                                    }`}
                                  >
                                    {cat.name}
                                  </button>
                                );
                              })}
                          </div>
                        </div>

                        {/* Account Chips */}
                        {accounts.length > 0 && (
                          <div className="space-y-1.5">
                            <label className="block text-[11px] font-medium text-ink-secondary">
                              {t("form_account")}
                            </label>
                            <div className="flex flex-wrap gap-1.5">
                              {accounts
                                .filter(
                                  (a) =>
                                    !a.is_archived ||
                                    a.id === m.parsed?.account_id
                                )
                                .map((acc) => {
                                  const isSelected =
                                    m.parsed?.account_id === acc.id;
                                  return (
                                    <button
                                      key={acc.id}
                                      type="button"
                                      onClick={() =>
                                        updateDraft(i, {
                                          account_id: acc.id,
                                          account_name: acc.name,
                                        })
                                      }
                                      className={`h-7 px-2.5 rounded-md border text-[11px] font-medium btn-press ${
                                        isSelected
                                          ? "bg-accent-subtle border-accent text-accent font-semibold"
                                          : "bg-card border-hairline text-ink hover:bg-hover"
                                      }`}
                                    >
                                      {acc.name}
                                    </button>
                                  );
                                })}
                            </div>
                          </div>
                        )}
                      </>
                    )}

                    {/* Note & Date */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-ink-secondary">
                          {t("form_note")}
                        </label>
                        <input
                          type="text"
                          value={m.parsed.note || ""}
                          onChange={(e) =>
                            updateDraft(i, { note: e.target.value })
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-hairline bg-subtle focus:bg-card focus:border-accent text-xs text-ink focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-ink-secondary">
                          {t("form_date")}
                        </label>
                        <input
                          type="date"
                          value={m.parsed.date}
                          onChange={(e) =>
                            updateDraft(i, { date: e.target.value })
                          }
                          className="w-full h-9 px-2.5 rounded-lg border border-hairline bg-subtle focus:bg-card focus:border-accent text-xs num-tabular text-ink focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center justify-end gap-2 pt-2.5 border-t border-hairline">
                      <button
                        type="button"
                        onClick={() => {
                          setMessages((prev) =>
                            prev.map((msg, idx) =>
                              idx === i
                                ? {
                                    ...msg,
                                    text: t("ai_cancelled"),
                                    parsed: undefined,
                                    status: "cancelled",
                                  }
                                : msg
                            )
                          );
                        }}
                        className="h-9 px-3.5 rounded-lg border border-hairline bg-card hover:bg-hover text-xs font-medium text-ink-secondary hover:text-ink btn-press"
                      >
                        {t("form_cancel")}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!m.parsed) return;
                          if (m.parsed.is_savings_deposit) {
                            confirmSavingsDeposit(m.parsed, i);
                          } else {
                            confirmTransaction(m.parsed, i);
                          }
                        }}
                        className="h-9 px-4 rounded-lg bg-action text-action-ink hover:bg-action-hover text-xs font-semibold btn-press"
                      >
                        {m.parsed.is_savings_deposit
                          ? t("ai_save_deposit_btn")
                          : t("ai_save_tx_btn")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex justify-start">
              <div className="px-4 py-2.5 rounded-xl bg-subtle border border-hairline">
                <span
                  className="t-shimmer text-xs font-medium"
                  data-text={t("ai_processing")}
                >
                  {t("ai_processing")}
                </span>
              </div>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Input Bar */}
        <form
          onSubmit={handleSend}
          className="p-3.5 border-t border-hairline bg-card flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t("ai_placeholder")}
            disabled={ollamaReady === false}
            className="flex-1 h-10 px-3.5 rounded-lg bg-subtle border border-hairline text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:bg-card focus:border-accent disabled:opacity-50 transition-colors"
          />
          <button
            type="submit"
            disabled={!input.trim() || loading || ollamaReady === false}
            className="h-10 px-4 rounded-lg bg-action text-action-ink hover:bg-action-hover text-xs font-semibold btn-press disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {t("ai_send")}
          </button>
        </form>
      </div>
    </div>
  );
}
