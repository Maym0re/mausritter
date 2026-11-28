import { err, ok, type Result } from '../result';

/**
 * The pip purse and banks (docs/rules/purse.md). Pure arithmetic on whole pips; the server keeps the ledger.
 *
 * PURSE-1  a mouse can't spend, give or deposit more pips than it carries
 * ADV-4    spending pips selflessly on the community: 1 XP per 10 pips (SRD "Advancement")
 * BANK-1   pips can be stored in a bank in a mouse settlement (SRD "Banking")
 * BANK-2   retrieving stored pips costs a fee of 1% of their value (SRD "Banking"; rounding is a table ruling)
 */

export type PurseError =
  | { code: 'NOT_ENOUGH_PIPS'; needed: number; have: number }
  | { code: 'NOT_ENOUGH_IN_BANK'; needed: number; have: number }
  | { code: 'BAD_AMOUNT' };

const whole = (n: number) => Number.isInteger(n) && n > 0;

/** PURSE-1: take pips out of the purse (spending, giving, depositing). */
export function takePips(purse: number, amount: number): Result<number, PurseError> {
  if (!whole(amount)) return err({ code: 'BAD_AMOUNT' });
  if (amount > purse) return err({ code: 'NOT_ENOUGH_PIPS', needed: amount, have: purse });
  return ok(purse - amount);
}

export function addPips(purse: number, amount: number): Result<number, PurseError> {
  if (!whole(amount)) return err({ code: 'BAD_AMOUNT' });
  return ok(purse + amount);
}

/** ADV-4: XP for pips spent selflessly. Pips beyond a multiple of 10 in one spend give no XP (Unverified). */
export const selflessXp = (pips: number) => Math.floor(Math.max(0, pips) / 10);

/**
 * BANK-2: the fee for retrieving `amount` pips, 1% of the value. The SRD doesn't say how to round; the app
 * rounds to the nearest pip, halves up: a table ruling by the owner (docs/rules/purse.md).
 */
export const bankFee = (amount: number) => Math.round(Math.max(0, amount) / 100);

/** BANK-1: store pips from the purse in a bank. */
export function deposit(
  purse: number,
  bank: number,
  amount: number,
): Result<{ purse: number; bank: number }, PurseError> {
  const left = takePips(purse, amount);
  return left.ok ? ok({ purse: left.value, bank: bank + amount }) : left;
}

/** BANK-1/2: take pips out of a bank; the fee comes out of what is retrieved. */
export function withdraw(
  purse: number,
  bank: number,
  amount: number,
): Result<{ purse: number; bank: number; fee: number }, PurseError> {
  if (!whole(amount)) return err({ code: 'BAD_AMOUNT' });
  if (amount > bank) return err({ code: 'NOT_ENOUGH_IN_BANK', needed: amount, have: bank });
  const fee = bankFee(amount);
  return ok({ purse: purse + amount - fee, bank: bank - amount, fee });
}
