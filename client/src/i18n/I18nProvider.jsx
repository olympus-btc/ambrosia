"use client";

import {
  useState, useMemo, createContext, useContext, useEffect,
} from "react";

import { Button } from "@heroui/react";
import { Languages } from "lucide-react";
import { NextIntlClientProvider } from "next-intl";

import componentsEn from "@/components/locales/en";
import componentsEs from "@/components/locales/es";
import authEn from "@/components/pages/Auth/locales/en";
import authEs from "@/components/pages/Auth/locales/es";
import freelancerEn from "@/components/pages/Freelancer/locales/en";
import freelancerEs from "@/components/pages/Freelancer/locales/es";
import notFoundEn from "@/components/pages/NotFound/locales/en";
import notFoundEs from "@/components/pages/NotFound/locales/es";
import onboardingEn from "@/components/pages/Onboarding/locales/en";
import onboardingEs from "@/components/pages/Onboarding/locales/es";
import storeEn from "@/components/pages/Store/locales/en";
import storeEs from "@/components/pages/Store/locales/es";
import unauthorizedEn from "@/components/pages/Unauthorized/locales/en";
import unauthorizedEs from "@/components/pages/Unauthorized/locales/es";
import sharedNotificationsEn from "@/components/shared/Notifications/locales/en";
import sharedNotificationsEs from "@/components/shared/Notifications/locales/es";
import sharedSettingsEn from "@/components/shared/Settings/locales/en";
import sharedSettingsEs from "@/components/shared/Settings/locales/es";
import sharedWalletEn from "@/components/shared/Wallet/locales/en";
import sharedWalletEs from "@/components/shared/Wallet/locales/es";

const I18nContext = createContext(null);
export const useI18n = () => useContext(I18nContext);

const translations = {
  en: {
    auth: authEn,
    components: componentsEn,
    freelancer: freelancerEn,
    notFound: notFoundEn,
    onboarding: onboardingEn,
    sharedNotifications: sharedNotificationsEn,
    sharedSettings: sharedSettingsEn,
    sharedWallet: sharedWalletEn,
    store: storeEn,
    unauthorized: unauthorizedEn,
  },
  es: {
    auth: authEs,
    components: componentsEs,
    freelancer: freelancerEs,
    notFound: notFoundEs,
    onboarding: onboardingEs,
    sharedNotifications: sharedNotificationsEs,
    sharedSettings: sharedSettingsEs,
    sharedWallet: sharedWalletEs,
    store: storeEs,
    unauthorized: unauthorizedEs,
  },
};

function mergeLocales(locale) {
  const groups = translations[locale] || {};
  return Object.values(groups).reduce(
    (mergedMessages, groupMessages) => {
      Object.entries(groupMessages).forEach(([namespace, namespaceMessages]) => {
        mergedMessages[namespace] = { ...mergedMessages[namespace], ...namespaceMessages };
      });
      return mergedMessages;
    },
    {},
  );
}

export function I18nProvider({ children }) {
  const [locale, setLocale] = useState("en");

  useEffect(() => {
    const stored = localStorage.getItem("locale");
    if (stored && translations[stored]) {
      setLocale(stored);
    }
  }, []);

  const messages = useMemo(() => mergeLocales(locale), [locale]);

  const changeLocale = (newLocale) => {
    if (!translations[newLocale]) return;
    setLocale(newLocale);
    localStorage.setItem("locale", newLocale);
  };

  return (
    <I18nContext.Provider value={{ locale, changeLocale }}>
      <NextIntlClientProvider
        locale={locale}
        messages={messages}
        timeZone={Intl.DateTimeFormat().resolvedOptions().timeZone}
      >
        {children}
      </NextIntlClientProvider>
    </I18nContext.Provider>
  );
}

export function LanguageSwitcher({ compact = false }) {
  const { locale, changeLocale } = useI18n();
  return (
    <Button
      className="bg-slate-200 rounded-lg"
      onPress={() => changeLocale(locale === "es" ? "en" : "es")}
      startContent={<Languages className={compact ? "w-4 h-4" : undefined} />}
    >
      {compact ? (
        <>
          <span className="hidden md:inline">{locale === "es" ? "Switch to English" : "Cambiar a Español"}</span>
          <span className="md:hidden">{locale === "es" ? "EN" : "ES"}</span>
        </>
      ) : (
        locale === "es" ? "Switch to English" : "Cambiar a Español"
      )}
    </Button>
  );
}
