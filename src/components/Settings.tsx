import { useState, useEffect } from "react";
import { useTranslation } from "../useTranslation";
import { invoke } from "@tauri-apps/api/core";
import { useStore } from "../store";
import { useSlidingTabs } from "../utils/motion";
import { type ToastVariant } from "./Toast";

interface SettingsProps {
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

export function Settings({
  showToast,
  openConfirm,
  closeConfirm,
}: SettingsProps) {
  const { t, language } = useTranslation();
  const { triggerRefresh, budgetStatus, setLanguage } = useStore();
  const [models, setModels] = useState<string[]>([]);
  const [selectedModel, setSelectedModel] = useState<string>("qwen2.5:3b");
  const [income, setIncome] = useState<string>("");
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState("20:00");
  const [isLoadingModels, setIsLoadingModels] = useState(false);

  const { containerRef: langTabsRef, pillRef: langTabsPillRef } =
    useSlidingTabs(language, language);

  const fetchModels = async () => {
    setIsLoadingModels(true);
    try {
      const m = await invoke<string[]>("get_ollama_models");
      setModels(Array.isArray(m) ? m : []);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoadingModels(false);
    }
  };

  useEffect(() => {
    if (budgetStatus) {
      setIncome(budgetStatus.income.toString());
      setReminderEnabled(budgetStatus.reminder_enabled ?? false);
      setReminderTime(budgetStatus.reminder_time ?? "20:00");
    }
    fetchModels();
  }, [budgetStatus]);

  const handleSaveIncome = async () => {
    const parsed = parseInt(income.replace(/\D/g, ""), 10);
    if (isNaN(parsed) || parsed < 0) {
      showToast(t("budget_income_invalid"), "error");
      return;
    }
    try {
      await invoke("set_monthly_income", { amount: parsed });
      triggerRefresh();
      showToast(t("set_income_saved"), "success");
    } catch (e) {
      showToast(String(e), "error");
    }
  };

  const handleSelectModel = async (modelName: string) => {
    setSelectedModel(modelName);
    try {
      await invoke("set_ollama_model", { model: modelName });
      showToast(t("set_model_updated", { model: modelName }), "success");
    } catch (e) {
      showToast(String(e), "error");
    }
  };

  const handleSaveLanguage = async (newLang: "id" | "en") => {
    try {
      await invoke("set_language", { language: newLang });
      setLanguage(newLang);
      triggerRefresh();
      showToast(
        newLang === "id"
          ? "Bahasa diubah ke Indonesia."
          : "Language changed to English.",
        "success"
      );
    } catch (e) {
      showToast(String(e), "error");
    }
  };

  const handleSaveReminder = async () => {
    try {
      await invoke("set_reminder_settings", {
        enabled: reminderEnabled,
        time: reminderTime,
      });
      triggerRefresh();
      showToast(t("toast_saved"), "success");
    } catch (e) {
      showToast(String(e), "error");
    }
  };

  const handleReset = () => {
    openConfirm({
      title: t("confirm_reset_title"),
      description: t("confirm_reset_desc"),
      confirmLabel: t("confirm_reset_yes"),
      confirmVariant: "danger",
      requireTyping: "RESET",
      onConfirm: async () => {
        closeConfirm();
        try {
          await invoke("reset_all_data");
          triggerRefresh();
          showToast(t("set_reset_success"), "info");
        } catch (e) {
          showToast(String(e), "error");
        }
      },
    });
  };

  return (
    <div className="space-y-5 max-w-4xl pb-12">
      <header>
        <h2 className="font-display text-2xl font-semibold text-ink">
          {t("set_title")}
        </h2>
      </header>

      {/* 2-Column Desktop Settings Surface */}
      <div className="surface-card divide-y divide-hairline overflow-hidden">
        {/* Row 1: Monthly Income */}
        <section className="grid grid-cols-1 md:grid-cols-12 gap-4 p-5 items-start">
          <div className="md:col-span-5">
            <h3 className="text-sm font-semibold text-ink">
              {t("set_monthly_income")}
            </h3>
            <p className="text-xs text-ink-muted mt-1 leading-relaxed">
              {t("set_income_desc")}
            </p>
          </div>
          <div className="md:col-span-7 flex items-center gap-2 max-w-sm">
            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-ink-muted">
                Rp
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={
                  income
                    ? parseInt(income.replace(/\D/g, "") || "0", 10).toLocaleString(
                        "id-ID"
                      )
                    : ""
                }
                onChange={(e) => setIncome(e.target.value.replace(/\D/g, ""))}
                className="w-full h-10 pl-9 pr-3 rounded-lg bg-subtle border border-hairline text-sm font-semibold num-tabular text-ink focus:outline-none focus:bg-card focus:border-accent"
              />
            </div>
            <button
              type="button"
              onClick={handleSaveIncome}
              className="h-10 px-4 rounded-lg bg-action text-action-ink hover:bg-action-hover text-xs font-semibold btn-press whitespace-nowrap"
            >
              {t("form_save")}
            </button>
          </div>
        </section>

        {/* Row 2: Daily Reminder */}
        <section className="grid grid-cols-1 md:grid-cols-12 gap-4 p-5 items-start">
          <div className="md:col-span-5">
            <h3 className="text-sm font-semibold text-ink">
              {t("set_reminder")}
            </h3>
            <p className="text-xs text-ink-muted mt-1 leading-relaxed">
              {t("set_reminder_desc")}
            </p>
          </div>
          <div className="md:col-span-7 space-y-3 max-w-sm">
            <label className="flex items-center gap-2.5 cursor-pointer text-sm font-medium text-ink">
              <input
                type="checkbox"
                checked={reminderEnabled}
                onChange={(e) => setReminderEnabled(e.target.checked)}
                className="w-4 h-4 rounded accent-accent"
              />
              <span>{t("set_reminder")}</span>
            </label>

            {reminderEnabled && (
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium text-ink-secondary">
                  {t("set_reminder_time")}
                </span>
                <input
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                  className="h-9 px-3 rounded-lg bg-subtle border border-hairline text-xs font-semibold num-tabular text-ink focus:outline-none focus:bg-card focus:border-accent"
                />
              </div>
            )}

            <button
              type="button"
              onClick={handleSaveReminder}
              className="h-9 px-4 rounded-lg border border-hairline bg-card hover:bg-hover text-xs font-semibold text-ink btn-press"
            >
              {t("form_save")}
            </button>
          </div>
        </section>

        {/* Row 3: Language */}
        <section className="grid grid-cols-1 md:grid-cols-12 gap-4 p-5 items-start">
          <div className="md:col-span-5">
            <h3 className="text-sm font-semibold text-ink">
              {t("set_language")}
            </h3>
            <p className="text-xs text-ink-muted mt-1 leading-relaxed">
              {t("set_language_desc")}
            </p>
          </div>
          <div className="md:col-span-7">
            <div ref={langTabsRef} role="tablist" className="t-tabs">
              <span
                ref={langTabsPillRef}
                className="t-tabs-pill"
                aria-hidden="true"
              />
              <button
                type="button"
                role="tab"
                aria-selected={language === "id"}
                onClick={() => handleSaveLanguage("id")}
                className="t-tab text-xs font-medium"
              >
                {t("set_language_id")}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={language === "en"}
                onClick={() => handleSaveLanguage("en")}
                className="t-tab text-xs font-medium"
              >
                {t("set_language_en")}
              </button>
            </div>
          </div>
        </section>

        {/* Row 4: Ollama AI Model */}
        <section className="grid grid-cols-1 md:grid-cols-12 gap-4 p-5 items-start">
          <div className="md:col-span-5">
            <h3 className="text-sm font-semibold text-ink">
              {t("set_ai_model")}
            </h3>
            <p className="text-xs text-ink-muted mt-1 leading-relaxed">
              {t("set_ai_model_desc")}
            </p>
            <button
              type="button"
              onClick={fetchModels}
              disabled={isLoadingModels}
              className="mt-2.5 text-xs font-medium text-accent hover:underline flex items-center gap-1 disabled:opacity-50"
            >
              <span
                className={`material-symbols-rounded text-[15px] ${
                  isLoadingModels ? "animate-spin" : ""
                }`}
              >
                sync
              </span>
              <span>{t("set_refresh_models")}</span>
            </button>
          </div>
          <div className="md:col-span-7">
            {models.length === 0 ? (
              <div className="p-4 rounded-lg bg-subtle border border-hairline text-xs text-ink-muted">
                {isLoadingModels ? t("set_scanning_models") : t("set_no_models")}
              </div>
            ) : (
              <div className="space-y-2">
                {models.map((m) => {
                  const isSelected = selectedModel === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleSelectModel(m)}
                      className={`w-full px-3.5 py-2.5 rounded-lg border text-left flex items-center justify-between btn-press ${
                        isSelected
                          ? "bg-accent-subtle border-accent"
                          : "bg-card border-hairline hover:bg-hover"
                      }`}
                    >
                      <div>
                        <p className="text-xs font-semibold text-ink">{m}</p>
                        <p className="text-[11px] text-ink-muted">
                          {t("set_ollama_local_label")}
                        </p>
                      </div>
                      <span
                        className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                          isSelected
                            ? "border-accent bg-accent"
                            : "border-strong"
                        }`}
                      >
                        {isSelected && (
                          <span className="w-1.5 h-1.5 rounded-full bg-white" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Row 5: Danger Zone */}
        <section className="grid grid-cols-1 md:grid-cols-12 gap-4 p-5 items-start bg-danger-subtle/40">
          <div className="md:col-span-5">
            <h3 className="text-sm font-semibold text-danger">
              {t("set_danger_zone")}
            </h3>
            <p className="text-xs text-ink-secondary mt-1 leading-relaxed">
              {t("set_reset_desc")}
            </p>
          </div>
          <div className="md:col-span-7 flex items-center">
            <button
              type="button"
              onClick={handleReset}
              className="h-10 px-4 rounded-lg bg-danger text-white hover:bg-danger/90 text-xs font-semibold btn-press"
            >
              {t("set_reset_data")}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
