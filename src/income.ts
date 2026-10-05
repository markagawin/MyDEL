import { Transaction } from './types';

export const INCOME_CATEGORY_KEY = 'extraIncome';

/** Money that came in outside your paycheck (selling something, a gift, a refund). It's real cash
 * in hand, so it raises what's left — the mirror image of spending — and it is never itself
 * counted as spending in any category total. */
export function isIncomeTransaction(tx: Transaction): boolean {
  return tx.category === INCOME_CATEGORY_KEY;
}
