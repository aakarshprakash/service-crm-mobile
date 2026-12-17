import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { fieldError, useApiMutation } from '@/lib/hooks';
import { date, money, monthName, toMinor } from '@/lib/format';
import type { SalaryAdvance } from '@/lib/types';
import { Text } from '@/components/Text';
import { Badge, Button, Card, Field, Input, Loading, Muted, Sheet } from '@/components/ui';
import { colors } from '@/components/theme';

const STATUS: Record<SalaryAdvance['status'], { text: string; tone: string }> = {
  requested: { text: 'Waiting', tone: 'pending' },
  approved: { text: 'Approved', tone: 'verified' },
  paid: { text: 'Paid to you', tone: 'open' },
  closed: { text: 'Settled', tone: 'completed' },
  rejected: { text: 'Rejected', tone: 'rejected' },
  cancelled: { text: 'Cancelled', tone: 'cancelled' },
};
const MONTHS = [1, 2, 3, 4, 6, 12];
const MIN = 10000;

interface Mine { data: SalaryAdvance[]; meta: { outstanding: number; max_months: number; can_request: boolean } }

/** Ask for part of the salary before payday, and see what is still to come off the next ones. */
export function MyAdvances() {
  const q = useQuery({ queryKey: ['my-advances'], queryFn: () => api.get<Mine>('/my/salary-advances') });
  const [asking, setAsking] = useState(false);
  const cancel = useApiMutation((id: number) => api.post(`/my/salary-advances/${id}/cancel`), { invalidate: [['my-advances']], success: 'Request cancelled.' });
  const confirmCancel = (a: SalaryAdvance) =>
    Alert.alert('Cancel this request?', `${money(a.requested_amount)} for “${a.reason}”.`, [{ text: 'Keep it', style: 'cancel' }, { text: 'Cancel request', style: 'destructive', onPress: () => cancel.mutate(a.id) }]);
  const d = q.data;
  return (
    <Card title="Salary advance" right={d?.meta.can_request ? <Button title="Ask" size="sm" icon="add" onPress={() => setAsking(true)} /> : undefined}>
      {!d ? (
        q.error ? <Muted>{q.error.message}</Muted> : <Loading />
      ) : (
        <View style={{ gap: 12 }}>
          {d.meta.outstanding > 0 && (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, backgroundColor: colors.bg, borderRadius: 10, padding: 12 }}>
              <Muted style={{ flex: 1 }}>Still to come off your salary</Muted>
              <Text style={{ fontSize: 18, fontWeight: '700', color: colors.text }}>{money(d.meta.outstanding)}</Text>
            </View>
          )}
          {!d.data.length && <Muted>Need part of your salary before payday? Ask here. The office decides, and it comes off your next salaries.</Muted>}
          {d.data.slice(0, 6).map((a, i) => (
            <View key={a.id} style={{ flexDirection: 'row', gap: 10, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, paddingTop: i ? 12 : 0 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontWeight: '700', fontSize: 16, color: colors.text }}>{money(a.amount || a.requested_amount)}</Text>
                <Muted style={{ fontSize: 13 }}>
                  {date(a.created_at)}
                  {a.reason ? ` · ${a.reason}` : ''}
                </Muted>
                {a.amount > 0 && a.amount !== a.requested_amount && <Muted style={{ fontSize: 13 }}>You asked for {money(a.requested_amount)}</Muted>}
                {(a.status === 'approved' || a.status === 'paid') && !!a.recover_from && (
                  <Muted style={{ fontSize: 13 }}>
                    {money(a.monthly_amount)} a month from {monthName(a.recover_from)}
                  </Muted>
                )}
                {a.status === 'paid' && a.recovered > 0 && <Muted style={{ fontSize: 13 }}>{money(a.outstanding)} left</Muted>}
                {!!a.decision_note && <Muted style={{ fontSize: 13 }}>“{a.decision_note}”</Muted>}
              </View>
              <View style={{ alignItems: 'flex-end', gap: 6 }}>
                <Badge text={STATUS[a.status].text} tone={STATUS[a.status].tone} />
                {a.status === 'requested' && (
                  <Pressable accessibilityRole="button" onPress={() => confirmCancel(a)} disabled={cancel.isPending} hitSlop={10}>
                    <Text style={{ color: colors.red, fontSize: 13, fontWeight: '600' }}>Cancel</Text>
                  </Pressable>
                )}
              </View>
            </View>
          ))}
        </View>
      )}
      {asking && <AskAdvance onClose={() => setAsking(false)} />}
    </Card>
  );
}

function AskAdvance({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({ amount: '', months: 1, reason: '' });
  const [tried, setTried] = useState(false);
  const amount = toMinor(form.amount);
  const m = useApiMutation(() => api.post('/my/salary-advances', { amount, months: form.months, reason: form.reason.trim() }), { invalidate: [['my-advances']], toastValidation: false, onSuccess: onClose });
  const errors = {
    amount: amount < MIN ? `Enter an amount of at least ${money(MIN)}.` : undefined,
    reason: form.reason.trim().length < 3 ? 'Say what it is for.' : undefined,
  };
  const e = (n: 'amount' | 'reason') => (tried ? errors[n] : undefined) ?? fieldError(m.error, n);
  const send = () => {
    setTried(true);
    if (!errors.amount && !errors.reason) m.mutate(undefined);
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title="Ask for a salary advance"
      footer={
        <>
          <Button title="Cancel" variant="secondary" style={{ flex: 1 }} onPress={onClose} />
          <Button title="Send request" style={{ flex: 1 }} loading={m.isPending} onPress={send} />
        </>
      }
    >
      <Field label="How much do you need?" required error={e('amount')}>
        <Input value={form.amount} keyboardType="decimal-pad" placeholder="0" accessibilityLabel="Amount" invalid={!!e('amount')} style={{ height: 56, fontSize: 24 }} onChangeText={(v) => setForm({ ...form, amount: v.replace(/[^\d.]/g, '') })} />
      </Field>
      <Field label="Take it back from" error={fieldError(m.error, 'months')}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {MONTHS.map((n) => {
            const on = form.months === n;
            return (
              <Pressable
                key={n}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => setForm({ ...form, months: n })}
                style={{ borderWidth: 1, borderColor: on ? colors.brand : colors.border, backgroundColor: on ? colors.brandSoft : colors.card, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 }}
              >
                <Text style={{ color: on ? colors.brand : colors.text, fontWeight: '600' }}>{n === 1 ? 'Next salary' : `${n} salaries`}</Text>
              </Pressable>
            );
          })}
        </View>
      </Field>
      {amount > 0 && <Muted>About {money(Math.min(amount, Math.ceil(amount / form.months / 100) * 100))} comes off {form.months === 1 ? 'your next salary' : 'each salary'}.</Muted>}
      <Field label="What is it for?" required error={e('reason')}>
        <Input multiline maxLength={500} value={form.reason} invalid={!!e('reason')} onChangeText={(v) => setForm({ ...form, reason: v })} />
      </Field>
      <Muted>The office can approve a different amount. You get a notification when it is decided.</Muted>
    </Sheet>
  );
}
