import { useState } from 'react';
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api, type Envelope } from '@/lib/api';
import { date, METHOD_LABEL, money } from '@/lib/format';
import type { WalletBalance, WalletRow } from '@/lib/types';
import { Text } from '@/components/Text';
import { Badge, Button, Card, Empty, ErrorView, Icon, Loading, Muted, Sheet } from '@/components/ui';
import { colors } from '@/components/theme';

const TITLE: Record<WalletRow['type'], string> = { topup: 'Wallet advance', return: 'Given back to the office', expense: 'Expense' };

/** The office wallet: money from the office only for expenses. Never part of the cash handed over. */
export function WalletCard({ wallet }: { wallet?: WalletBalance | null }) {
  const [open, setOpen] = useState(false);
  if (!wallet) return null;
  return (
    <>
      <Card style={{ backgroundColor: colors.violetSoft }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Icon name="wallet-outline" color={colors.violet} />
          <View style={{ flex: 1, gap: 2 }}>
            <Muted>Office wallet</Muted>
            <Text style={{ fontSize: 20, fontWeight: '800', color: colors.violet }}>{money(wallet.available)}</Text>
            {!!wallet.held && <Muted style={{ fontSize: 12 }}>{money(wallet.held)} more is held for expenses waiting for approval</Muted>}
          </View>
          <Button title="History" size="sm" variant="secondary" onPress={() => setOpen(true)} />
        </View>
        <Muted style={{ fontSize: 12, marginTop: 8 }}>For expenses only. It pays your expenses first and is not part of your cash hand-over.</Muted>
      </Card>
      {open && <WalletHistory onClose={() => setOpen(false)} />}
    </>
  );
}

function WalletHistory({ onClose }: { onClose: () => void }) {
  const q = useQuery({
    queryKey: ['my-wallet'],
    queryFn: () => api.get<Envelope<{ wallet: WalletBalance; entries: (WalletRow & { balance: number })[] }>>('/accounts/wallet').then((r) => r.data),
    staleTime: 0,
  });
  return (
    <Sheet open onClose={onClose} title="Office wallet">
      {q.isPending ? (
        <Loading />
      ) : !q.data ? (
        <ErrorView error={q.error} onRetry={q.refetch} />
      ) : !q.data.entries.length ? (
        <Empty icon="wallet-outline" title="Nothing yet" message="Money the office adds for your expenses shows here." />
      ) : (
        q.data.entries.map((r, i) => (
          <View key={r.key} style={{ flexDirection: 'row', gap: 10, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontWeight: '600', color: colors.text }}>
                {r.type === 'expense' ? (r.category ?? TITLE.expense) : TITLE[r.type]}
                {r.call_id ? ` · ${r.call_id}` : ''}
              </Text>
              <Muted>
                {date(r.date)}
                {r.method ? ` · ${METHOD_LABEL[r.method] ?? r.method}` : ''}
                {r.reference_no ? ` · ${r.reference_no}` : ''}
              </Muted>
              {r.type === 'expense' && r.claim_amount !== r.amount && <Muted style={{ fontSize: 12 }}>Part of a {money(r.claim_amount ?? 0)} expense</Muted>}
              {!!r.note && <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={2}>{r.note}</Text>}
            </View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              <Text style={{ fontWeight: '700', color: r.type === 'topup' ? colors.green : colors.text }}>{r.type === 'topup' ? '+' : '−'} {money(r.amount)}</Text>
              {r.status === 'pending' ? <Badge text="pending" /> : <Muted style={{ fontSize: 12 }}>Balance {money(r.balance)}</Muted>}
            </View>
          </View>
        ))
      )}
    </Sheet>
  );
}

/** "₹270 from wallet, ₹30 from collection": where the money for this expense comes from. Nothing when no wallet pays. */
export function WalletNote({ amount, wallet }: { amount: number; wallet?: number }) {
  if (!wallet) return null;
  const rest = amount - wallet;
  return <Text style={{ color: colors.violet, fontSize: 12, fontWeight: '600' }}>{rest > 0 ? `${money(wallet)} from wallet, ${money(rest)} from collection` : 'Paid from office wallet'}</Text>;
}
