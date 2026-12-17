import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { api, type Envelope, type Paginated } from '@/lib/api';
import { fieldError, useApiMutation } from '@/lib/hooks';
import { date, METHOD_LABEL, money, time, toMajor, toMinor, today } from '@/lib/format';
import type { CashSummary } from '@/lib/types';
import { toast } from '@/components/toast';
import { Badge, Banner, Button, Card, ErrorView, Field, Icon, Input, ListRow, Loading, Muted, Row, Screen, Sheet } from '@/components/ui';
import { CountCash } from '@/components/CountCash';
import { WalletCard, WalletNote } from '@/components/Wallet';
import { colors, radius } from '@/components/theme';

interface CashCloseRow { id: number; close_date: string; expected_in_hand: number; amount_confirmed: number; status: string }

const CLOSES_SHOWN = 5;

/** The day's hand-over: what to give the office (or what it owes you), how that adds up, and confirming it. */
export default function Cash() {
  const [day, setDay] = useState(today());
  const q = useQuery({ queryKey: ['my-cash', day], queryFn: () => api.get<Envelope<CashSummary>>('/accounts/cash-summary', { date: day }).then((r) => r.data) });
  const [allCloses, setAllCloses] = useState(false);
  const history = useInfiniteQuery({
    // Not just 'my-closes': phones still hold that list saved in its old, unpaged shape.
    queryKey: ['my-closes', 'pages'],
    queryFn: ({ pageParam }) => api.get<Paginated<CashCloseRow>>('/accounts/cash-close', { page: pageParam, per_page: 10 }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta.current_page < last.meta.last_page ? last.meta.current_page + 1 : undefined),
  });
  const closes = history.data?.pages.flatMap((p) => p.data) ?? [];
  const closesTotal = history.data?.pages[0]?.meta.total ?? closes.length;

  if (q.isPending) return <Loading />;
  if (!q.data) return <ErrorView error={q.error} onRetry={q.refetch} />;
  const s = q.data;
  const first = s.pending_dates[0];

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => { q.refetch(); history.refetch(); }}>
      {!!first && first !== day && (
        <Banner tone="warn" icon="alert-circle-outline" title={s.pending_dates.length > 1 ? 'Earlier days are still open' : `${date(first)} is still open`} message={s.pending_dates.length > 1 ? `${s.pending_dates.map(date).join(', ')}. Start with the oldest.` : 'Hand that day over first.'}>
          <Button title={`Open ${date(first)}`} variant="secondary" size="sm" onPress={() => setDay(first)} />
        </Banner>
      )}
      {day !== today() && (
        <Pressable onPress={() => setDay(today())} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name="arrow-back" size={18} color={colors.brand} />
          <Text style={{ color: colors.brand, fontWeight: '600' }}>Back to today</Text>
        </Pressable>
      )}

      {/* Keyed by day, so an amount typed for one day is never sent for another. */}
      <HandOver key={day} s={s} day={day} />

      <WalletCard wallet={s.wallet?.now} />

      <Card padded={false}>
        <ListRow first icon="add-circle-outline" title="Add an expense" detail="Fuel, parking, parts bought locally" tone={colors.amber} onPress={() => router.push('/expenses?new=1')} />
        <ListRow icon="receipt-outline" title="My expenses" detail={s.expense_claims?.length ? `${s.expense_claims.length} in this hand-over` : 'See what was approved'} onPress={() => router.push('/expenses')} />
      </Card>

      {s.payments.length > 0 && (
        <Card title={day === today() ? 'Collected today' : `Collected on ${date(day)}`} right={<Text style={{ fontWeight: '800', color: colors.text }}>{money(s.payments.reduce((a, p) => a + p.amount, 0))}</Text>} padded={false}>
          {s.payments.map((p, i) => (
            <View key={p.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: 14, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '600' }}>{p.customer ?? '—'}</Text>
                <Muted>{[p.call_id && `Job ${p.call_id}`, p.receipt_number, time(p.paid_at)].filter(Boolean).join(' · ')}</Muted>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 2 }}>
                <Text style={{ fontWeight: '600', color: colors.text }}>{money(p.amount)}</Text>
                <Muted style={{ fontSize: 12 }}>{METHOD_LABEL[p.method] ?? p.method}</Muted>
              </View>
            </View>
          ))}
        </Card>
      )}

      {!!s.expense_claims?.length && (
        <Card title="Expenses in this hand-over" padded={false}>
          {s.expense_claims.map((c, i) => (
            <View key={c.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: 14, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '600' }}>{c.category ?? 'Expense'}{c.call_id ? ` · ${c.call_id}` : ''}</Text>
                <Muted>{[date(c.claim_date), c.description].filter(Boolean).join(' · ')}</Muted>
                <WalletNote amount={c.claim_amount ?? c.amount} wallet={c.wallet_amount} />
              </View>
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <Text style={{ fontWeight: '600', color: colors.text }}>{money(c.amount)}</Text>
                <Badge text={c.status} />
              </View>
            </View>
          ))}
        </Card>
      )}

      {!!closes.length && (
        <Card title="Earlier hand-overs" padded={false}>
          {(allCloses ? closes : closes.slice(0, CLOSES_SHOWN)).map((c, i) => {
            const difference = c.amount_confirmed - Math.max(0, c.expected_in_hand);
            return (
              <View key={c.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: 14, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '600' }}>{date(c.close_date)}</Text>
                  <Muted>You gave {money(c.amount_confirmed)}</Muted>
                  {difference !== 0 && <Text style={{ color: colors.amber, fontSize: 12, fontWeight: '600' }}>{money(Math.abs(difference))} {difference < 0 ? 'less' : 'more'} than expected</Text>}
                </View>
                <Badge text={c.status} />
              </View>
            );
          })}
          {closesTotal > CLOSES_SHOWN && (
            <View style={{ gap: 8, padding: 14, borderTopWidth: 1, borderTopColor: colors.border }}>
              {!allCloses ? (
                <Button title={`Show all ${closesTotal}`} icon="chevron-down" variant="secondary" size="sm" onPress={() => setAllCloses(true)} />
              ) : (
                <>
                  {history.hasNextPage && <Button title={`Show more (${closesTotal - closes.length} left)`} icon="chevron-down" variant="secondary" size="sm" loading={history.isFetchingNextPage} onPress={() => history.fetchNextPage()} />}
                  <Button title="Show less" icon="chevron-up" variant="ghost" size="sm" onPress={() => setAllCloses(false)} />
                </>
              )}
            </View>
          )}
        </Card>
      )}
    </Screen>
  );
}

function HandOver({ s, day }: { s: CashSummary; day: string }) {
  // What they typed; until then, the amount due.
  const [typed, setTyped] = useState<string | null>(null);
  const [remarks, setRemarks] = useState('');
  const [local, setLocal] = useState<Record<string, string>>({});
  const [counting, setCounting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // Below zero the office owes you: there is nothing to hand over.
  const due = Math.max(0, s.expected_in_hand);
  const owed = Math.max(0, -s.expected_in_hand);
  const declared = typed ?? (toMajor(due) || '0');
  const giving = toMinor(declared);
  const difference = giving - due;
  // Nothing carried, collected (any method), spent or given: there is no handover for this day.
  const nothing = !s.opening_balance && !s.payments.length && !s.expense_claims?.length && !s.advances && !s.expenses;
  const submit = useApiMutation(() => api.post('/accounts/cash-close', { date: day, amount_confirmed: giving, remarks: difference ? remarks.trim() : null }), {
    invalidate: [['my-cash'], ['my-closes'], ['tech-dashboard']],
    success: 'Hand-over sent to the office',
    toastValidation: true,
  });
  const error = (n: string) => local[n] || fieldError(submit.error, n);
  const check = () => {
    const problems: Record<string, string> = {};
    if (!declared.trim()) problems.amount_confirmed = 'Enter the amount you are handing over. Enter 0 if nothing.';
    else if (difference && !remarks.trim()) problems.remarks = 'Write why the amount is different.';
    setLocal(problems);
    const first = Object.values(problems)[0];
    if (first) toast.error(first);
    else setConfirming(true);
  };

  if (nothing && !s.close) {
    return (
      <Card>
        <View style={{ alignItems: 'center', gap: 6, paddingVertical: 10 }}>
          <Icon name="checkmark-done-circle-outline" size={36} color={colors.green} />
          <Text style={{ fontWeight: '700', fontSize: 16, color: colors.text }}>Nothing to hand over for {day === today() ? 'today' : date(day)}</Text>
          <Muted style={{ textAlign: 'center' }}>Nothing collected or spent from your cash, and nothing carried forward.</Muted>
        </View>
      </Card>
    );
  }

  return (
    <>
      <View style={{ backgroundColor: colors.navy, borderRadius: radius.lg, padding: 18, gap: 4 }}>
        <Text style={{ color: colors.onBrand, opacity: 0.8, fontWeight: '600' }}>
          {s.close ? 'Handed over' : owed ? 'The office owes you' : 'To hand over'} · {day === today() ? 'today' : date(day)}
        </Text>
        <Text style={{ color: colors.onBrand, fontSize: 32, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{money(s.close ? s.close.amount_confirmed : owed || due)}</Text>
        {s.close ? (
          <View style={{ marginTop: 4 }}><Badge text={s.close.status} /></View>
        ) : (
          !!s.cheque && <Text style={{ color: colors.onBrand, opacity: 0.85 }}>Including cheques of {money(s.cheque)}</Text>
        )}
      </View>

      {!!s.close && !!s.after_close && <Banner tone="info" icon="cash-outline" title={`You collected ${money(s.after_close)} after handing over`} message="Keep it with you. It goes on your next hand-over." />}

      <Card title="How it adds up">
        {!!s.opening_balance && <Row k={s.opening_balance < 0 ? 'Owed to you from earlier' : 'Carried from earlier'} v={money(s.opening_balance)} />}
        <Row k="Cash collected" v={`+ ${money(s.cash)}`} />
        {!!s.cheque && <Row k="Cheques collected" v={`+ ${money(s.cheque)}`} />}
        {!!s.advances && <Row k="Paid to you by the office" v={`+ ${money(s.advances)}`} />}
        {!!s.expenses && <Row k="Expenses from your cash" v={`− ${money(s.expenses)}`} vStyle={{ color: colors.red }} />}
        <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 6 }} />
        {owed ? <Row k="The office owes you" v={money(owed)} strong vStyle={{ color: colors.amber }} /> : <Row k="To hand over" v={money(due)} strong />}
        {!!s.digital && <Muted style={{ marginTop: 6 }}>{money(s.digital)} came by UPI or bank, straight to the company. You don’t hand that over.</Muted>}
      </Card>

      {!s.close && (
        <Card title="Hand it over">
          <View style={{ gap: 12 }}>
            {!!owed && <Banner tone="info" icon="information-circle-outline" title={`You spent ${money(owed)} more than you held`} message="Send 0. The office pays you, or it comes off your next hand-over." />}
            <Field label="Amount you are handing over" required error={error('amount_confirmed')}>
              <Input value={declared} selectTextOnFocus keyboardType="decimal-pad" invalid={!!error('amount_confirmed')} style={{ height: 54, fontSize: 22 }} onChangeText={(v) => { setTyped(v.replace(/[^\d.]/g, '')); setLocal({}); }} />
            </Field>
            {!owed && <Button title="Count the notes" variant="secondary" size="sm" icon="calculator-outline" onPress={() => setCounting(true)} />}
            {difference !== 0 && (
              <>
                <Banner tone="warn" icon="alert-circle-outline" title={`${money(Math.abs(difference))} ${difference < 0 ? 'less' : 'more'} than expected`} message="The office will see this and check it with you." />
                <Field label="Why is it different?" required error={error('remarks')}>
                  <Input multiline maxLength={500} value={remarks} invalid={!!error('remarks')} onChangeText={(v) => { setRemarks(v); setLocal({}); }} placeholder="e.g. Customer still owes me the change" />
                </Field>
              </>
            )}
            {!!error('date') && <Text style={{ color: colors.red }}>{error('date')}</Text>}
            <Button title="Review hand-over" size="lg" icon="arrow-forward" onPress={check} />
          </View>
        </Card>
      )}

      <CountCash open={counting} onClose={() => setCounting(false)} cheques={s.cheque} onUse={(total) => setTyped(toMajor(total) || '0')} />
      <Sheet
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`Hand over for ${day === today() ? 'today' : date(day)}`}
        footer={
          <>
            <Button title="Go back" variant="secondary" style={{ flex: 1 }} disabled={submit.isPending} onPress={() => setConfirming(false)} />
            <Button title="Confirm" style={{ flex: 2 }} icon="checkmark" loading={submit.isPending} onPress={() => submit.mutate(undefined, { onSettled: () => setConfirming(false) })} />
          </>
        }
      >
        <View>
          <Row k="You are handing over" v={money(giving)} strong />
          <Row k="Expected" v={money(due)} />
          {difference !== 0 && <Row k="Difference" v={`${difference < 0 ? '−' : '+'} ${money(Math.abs(difference))}`} strong vStyle={{ color: colors.amber }} />}
          {difference !== 0 && <Row k="Reason" v={remarks.trim()} />}
        </View>
        <Muted>After this, today’s collections and expenses are locked. The office counts the money and confirms it.</Muted>
      </Sheet>
    </>
  );
}
