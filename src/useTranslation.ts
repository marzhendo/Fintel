import { useCallback } from "react";
import { useStore } from "./store";
import { locales, type LocaleKey } from "./locales";

export type Language = "id" | "en";
export type TranslationParams = Record<string, string | number>;

export function translate(
  language: Language,
  key: LocaleKey,
  params?: TranslationParams
): string {
  const dict = locales[language] ?? locales.id;
  let text = dict[key] ?? locales.id[key] ?? String(key);
  if (params) {
    text = text.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, paramKey: string) =>
      Object.prototype.hasOwnProperty.call(params, paramKey)
        ? String(params[paramKey])
        : match
    );
  }
  return text;
}

export function useTranslation() {
  const language = useStore((state) => state.language);
  const t = useCallback(
    (key: LocaleKey, params?: TranslationParams): string =>
      translate(language, key, params),
    [language]
  );
  return { t, language };
}
