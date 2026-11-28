'use client';

import { createContext, useContext, useMemo } from 'react';
import { DEFAULT_LOCALE, LOCALE_COOKIE, translator, type Bundle, type Locale, type Translator } from './core';

const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);

/** Client-side copy of the request's locale (set once per render by the root layout). */
let browserLocale: Locale = DEFAULT_LOCALE;
export const activeLocale = () => browserLocale;

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  if (typeof window !== 'undefined') browserLocale = locale;
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export const useLocale = () => useContext(LocaleContext);

export function useT<B extends Bundle>(bundle: B): Translator<B> {
  const locale = useLocale();
  return useMemo(() => translator(bundle, locale), [bundle, locale]);
}

/** Remembers the choice for a year; the caller refreshes the page so server components re-render. */
export function saveLocale(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
}
