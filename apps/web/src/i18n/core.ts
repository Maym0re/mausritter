/**
 * Small typed i18n (ADR 0014): message bundles per area, `{name}` placeholders and plural forms chosen with
 * Intl.PluralRules. No dependency, works in server and client components.
 */
export const LOCALES = ['en', 'ru'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';
export const LOCALE_COOKIE = 'burrow-locale';
export const LOCALE_NAMES: Record<Locale, string> = { en: 'English', ru: 'Русский' };

export const isLocale = (v: unknown): v is Locale =>
  typeof v === 'string' && (LOCALES as readonly string[]).includes(v);

/** The cookie wins; otherwise the first supported language in Accept-Language; otherwise English. */
export function pickLocale(
  cookie: string | undefined | null,
  acceptLanguage: string | null | undefined,
): Locale {
  if (isLocale(cookie)) return cookie;
  for (const part of (acceptLanguage ?? '').split(',')) {
    const tag = part.split(';')[0]?.trim().toLowerCase().split('-')[0];
    if (isLocale(tag)) return tag;
  }
  return DEFAULT_LOCALE;
}

/** A message is a string, or plural forms (Intl.PluralRules categories) selected by the `count` param. */
export type Plural = { one: string; few?: string; many?: string; other: string };
export type Message = string | Plural;
export type Params = Record<string, string | number>;

/** English defines the keys; every other locale must translate all of them (checked by the type and a test). */
export function defineMessages<const T extends Record<string, Message>>(
  en: T,
  translations: { [L in Exclude<Locale, 'en'>]: { [K in keyof T]: T[K] extends string ? string : Plural } },
): { [L in Locale]: Record<keyof T, Message> } {
  return { en, ...translations };
}

const pluralRules = new Map<Locale, Intl.PluralRules>();

export function format(locale: Locale, message: Message, params?: Params): string {
  let text: string;
  if (typeof message === 'string') text = message;
  else {
    const count = Number(params?.count ?? 0);
    let rules = pluralRules.get(locale);
    if (!rules) pluralRules.set(locale, (rules = new Intl.PluralRules(locale)));
    const form = rules.select(count) as keyof Plural;
    text = message[form] ?? message.other;
  }
  return params ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m)) : text;
}

export type Bundle = { [L in Locale]: Record<string, Message> };
export type Translator<B extends Bundle> = (key: keyof B['en'] & string, params?: Params) => string;

export function translator<B extends Bundle>(bundle: B, locale: Locale): Translator<B> {
  return (key, params) => format(locale, bundle[locale][key] ?? bundle.en[key] ?? key, params);
}
