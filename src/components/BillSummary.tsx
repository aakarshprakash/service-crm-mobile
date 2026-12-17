import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { openPdf } from '@/lib/api';
import { dateTime, label, METHOD_LABEL, money, qty } from '@/lib/format';
import { shareInvoiceOnWhatsapp, shareJobInvoicesOnWhatsapp } from '@/lib/shareInvoice';
import { issuedInvoices, type Invoice, type Job } from '@/lib/types';
import { toast } from '@/components/toast';
import { Button, Fold, Muted, Row } from '@/components/ui';
import { colors } from '@/components/theme';

/** A job billed more than once: what the bills come to, and all of them in one PDF. */
export function AllBills({ job }: { job: Job }) {
  const [busy, setBusy] = useState<'pdf' | 'whatsapp' | null>(null);
  const bills = issuedInvoices(job);
  if (bills.length < 2) return null;
  const sum = (pick: (i: Invoice) => number) => bills.reduce((a, i) => a + pick(i), 0);
  const due = sum((i) => i.balance_amount);
  const run = async (what: 'pdf' | 'whatsapp', fn: () => Promise<unknown>) => {
    setBusy(what);
    try {
      await fn();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  return (
    <Fold title={`All ${bills.length} bills together`} right={money(sum((i) => i.total_amount))} detail={due > 0 ? `${money(due)} still to pay` : 'Fully paid'} detailColor={due > 0 ? colors.red : colors.green}>
      <Row k="Paid" v={money(sum((i) => i.paid_amount))} />
      <Row k="Balance" v={money(due)} strong vStyle={due > 0 ? { color: colors.red } : undefined} />
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
        <Button title="One PDF" variant="secondary" size="sm" icon="documents-outline" style={{ flex: 1 }} loading={busy === 'pdf'} onPress={() => run('pdf', () => openPdf(`/jobs/${job.id}/invoices/pdf`, `invoices-${job.crm_call_id}.pdf`))} />
        <Button title="WhatsApp" variant="secondary" size="sm" icon="logo-whatsapp" style={{ flex: 1 }} loading={busy === 'whatsapp'} onPress={() => run('whatsapp', () => shareJobInvoicesOnWhatsapp(job.id))} />
      </View>
    </Fold>
  );
}

/** The job's bill on one line: its total and whether it's paid. Tapped: the tax split, what was collected, and the invoice itself. */
export function BillSummary({ invoice: inv, children }: { invoice: Invoice; children?: ReactNode }) {
  const [busy, setBusy] = useState<'pdf' | 'whatsapp' | null>(null);
  const run = async (what: 'pdf' | 'whatsapp', fn: () => Promise<unknown>) => {
    setBusy(what);
    try {
      await fn();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const view = () => run('pdf', () => openPdf(`/invoices/${inv.id}/pdf`, `invoice-${inv.invoice_number.replace(/[^\w-]/g, '_')}.pdf`));
  return (
    <Fold
      title={inv.is_prebill ? 'Bill prepared by the office' : `Bill ${inv.invoice_number}`}
      right={money(inv.total_amount)}
      detail={inv.is_prebill ? 'Not collected yet' : inv.balance_amount > 0 ? `${money(inv.balance_amount)} still to pay` : 'Fully paid'}
      detailColor={inv.is_prebill ? undefined : inv.balance_amount > 0 ? colors.red : colors.green}
      always={children}
    >
      <Row k="Invoice" v={inv.invoice_number} />
      <Row k="Bill type" v={inv.is_gst ? 'GST bill' : 'Non-GST bill'} />
      {!!inv.is_prebill && inv.items?.map((i) => <Row key={i.id} k={i.quantity === 1 ? i.description : `${i.description} × ${qty(i.quantity)}`} v={money(i.total)} />)}
      {!!inv.is_gst && (
        <>
          <Row k="Taxable value" v={money(inv.taxable_amount)} />
          {!!inv.cgst_amount && <Row k="CGST" v={money(inv.cgst_amount)} />}
          {!!inv.sgst_amount && <Row k="SGST" v={money(inv.sgst_amount)} />}
          {!!inv.igst_amount && <Row k="IGST" v={money(inv.igst_amount)} />}
        </>
      )}
      <Row k="Total" v={money(inv.total_amount)} strong />
      <Row k="Paid" v={money(inv.paid_amount)} />
      <Row k="Balance" v={money(inv.balance_amount)} strong vStyle={inv.balance_amount > 0 ? { color: colors.red } : undefined} />
      {!!inv.payments?.length && (
        <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border, gap: 6 }}>
          <Text style={{ fontWeight: '700', color: colors.text, fontSize: 13 }}>Collected on this bill</Text>
          {inv.payments.map((p) => (
            <View key={p.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
              <Muted style={{ flex: 1 }}>
                {METHOD_LABEL[p.method] ?? label(p.method)}
                {p.receipt_number ? ` · ${p.receipt_number}` : ''}
                {p.paid_at ? ` · ${dateTime(p.paid_at)}` : ''}
              </Muted>
              <Text style={{ fontWeight: '600', color: colors.text }}>{money(p.amount)}</Text>
            </View>
          ))}
        </View>
      )}
      <View style={{ gap: 8, marginTop: 12 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button title="View invoice" variant="secondary" size="sm" icon="document-text-outline" style={{ flex: 1 }} loading={busy === 'pdf'} onPress={view} />
          <Button title="WhatsApp" variant="secondary" size="sm" icon="logo-whatsapp" style={{ flex: 1 }} loading={busy === 'whatsapp'} onPress={() => run('whatsapp', () => shareInvoiceOnWhatsapp(inv.id))} />
        </View>
      </View>
    </Fold>
  );
}
