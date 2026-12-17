import { useState } from 'react';
import { api } from '@/lib/api';
import { fieldError, useApiMutation } from '@/lib/hooks';
import { money, toMajor, toMinor } from '@/lib/format';
import { Button, Field, Input, Muted, Segmented, Sheet } from './ui';
import { UpiSheet } from './UpiSheet';

const METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'cash_upi', label: 'Cash + UPI' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'bank_transfer', label: 'Bank' },
] as const;

/**
 * Technician collects (part of) an unpaid balance; cash and cheques go into the daily cash close.
 * How they paid is always chosen: starting on cash recorded UPI payments as cash.
 */
export function CollectPayment({ invoiceId, due, note, branchId, onClose, onDone }: { invoiceId: number; due: number; note: string; branchId?: number | null; onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({ amount: toMajor(due), method: '' as string, upi: '', reference_no: '' });
  const [showQr, setShowQr] = useState(false);
  const amount = toMinor(form.amount);
  const both = form.method === 'cash_upi';
  const upi = both ? toMinor(form.upi) : form.method === 'upi' ? amount : 0;
  const ready = !!form.method && amount > 0 && (!both || (upi > 0 && upi < amount));
  const m = useApiMutation(() => api.post(`/invoices/${invoiceId}/collect`, {
    amount,
    method: both ? 'cash' : form.method,
    reference_no: both ? null : form.reference_no || null,
    ...(both && { upi_amount: upi, upi_reference: form.reference_no || null }),
  }), {
    invalidate: [['tech-dashboard'], ['my-cash']],
    toastValidation: false,
    onSuccess: onDone,
  });
  const e = (n: string) => fieldError(m.error, n);

  return (
    <>
      <Sheet
        open={!showQr}
        onClose={onClose}
        title="Collect payment"
        footer={
          <>
            <Button title="Cancel" variant="secondary" style={{ flex: 1 }} onPress={onClose} />
            <Button title="Save payment" style={{ flex: 1 }} loading={m.isPending} disabled={!ready} onPress={() => m.mutate(undefined)} />
          </>
        }
      >
        <Muted>Balance due {money(due)}. A receipt number is created automatically.</Muted>
        <Field label="Amount" error={e('amount')}>
          <Input value={form.amount} keyboardType="decimal-pad" onChangeText={(v) => setForm({ ...form, amount: v.replace(/[^\d.]/g, '') })} />
        </Field>
        <Field label="How did the customer pay?" required error={e('method')}>
          <Segmented value={form.method} columns={3} onChange={(v) => setForm({ ...form, method: v, upi: '', reference_no: '' })} options={METHODS.map((x) => ({ ...x }))} />
        </Field>
        {both && (
          <Field label="Paid by UPI" required error={e('upi_amount')} hint={upi > 0 && upi < amount ? `The other ${money(amount - upi)} is cash.` : 'Must be less than the amount.'}>
            <Input value={form.upi} keyboardType="decimal-pad" onChangeText={(v) => setForm({ ...form, upi: v.replace(/[^\d.]/g, '') })} />
          </Field>
        )}
        {(both || form.method === 'upi') && <Button title="Show UPI QR to customer" variant="secondary" icon="qr-code-outline" onPress={() => setShowQr(true)} disabled={!upi || upi > amount} />}
        {!!form.method && form.method !== 'cash' && (
          <Field label={form.method === 'cheque' ? 'Cheque number' : both || form.method === 'upi' ? 'UPI reference (optional)' : 'UTR / reference'} required={!both && form.method !== 'upi'} error={e('reference_no') ?? e('upi_reference')}>
            <Input value={form.reference_no} autoCapitalize="characters" onChangeText={(v) => setForm({ ...form, reference_no: v })} />
          </Field>
        )}
      </Sheet>
      <UpiSheet open={showQr} onClose={() => setShowQr(false)} amount={upi} note={note} branchId={branchId} />
    </>
  );
}
