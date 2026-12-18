import { useState } from 'react';
import { Alert, Image, Pressable, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Paginated } from '@/lib/api';
import { useApiMutation } from '@/lib/hooks';
import { date, money } from '@/lib/format';
import { useUploads } from '@/lib/uploads';
import type { ExpenseClaim, WalletBalance } from '@/lib/types';
import { Text } from '@/components/Text';
import { Badge, Button, Card, Empty, ErrorView, Icon, Loading, Muted, Screen } from '@/components/ui';
import { ExpenseForm } from '@/components/ExpenseForm';
import { WalletCard, WalletNote } from '@/components/Wallet';
import { colors } from '@/components/theme';

type ClaimsPage = Paginated<ExpenseClaim> & { meta: { pending_amount: number; month_amount: number; wallet?: WalletBalance | null } };

/** Field expenses: fuel, parking, a part bought locally… sent to the office for approval. */
export default function Expenses() {
  const params = useLocalSearchParams<{ new?: string }>();
  const q = useQuery({ queryKey: ['my-expenses'], queryFn: () => api.get<ClaimsPage>('/my/expenses', { per_page: 50 }) });
  const [adding, setAdding] = useState(params.new === '1');
  const [editing, setEditing] = useState<ExpenseClaim | null>(null);
  const uploads = useUploads().filter((u) => u.kind === 'receipt');
  const qc = useQueryClient();
  const withdraw = useApiMutation((id: number) => api.delete(`/my/expenses/${id}`), {
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-expenses'] });
      qc.invalidateQueries({ queryKey: ['my-cash'] });
    },
  });

  if (q.isPending) return <Loading />;
  if (!q.data) return <ErrorView error={q.error} onRetry={q.refetch} />;
  const claims = q.data.data;

  const confirmWithdraw = (c: ExpenseClaim) =>
    Alert.alert('Delete this expense?', `${c.category?.name} · ${money(c.amount)}\nIt is taken back before the office approves it.`, [
      { text: 'Keep', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => withdraw.mutate(c.id) },
    ]);

  return (
    <>
      <Screen refreshing={q.isRefetching} onRefresh={q.refetch}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Card style={{ flex: 1 }}>
            <Muted>Waiting for approval</Muted>
            <Text style={{ fontSize: 20, fontWeight: '800', color: colors.amber }}>{money(q.data.meta.pending_amount)}</Text>
          </Card>
          <Card style={{ flex: 1 }}>
            <Muted>This month</Muted>
            <Text style={{ fontSize: 20, fontWeight: '800', color: colors.heading }}>{money(q.data.meta.month_amount)}</Text>
          </Card>
        </View>
        <WalletCard wallet={q.data.meta.wallet} />
        <Button title="Add an expense" icon="add-circle-outline" size="lg" onPress={() => setAdding(true)} />

        <Card title="My expenses" padded={false}>
          {!claims.length ? (
            <Empty icon="receipt-outline" title="No expenses yet" message="Add fuel, parking or parts you paid for. The office approves them." />
          ) : (
            claims.map((c, i) => {
              const uploading = uploads.some((u) => u.claimId === c.id);
              // Waiting for approval and not yet in a cash close: the technician can still change or delete it.
              const changeable = c.status === 'pending' && !c.cash_close_id;
              return (
                <View key={c.id} style={{ padding: 14, gap: 10, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                  <Pressable
                    onPress={changeable ? () => setEditing(c) : undefined}
                    onLongPress={changeable ? () => confirmWithdraw(c) : undefined}
                    style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}
                  >
                    {c.receipt_url ? (
                      <Image source={{ uri: c.receipt_url }} style={{ width: 44, height: 44, borderRadius: 8, backgroundColor: colors.border }} />
                    ) : (
                      <View style={{ width: 44, height: 44, borderRadius: 8, backgroundColor: colors.amberSoft, alignItems: 'center', justifyContent: 'center' }}>
                        <Icon name={uploading ? 'cloud-upload-outline' : 'receipt-outline'} color={colors.amber} />
                      </View>
                    )}
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ fontWeight: '600', color: colors.text }}>
                        {c.category?.name}
                        {c.job ? <Text style={{ color: colors.muted, fontWeight: '400' }}> · {c.job.crm_call_id}</Text> : null}
                      </Text>
                      <Muted>
                        {date(c.claim_date)}
                        {uploading ? ' · receipt uploading' : ''}
                      </Muted>
                      {!!c.description && <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={2}>{c.description}</Text>}
                      {c.status !== 'rejected' && <WalletNote amount={c.amount} wallet={c.wallet_amount} />}
                      {c.status === 'rejected' && c.decision_note ? <Text style={{ color: colors.red, fontSize: 12 }}>Rejected: {c.decision_note}</Text> : null}
                      {c.status === 'pending' && !!c.cash_close_id && <Muted style={{ fontSize: 12 }}>In your cash handover: ask the office to change it.</Muted>}
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 4 }}>
                      <Text style={{ fontWeight: '700', color: colors.text }}>{money(c.amount)}</Text>
                      <Badge text={c.status} />
                    </View>
                  </Pressable>
                  {changeable && (
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Button title="Edit" icon="create-outline" size="sm" variant="secondary" style={{ flex: 1 }} onPress={() => setEditing(c)} />
                      <Button title="Delete" icon="trash-outline" size="sm" variant="ghost" style={{ flex: 1 }} loading={withdraw.isPending && withdraw.variables === c.id} onPress={() => confirmWithdraw(c)} />
                    </View>
                  )}
                </View>
              );
            })
          )}
        </Card>
        {claims.some((c) => c.status === 'pending' && !c.cash_close_id) && <Muted style={{ textAlign: 'center' }}>You can edit or delete an expense until the office approves it.</Muted>}
      </Screen>
      {adding && <ExpenseForm wallet={q.data.meta.wallet} onClose={() => setAdding(false)} />}
      {editing && <ExpenseForm claim={editing} wallet={q.data.meta.wallet} onClose={() => setEditing(null)} />}
    </>
  );
}
