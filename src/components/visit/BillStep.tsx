import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { openPdf } from '@/lib/api';
import { date, money, qty, toMajor } from '@/lib/format';
import type { Invoice, Job } from '@/lib/types';
import { toast } from '@/components/toast';
import { Badge, Banner, BottomBar, Button, Card, Field, Icon, Input, Muted, PickSheet, Row, Screen, Segmented, Sheet } from '@/components/ui';
import { UpiSheet } from '@/components/UpiSheet';
import { colors, radius } from '@/components/theme';
import { typedParts } from './SpareParts';
import { newLine, type BillLine, type CloseVisit } from './useCloseVisit';

const METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'cash_upi', label: 'Cash + UPI' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'bank_transfer', label: 'Bank' },
  { value: 'credit', label: 'Credit' },
];

/** The bill: charges from the company's bill heads (or typed in), the spare parts, the type of bill, and the payment. */
export function BillStep({ c, job, partCount, unpriced, onNext, goToParts }: { c: CloseVisit; job: Job; partCount: number; /** Parts still without a price. */ unpriced: number; onNext: () => void; goToParts: () => void }) {
  const [adding, setAdding] = useState(false);
  const [showEarlier, setShowEarlier] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const { form, set, setForm, error: e, lines } = c;
  const heads = c.lookups?.bill_heads ?? [];
  const change = (key: string, patch: Partial<BillLine>) => {
    c.setLines(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));
    if (c.local.charges) c.setLocal((l) => ({ ...l, charges: '' }));
  };
  const next = () => {
    const problem = c.passes(['bill']);
    if (problem) {
      if (c.preview.error) void c.preview.refetch();
      toast.error(problem);
      return;
    }
    c.saveDraft();
    onNext();
  };

  return (
    <>
      <Screen>
        {!!c.earlier.length && (
          <Pressable
            onPress={() => setShowEarlier(true)}
            accessibilityRole="button"
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.amberBorder, backgroundColor: colors.amberSoft, opacity: pressed ? 0.8 : 1 })}
          >
            <Icon name="flag" size={18} color={colors.amber} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '700', color: colors.amber }}>Previously billed</Text>
              <Text style={{ fontSize: 13, color: colors.amber }}>
                {c.earlier.length > 1 ? `${c.earlier.length} bills` : c.earlier[0]!.invoice_number} · {money(c.earlier.reduce((a, i) => a + i.total_amount, 0))}
                {c.earlierDue > 0 ? ` · ${money(c.earlierDue)} unpaid` : ' · all paid'}
              </Text>
            </View>
            <Text style={{ fontWeight: '700', color: colors.amber }}>View</Text>
          </Pressable>
        )}
        {c.prebill && <Banner tone="info" icon="document-text-outline" title={`The office prepared ${c.prebill.invoice_number}`} message="Its charges and parts are filled in. Change anything that turned out different: this visit’s bill takes its place." />}

        <Card title="Charges" right={<Text style={{ fontWeight: '800', color: colors.text }}>{money(c.charges)}</Text>} padded={false}>
          {!lines.length && <Muted style={{ paddingHorizontal: 16, paddingBottom: 12 }}>Nothing charged yet. Add a bill head such as the service charge, or leave it empty if the visit is free.</Muted>}
          {lines.map((l) => (
            <View key={l.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 16, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border }}>
              {l.bill_head_id ? (
                <Text style={{ flex: 1, fontWeight: '600', color: colors.text }}>{l.description}</Text>
              ) : (
                <Input value={l.description} maxLength={200} placeholder="What for?" accessibilityLabel="Charge name" invalid={!!e('charges') && !l.description.trim()} onChangeText={(v) => change(l.key, { description: v })} style={{ flex: 1, height: 44 }} />
              )}
              <Input
                value={l.amount}
                keyboardType="decimal-pad"
                selectTextOnFocus
                placeholder="0"
                accessibilityLabel={`Amount for ${l.description || 'this charge'}`}
                invalid={!!e('charges') && l.amount.trim() === ''}
                onChangeText={(v) => change(l.key, { amount: v.replace(/[^\d.]/g, '') })}
                style={{ width: 104, height: 44, textAlign: 'right', fontVariant: ['tabular-nums'] }}
              />
              <Pressable onPress={() => c.setLines(lines.filter((x) => x.key !== l.key))} accessibilityRole="button" accessibilityLabel={`Remove ${l.description || 'charge'}`} style={{ width: 42, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="close-circle" size={20} color={colors.faint} />
              </Pressable>
            </View>
          ))}
          {!!e('charges') && <Text style={{ color: colors.red, fontSize: 12, paddingHorizontal: 16, paddingTop: 4 }}>{e('charges')}</Text>}
          <View style={{ padding: 12, borderTopWidth: lines.length ? 1 : 0, borderTopColor: colors.border }}>
            <Button title="Add a charge" icon="add" variant="secondary" disabled={lines.length >= 20} onPress={() => setAdding(true)} />
          </View>
        </Card>

        <Card>
          <Row k="Charges" v={money(c.charges)} />
          <Pressable onPress={goToParts} accessibilityRole="button" accessibilityLabel="Change the spare parts">
            <Row k={`Spare parts${partCount ? ` (${partCount})` : ''}`} v={<Text style={{ color: colors.brand, fontWeight: '600', fontSize: 14 }}>{money(c.spares)} ›</Text>} />
          </Pressable>
          {unpriced > 0 && <Text style={{ color: colors.amber, fontSize: 12, fontWeight: '600' }}>{unpriced > 1 ? `${unpriced} spare parts have` : 'A spare part has'} no price yet. Tap Spare parts to enter it.</Text>}
          {c.discount > 0 && <Row k="Discount by the office" v={`− ${money(c.discount)}`} vStyle={{ color: colors.green }} />}
          {c.tax > 0 && <Row k="GST added" v={`+ ${money(c.tax)}`} />}
          <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 6 }} />
          <Row k="Total of this bill" v={c.dueKnown ? money(c.billTotal) : '…'} strong />
        </Card>

        {c.canGst && c.total > 0 && (
          <Field
            label="Bill type"
            error={e('is_gst') ?? e('prices_include_gst')}
            hint={!c.gst ? 'A plain invoice with no tax shown.' : c.inclusive ? 'Prices include GST, so the customer pays the same. The invoice shows the tax split.' : 'GST is added on top of the charges.'}
          >
            <Segmented value={c.gst ? 'gst' : 'non_gst'} onChange={(v) => c.setGst(v === 'gst')} options={[{ value: 'non_gst', label: 'Non-GST bill' }, { value: 'gst', label: 'GST bill' }]} />
            {c.gst && <Segmented value={c.inclusive ? 'include' : 'on_top'} onChange={(v) => c.setInclusive(v === 'include')} options={[{ value: 'include', label: 'GST inclusive' }, { value: 'on_top', label: 'GST on top' }]} />}
          </Field>
        )}

        <View style={{ backgroundColor: colors.navy, borderRadius: radius.md, padding: 16, gap: 4 }}>
          {(c.earlierDue > 0 || c.paidBefore > 0) && <Line k="This bill" v={c.dueKnown ? money(c.billTotal) : '…'} />}
          {c.paidBefore > 0 && <Line k="Already paid on it" v={`− ${money(c.paidBefore)}`} />}
          {c.earlierDue > 0 && <Line k="Unpaid from earlier bills" v={`+ ${money(c.earlierDue)}`} />}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: colors.onBrand, fontWeight: '700', fontSize: 16 }}>Final amount</Text>
            <Text style={{ color: colors.onBrand, fontWeight: '800', fontSize: 24, fontVariant: ['tabular-nums'] }}>{c.dueKnown ? money(c.due) : '…'}</Text>
          </View>
          {!c.dueKnown && !!c.preview.error && !c.preview.pending && (
            <Pressable onPress={() => c.preview.refetch()} hitSlop={8}>
              <Text style={{ color: colors.onBrand, textDecorationLine: 'underline' }}>Couldn’t work it out. Tap to try again.</Text>
            </Pressable>
          )}
        </View>

        {c.due > 0 && (
          <>
            <Field
              label="How did the customer pay?"
              required
              error={e('payment_method')}
              hint={form.payment_method === 'credit' ? 'Nothing collected now. The amount stays on the customer’s account.' : ['cash', 'cash_upi', 'cheque'].includes(form.payment_method) ? 'You hand over cash and cheques at your daily cash close.' : undefined}
            >
              <Segmented
                value={form.payment_method}
                columns={3}
                onChange={(v) => {
                  setForm((f) => ({ ...f, payment_method: v, payment_reference: '', upi_amount: '' }));
                  c.setLocal({});
                }}
                options={METHODS}
              />
            </Field>
            {c.collects && (
              <>
                <Field label="Amount collected" required error={e('amount_collected') ?? e('amount')} hint={c.collected > 0 && c.collected < c.due ? `${money(c.due - c.collected)} stays on the customer’s account.` : undefined}>
                  <Input value={form.amount_collected ?? toMajor(c.due)} selectTextOnFocus keyboardType="decimal-pad" invalid={!!e('amount_collected')} onChangeText={(v) => set('amount_collected', v.replace(/[^\d.]/g, ''))} />
                </Field>
                {c.both && (
                  <Field label="Paid by UPI" required error={e('upi_amount')} hint={c.upiPart > 0 && c.upiPart < c.collected ? `The other ${money(c.collected - c.upiPart)} is cash.` : 'Must be less than the amount collected.'}>
                    <Input value={form.upi_amount} keyboardType="decimal-pad" invalid={!!e('upi_amount')} onChangeText={(v) => set('upi_amount', v.replace(/[^\d.]/g, ''))} />
                  </Field>
                )}
                {c.upiPart > 0 && c.upiPart <= c.collected && <Button title={`Show UPI QR for ${money(c.upiPart)}`} variant="secondary" icon="qr-code-outline" onPress={() => setShowQr(true)} />}
                {form.payment_method !== 'cash' && (
                  <Field
                    label={form.payment_method === 'cheque' ? 'Cheque number' : c.both || form.payment_method === 'upi' ? 'UPI reference (optional)' : 'UTR / reference'}
                    required={!c.both && form.payment_method !== 'upi'}
                    error={e('payment_reference') || e('reference_no')}
                  >
                    <Input value={form.payment_reference} autoCapitalize="characters" maxLength={100} invalid={!!e('payment_reference')} onChangeText={(v) => set('payment_reference', v)} />
                  </Field>
                )}
              </>
            )}
          </>
        )}
      </Screen>
      <BottomBar>
        <Button title="Next: Sign-off" size="lg" icon="arrow-forward" style={{ flex: 1 }} onPress={next} />
      </BottomBar>

      <PickSheet
        open={adding}
        onClose={() => setAdding(false)}
        title="Add a charge"
        searchPlaceholder="Search, or type your own"
        options={heads.filter((h) => !lines.some((l) => l.bill_head_id === h.id || l.description.trim().toLowerCase() === h.name.toLowerCase())).map((h) => ({ value: String(h.id), label: h.name, right: h.amount ? money(h.amount) : undefined }))}
        onPick={(v) => {
          const h = heads.find((x) => String(x.id) === v);
          if (h) c.setLines([...lines, newLine(h.id, h.name, toMajor(h.amount))]);
        }}
        customLabel={(typed) => (typed ? `Add “${typed}”` : 'Other charge (type it yourself)')}
        onCustom={(typed) => c.setLines([...lines, newLine(null, typed, '')])}
      />
      <UpiSheet open={showQr} onClose={() => setShowQr(false)} amount={c.upiPart} note={`Job ${job.crm_call_id}`} branchId={job.branch_id} />
      <EarlierBills job={job} invoices={c.earlier} open={showEarlier} onClose={() => setShowEarlier(false)} />
    </>
  );
}

function Line({ k, v }: { k: string; v: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <Text style={{ color: colors.onBrand, opacity: 0.8, fontSize: 13 }}>{k}</Text>
      <Text style={{ color: colors.onBrand, opacity: 0.9, fontSize: 13 }}>{v}</Text>
    </View>
  );
}

interface BilledLine { key: string; name: string; total: number }

/** The lines of a bill already made: its own (the office's), or those of the visits on it. */
function billedLines(job: Job, inv: Invoice): BilledLine[] {
  const named = (name: string, q: number) => (q === 1 ? name : `${name} × ${qty(q)}`);
  if (inv.items?.length) return inv.items.map((i) => ({ key: `i${i.id}`, name: named(i.description, i.quantity), total: i.total }));
  return (job.visits ?? []).filter((v) => v.invoice_id === inv.id).flatMap((v): BilledLine[] => {
    const services = (v.charges ?? []).filter((x) => x.type === 'service');
    const labour = v.labour_charge ? [{ key: `l${v.id}`, name: 'Service charge', total: v.labour_charge }] : [];
    return [
      ...(services.length ? services.map((x) => ({ key: `c${x.id}`, name: x.description, total: x.total_price })) : labour),
      ...(v.inventory_usage ?? []).map((u) => ({ key: `u${u.id}`, name: named(u.item?.name ?? 'Spare part', u.quantity), total: u.total_price })),
      ...typedParts(v).map((x) => ({ key: `c${x.id}`, name: named(x.description, x.quantity), total: x.total_price })),
    ];
  });
}

/** What this job was already billed: each bill with its lines, what was paid, and the invoice itself. */
function EarlierBills({ job, invoices, open, onClose }: { job: Job; invoices: Invoice[]; open: boolean; onClose: () => void }) {
  const [opening, setOpening] = useState<number | null>(null);
  const view = async (inv: Invoice) => {
    setOpening(inv.id);
    try {
      await openPdf(`/invoices/${inv.id}/pdf`, `invoice-${inv.invoice_number.replace(/[^\w-]/g, '_')}.pdf`);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setOpening(null);
    }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Previously billed">
      {invoices.map((inv) => (
        <Card key={inv.id} title={inv.invoice_number} right={<Badge text={inv.payment_status} />}>
          <Muted>{[date(inv.generated_at), inv.is_gst ? 'GST bill' : 'Non-GST bill'].join(' · ')}</Muted>
          <View style={{ marginVertical: 8 }}>
            {billedLines(job, inv).map((l) => (
              <Row key={l.key} k={l.name} v={money(l.total)} />
            ))}
          </View>
          <Row k="Total" v={money(inv.total_amount)} strong />
          <Row k="Paid" v={money(inv.paid_amount)} />
          {inv.balance_amount > 0 && <Row k="Unpaid" v={money(inv.balance_amount)} strong vStyle={{ color: colors.amber }} />}
          <Button title="View invoice" size="sm" variant="secondary" icon="document-text-outline" style={{ marginTop: 10 }} loading={opening === inv.id} onPress={() => view(inv)} />
        </Card>
      ))}
    </Sheet>
  );
}
