import { useState } from 'react';
import { Pressable } from 'react-native';
import { Text } from './Text';
import { Icon, Segmented } from './ui';
import { colors } from './theme';

const USUAL = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'cash_upi', label: 'Cash + UPI' },
];
const RARE = [
  { value: 'cheque', label: 'Cheque' },
  { value: 'bank_transfer', label: 'Bank' },
];
const CREDIT = { value: 'credit', label: 'Credit' };

/**
 * How the customer paid. Nearly always cash, UPI or both, so only those show; the rest opens from a link.
 * `credit` (not paid now) is offered while closing a visit: without it an unpaid visit could not be closed.
 */
export function PayMethods({ value, onChange, credit }: { value: string; onChange: (v: string) => void; credit?: boolean }) {
  const [open, setOpen] = useState(false);
  const rare = credit ? [...RARE, CREDIT] : RARE;
  const more = open || rare.some((m) => m.value === value);
  return (
    <>
      <Segmented value={value} columns={3} onChange={onChange} options={USUAL} />
      {more ? (
        <Segmented value={value} columns={3} onChange={onChange} options={rare} />
      ) : (
        <Pressable onPress={() => setOpen(true)} accessibilityRole="button" hitSlop={6} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingVertical: 8, opacity: pressed ? 0.5 : 1 })}>
          <Text style={{ color: colors.brand, fontWeight: '600', fontSize: 14 }}>{credit ? 'Not paid now, or paid another way?' : 'Paid by cheque or bank?'}</Text>
          <Icon name="chevron-down" size={16} color={colors.brand} />
        </Pressable>
      )}
    </>
  );
}
