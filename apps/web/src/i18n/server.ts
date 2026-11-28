import 'server-only';
import { cookies, headers } from 'next/headers';
import { LOCALE_COOKIE, pickLocale, translator, type Bundle, type Locale, type Translator } from './core';

export async function getLocale(): Promise<Locale> {
  const [c, h] = await Promise.all([cookies(), headers()]);
  return pickLocale(c.get(LOCALE_COOKIE)?.value, h.get('accept-language'));
}

export async function getT<B extends Bundle>(bundle: B): Promise<Translator<B>> {
  return translator(bundle, await getLocale());
}
