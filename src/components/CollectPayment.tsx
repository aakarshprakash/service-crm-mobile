import { useState } from 'react';
import { api } from '@/lib/api';
import { fieldError, useApiMutation } from '@/lib/hooks';
import { money, toMajor, toMinor } from '@/lib/format';
import { emptySplit, splitOf, splitProblem } from '@/lib/splitPay';
import { CashUpiFields } from './CashUpiFields';
import { PayMethods } from './PayMethods';
import { toast } from './toast';
import { Button, Field, Input, Muted, Sheet } from './ui';
import { UpiSheet } from './UpiSheet';

/**
 * Technician collects (part of) an unpaid balance; cash and cheques go into the daily cash close.
 * How they paid is always chosen: starting on cash recorded UPI payments as cash.
 */
export function CollectPayment({ invoiceId, due, note, branchId, onClose, onDone }: { invoiceId: number; due: number; note: string; branchId?: number | null; onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({ amount: toMajor(due), method: '' as string, split: emptySplit, reference_no: '' });
  const [showQr, setShowQr] = useState(false);
  const both = form.method === 'cash_upi';
  const split = splitOf(form.split, due);
  const amount = both ? split.total : toMinor(form.amount);
  const upi = both ? split.upi : form.method === 'upi' ? amount : 0;
  const [tried, setTried] = useState(false);
  const wrong = splitProblem(split, due);
  const needsReference = ['cheque', 'bank_transfer'].includes(form.method);
  const problems: Record<string, string | undefined> = {
    method: form.method ? undefined : 'Choose how the customer paid.',
    amount: both ? wrong.cash : !form.method ? undefined : amount <= 0 ? 'Enter the amount collected.' : amount > due ? `That is more than the ${money(due)} due.` : undefined,
    upi_amount: both ? wrong.upi : undefined,
    reference_no: needsReference && !form.reference_no.trim() ? (form.method === 'cheque' ? 'Enter the cheque number.' : 'Enter the UTR / reference.') : undefined,
  };
  const save = () => {
    setTried(true);
    const first = Object.values(problems).find(Boolean);
    if (first) toast.error(first);
    else m.mutate(undefined);
  };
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
  const e = (n: string) => (tried && problems[n]) || fieldError(m.error, n);

  return (
    <>
      <Sheet
        open={!showQr}
        onClose={onClose}
        title="Collect payment"
        footer={
          <>
            <Button title="Cancel" variant="secondary" style={{ flex: 1 }} onPress={onClose} />
            <Button title="Save payment" style={{ flex: 1 }} loading={m.isPending} onPress={save} />
          </>
        }
      >
        <Muted>Balance due {money(due)}. A receipt number is created automatically.</Muted>
        <Field label="How did the customer pay?" required error={e('method')}>
          <PayMethods value={form.method} onChange={(v) => setForm({ ...form, method: v, split: emptySplit, reference_no: '' })} />
        </Field>
        {both ? (
          <CashUpiFields form={form.split} due={due} onChange={(split) => setForm({ ...form, split })} errors={{ cash: e('amount'), upi: e('upi_amount') }} />
        ) : (
          <Field label="Amount collected" required error={e('amount')}>
            <Input value={form.amount} selectTextOnFocus keyboardType="decimal-pad" onChangeText={(v) => setForm({ ...form, amount: v.replace(/[^\d.]/g, '') })} />
          </Field>
        )}
        {(both || form.method === 'upi') && <Button title={upi > 0 ? `Show UPI QR for ${money(upi)}` : 'Show UPI QR to customer'} variant="secondary" icon="qr-code-outline" onPress={() => setShowQr(true)} disabled={!upi || amount > due} />}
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
