import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { addPips, bankFee, deposit, selflessXp, takePips, withdraw } from '../src';

describe('pip purse', () => {
  it('PURSE-1: never spends more than the purse holds, and only whole positive amounts', () => {
    expect(takePips(10, 4)).toEqual({ ok: true, value: 6 });
    expect(takePips(10, 11)).toEqual({ ok: false, error: { code: 'NOT_ENOUGH_PIPS', needed: 11, have: 10 } });
    expect(takePips(10, 0)).toEqual({ ok: false, error: { code: 'BAD_AMOUNT' } });
    expect(takePips(10, 1.5)).toEqual({ ok: false, error: { code: 'BAD_AMOUNT' } });
    expect(addPips(3, 7)).toEqual({ ok: true, value: 10 });
  });

  it('PURSE-1 (property): a purse never goes negative', () => {
    fc.assert(
      fc.property(fc.nat(10_000), fc.integer({ min: 1, max: 20_000 }), (purse, amount) => {
        const r = takePips(purse, amount);
        return r.ok ? r.value >= 0 && r.value === purse - amount : amount > purse;
      }),
    );
  });

  it('ADV-4: 1 XP per 10 pips spent selflessly; a remainder gives none', () => {
    expect(selflessXp(9)).toBe(0);
    expect(selflessXp(10)).toBe(1);
    expect(selflessXp(35)).toBe(3);
  });
});

describe('banks', () => {
  it('BANK-1: depositing moves pips from the purse to the bank', () => {
    expect(deposit(100, 20, 60)).toEqual({ ok: true, value: { purse: 40, bank: 80 } });
    expect(deposit(10, 0, 60)).toMatchObject({ ok: false, error: { code: 'NOT_ENOUGH_PIPS' } });
  });

  it('BANK-2: retrieving costs 1% of the value, rounded to the nearest pip, out of what is retrieved', () => {
    expect(bankFee(49)).toBe(0);
    expect(bankFee(50)).toBe(1);
    expect(bankFee(250)).toBe(3);
    expect(bankFee(1000)).toBe(10);
    expect(withdraw(5, 300, 200)).toEqual({ ok: true, value: { purse: 203, bank: 100, fee: 2 } });
    expect(withdraw(5, 30, 40)).toEqual({
      ok: false,
      error: { code: 'NOT_ENOUGH_IN_BANK', needed: 40, have: 30 },
    });
  });

  it('BANK-1/2 (property): no pips appear from nowhere; only the fee leaves', () => {
    fc.assert(
      fc.property(fc.nat(5000), fc.nat(5000), fc.integer({ min: 1, max: 5000 }), (purse, bank, amount) => {
        const r = withdraw(purse, bank, amount);
        return !r.ok || r.value.purse + r.value.bank + r.value.fee === purse + bank;
      }),
    );
  });
});
