import { useState } from 'react';
import { View } from 'react-native';
import { Stack, router } from 'expo-router';
import { Text } from '@/components/Text';
import { openPdf } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { label, METHOD_LABEL, money } from '@/lib/format';
import { openWhatsapp, shareInvoiceOnWhatsapp, shareJobInvoicesOnWhatsapp } from '@/lib/shareInvoice';
import { issuedInvoices, type Job } from '@/lib/types';
import { toast } from '@/components/toast';
import { closedVisitHeader } from '@/components/HomeArrow';
import { Button, Card, Icon, Row, Screen } from '@/components/ui';
import { colors } from '@/components/theme';
import type { Done } from './useCloseVisit';

/** After closing the visit: what was billed and collected, the invoice, and the invoice on WhatsApp for the customer. */
export function Completed({ job, result }: { job: Job; result: Done }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState<'pdf' | 'whatsapp' | 'all' | null>(null);
  // A visit that left the job open and billed nothing: the office's invoice still waits for the next one.
  const inv = result.invoice?.is_prebill || !result.invoice?.total_amount ? null : result.invoice;
  const finished = result.status === 'completed';
  // Billed before on this job: the customer may want everything in one file.
  const bills = inv ? 1 + issuedInvoices(job).filter((i) => i.id !== inv.id).length : 0;
  const balance = inv?.balance_amount ?? 0;
  // What was collected can also settle earlier bills, so this bill's own share is shown apart.
  const collected = result.payments.reduce((a, p) => a + p.amount, 0);
  const onEarlier = result.payments.filter((p) => inv && p.invoice_id !== undefined && p.invoice_id !== inv.id).reduce((a, p) => a + p.amount, 0);
  const byMethod = result.payments.reduce<Record<string, number>>((all, p) => ({ ...all, [p.method]: (all[p.method] ?? 0) + p.amount }), {});
  const methods = Object.entries(byMethod);
  const mode = methods.length
    ? methods.map(([m, a]) => `${METHOD_LABEL[m] ?? label(m)}${methods.length > 1 ? ` ${money(a)}` : ''}`).join(' + ')
    : result.method ? METHOD_LABEL[result.method] ?? label(result.method) : null;
  const subtitle = !finished
    ? result.status === 'cancelled'
      ? 'The office decides. The job stays open until they do.'
      : 'The job stays with you. Ask the office to approve the next visit from the job screen.'
    : !inv
      ? 'Nothing to bill on this visit.'
      : balance <= 0
        ? 'Payment received and the invoice is ready.'
        : `The invoice is ready. ${money(balance)} is still to be paid.`;

  const run = async (what: 'pdf' | 'whatsapp' | 'all', fn: () => Promise<void>) => {
    setBusy(what);
    try {
      await fn();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const share = () =>
    run('whatsapp', async () => {
      if (inv) return shareInvoiceOnWhatsapp(inv.id);
      const digits = (job.customer?.phone ?? '').replace(/\D/g, '');
      const company = user?.tenant?.name;
      const text = [`Dear ${job.customer?.name ?? 'customer'},`, `Your service job ${job.crm_call_id} is complete. There is nothing to pay.`, `Thank you${company ? `, ${company}` : ''}.`].join('\n');
      await openWhatsapp(digits.length === 10 ? `91${digits}` : digits || null, text);
    });

  const tone = finished ? { fg: colors.green, bg: colors.greenSoft, icon: 'checkmark' as const } : result.status === 'cancelled' ? { fg: colors.red, bg: colors.redSoft, icon: 'hourglass-outline' as const } : { fg: colors.amber, bg: colors.amberSoft, icon: 'time-outline' as const };

  return (
    <>
      <Stack.Screen options={{ ...closedVisitHeader, title: job.crm_call_id, gestureEnabled: false }} />
      <Screen>
        <View style={{ alignItems: 'center', gap: 10, paddingTop: 12, paddingBottom: 4 }}>
          <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: tone.bg, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={tone.icon} size={44} color={tone.fg} />
          </View>
          <Text style={{ fontSize: 24, fontWeight: '800', color: colors.heading, textAlign: 'center' }}>
            {finished ? 'Job completed' : result.status === 'cancelled' ? 'Cancellation sent' : `Saved as ${label(result.status).toLowerCase()}`}
          </Text>
          <Text style={{ color: colors.muted, textAlign: 'center', fontSize: 15, paddingHorizontal: 12 }}>{subtitle}</Text>
        </View>

        <Card>
          <Row k="Job" v={job.crm_call_id} strong />
          <Row k="Customer" v={job.customer?.name ?? '—'} />
          {inv && (
            <>
              <Row k="Invoice" v={<Text selectable style={{ color: colors.brand, fontWeight: '700', fontSize: 14 }}>{inv.invoice_number}</Text>} />
              <Row k="Bill total" v={money(inv.total_amount)} strong />
              <Row k="Paid on this bill" v={money(inv.paid_amount)} vStyle={{ color: colors.green }} />
              {balance > 0 && <Row k="Still to pay" v={money(balance)} strong vStyle={{ color: colors.amber }} />}
            </>
          )}
          {collected > 0 && (
            <>
              <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 6 }} />
              <Row k="Collected now" v={money(collected)} strong />
              {onEarlier > 0 && <Row k="Of which for earlier bills" v={money(onEarlier)} />}
            </>
          )}
          {!!mode && <Row k="Paid by" v={mode} />}
        </Card>

        {(inv || (finished && !!job.customer?.phone)) && <Button title={inv ? 'Send invoice on WhatsApp' : 'Message on WhatsApp'} size="lg" icon="logo-whatsapp" loading={busy === 'whatsapp'} onPress={share} />}
        {inv && (
          <Button
            title="View invoice"
            size="lg"
            variant="secondary"
            icon="eye-outline"
            loading={busy === 'pdf'}
            onPress={() => run('pdf', () => openPdf(`/invoices/${inv.id}/pdf`, `invoice-${inv.invoice_number.replace(/[^\w-]/g, '_')}.pdf`))}
          />
        )}
        {bills > 1 && <Button title={`Send all ${bills} invoices in one PDF`} size="lg" variant="secondary" icon="documents-outline" loading={busy === 'all'} onPress={() => run('all', () => shareJobInvoicesOnWhatsapp(job.id))} />}
        <Button title="Back to jobs" size="lg" variant="ghost" onPress={() => router.dismissTo('/jobs')} />
      </Screen>
    </>
  );
}
