import { View } from 'react-native';
import { money, toMajor } from '@/lib/format';
import { splitOf, splitProblem, typeSplit, type SplitForm } from '@/lib/splitPay';
import { Field, Input, Row } from './ui';
import { colors, radius } from './theme';

/** Part cash, part UPI: a box for each, and what they add up to. */
export function CashUpiFields({ form, due, onChange, errors }: { form: SplitForm; due: number; onChange: (f: SplitForm) => void; errors?: { cash?: string; upi?: string } }) {
  const split = splitOf(form, due);
  const over = split.total > due;
  // Too much is said straight away; an empty box only once they try to go on.
  const upiError = errors?.upi || (over ? splitProblem(split, due).upi : undefined);
  const shown = (typed: string | null, amount: number) => typed ?? (amount > 0 ? toMajor(amount) : '');
  return (
    <>
      <Field label="Cash received" required error={errors?.cash}>
        <Input value={shown(form.cash, split.cash)} accessibilityLabel="Cash received" placeholder="0" selectTextOnFocus keyboardType="decimal-pad" invalid={!!errors?.cash} onChangeText={(v) => onChange(typeSplit(form, 'cash', v))} />
      </Field>
      <Field label="UPI received" required error={upiError}>
        <Input value={shown(form.upi, split.upi)} accessibilityLabel="UPI received" placeholder="0" selectTextOnFocus keyboardType="decimal-pad" invalid={!!upiError} onChangeText={(v) => onChange(typeSplit(form, 'upi', v))} />
      </Field>
      {split.total > 0 && !over && (
        <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: 14, paddingVertical: 8 }}>
          <Row k="Total received" v={money(split.total)} strong vStyle={{ color: colors.green }} />
          {split.total < due && <Row k="Stays on the customer’s account" v={money(due - split.total)} vStyle={{ color: colors.amber }} />}
        </View>
      )}
    </>
  );
}
