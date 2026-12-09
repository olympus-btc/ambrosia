"use client";

import { HeroUIProvider } from "@heroui/react";

import { useI18n } from "./I18nProvider";

const DEFAULT_HEROUI_LOCALE = "en-US";
const HEROUI_LOCALE_BY_APP_LOCALE = {
  en: "en-US",
  es: "es-MX",
};

export function resolveHeroUILocale(appLocale) {
  return HEROUI_LOCALE_BY_APP_LOCALE[appLocale] ?? DEFAULT_HEROUI_LOCALE;
}

export function LocalizedHeroUIProvider({ children: localizedContent, ...heroUIProviderProps }) {
  const { locale: appLocale } = useI18n();

  return (
    <HeroUIProvider locale={resolveHeroUILocale(appLocale)} {...heroUIProviderProps}>
      {localizedContent}
    </HeroUIProvider>
  );
}
