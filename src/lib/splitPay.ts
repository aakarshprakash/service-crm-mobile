import { money, toMinor } from './format';

/** What was typed for a payment made part in cash, part by UPI. Null: not typed, so it follows the other one. */
export interface SplitForm { cash: string | null; upi: string | null }

export const emptySplit: SplitForm = { cash: null, upi: null };

/** Typing one amount fills the other with what is left to pay, until that one is typed too. An emptied box follows again. */
export const typeSplit = (f: SplitForm, part: 'cash' | 'upi', v: string): SplitForm => {
  const other = part === 'cash' ? 'upi' : 'cash';
  return { ...f, [part]: v.replace(/[^\d.]/g, ''), [other]: f[other] === '' ? null : f[other] };
};

/** The two amounts, in paise. */
export function splitOf(f: SplitForm, due: number) {
  const typed = { cash: toMinor(f.cash ?? ''), upi: toMinor(f.upi ?? '') };
  const rest = (other: number) => (other > 0 ? Math.max(0, due - other) : 0);
  const cash = f.cash === null ? rest(typed.upi) : typed.cash;
  const upi = f.upi === null ? rest(typed.cash) : typed.upi;
  return { cash, upi, total: cash + upi };
}

/** What is wrong with the two amounts, and which box it is about. */
export function splitProblem({ cash, upi, total }: ReturnType<typeof splitOf>, due: number): { cash?: string; upi?: string } {
  if (cash <= 0) return { cash: 'Enter the cash received. If all of it was UPI, choose UPI above.' };
  if (total > due) return { upi: `Cash and UPI together are ${money(total)}. That is more than the ${money(due)} to pay.` };
  if (upi <= 0) return { upi: 'Enter the UPI received. If all of it was cash, choose Cash above.' };
  return {};
}
