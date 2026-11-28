import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LOCALES, format, pickLocale, translator, type Bundle } from '../src/i18n/core';
import { common } from '../src/i18n/messages/common';

const dir = join(__dirname, '../src/i18n/messages');

async function bundles(): Promise<Array<[string, Bundle]>> {
  const out: Array<[string, Bundle]> = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
    const mod = (await import(join(dir, file))) as Record<string, Bundle>;
    for (const [name, bundle] of Object.entries(mod)) out.push([`${file}:${name}`, bundle]);
  }
  return out;
}

describe('i18n (ADR 0014)', () => {
  it('picks the cookie, then Accept-Language, then English', () => {
    expect(pickLocale('ru', 'en-US')).toBe('ru');
    expect(pickLocale(undefined, 'ru-RU,ru;q=0.9,en;q=0.8')).toBe('ru');
    expect(pickLocale('xx', 'de-DE,fr;q=0.5')).toBe('en');
    expect(pickLocale(null, null)).toBe('en');
  });

  it('fills placeholders and picks Russian plural forms', () => {
    const t = translator(common, 'ru');
    expect(t('members', { count: 1 })).toBe('1 участник');
    expect(t('members', { count: 3 })).toBe('3 участника');
    expect(t('members', { count: 5 })).toBe('5 участников');
    expect(t('members', { count: 21 })).toBe('21 участник');
    expect(translator(common, 'en')('members', { count: 2 })).toBe('2 members');
    expect(format('en', 'Hi {name}, {missing}', { name: 'Pip' })).toBe('Hi Pip, {missing}');
  });

  it('every bundle translates every key, with the same placeholders, and Russian plurals have all forms', async () => {
    const all = await bundles();
    expect(all.length).toBeGreaterThan(3);
    for (const [name, bundle] of all) {
      const keys = Object.keys(bundle.en).sort();
      for (const locale of LOCALES) {
        expect(Object.keys(bundle[locale]).sort(), `${name} ${locale}`).toEqual(keys);
        for (const key of keys) {
          const en = bundle.en[key]!;
          const msg = bundle[locale][key]!;
          const holes = (m: typeof en) =>
            [...JSON.stringify(m).matchAll(/\{(\w+)\}/g)].map((x) => x[1]).filter((h) => h !== 'count');
          expect(new Set(holes(msg)), `${name} ${locale}.${key}`).toEqual(new Set(holes(en)));
          if (locale === 'ru' && typeof msg !== 'string') {
            expect(msg, `${name} ru.${key}`).toEqual(
              expect.objectContaining({
                one: expect.any(String),
                few: expect.any(String),
                many: expect.any(String),
              }),
            );
          }
        }
      }
    }
  });
});
