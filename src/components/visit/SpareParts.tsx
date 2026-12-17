import { useEffect, useState } from 'react';
import { Alert, Keyboard, Pressable, Switch, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Text } from '@/components/Text';
import { api, type Paginated } from '@/lib/api';
import { date, money, qty, toMajor, toMinor } from '@/lib/format';
import { fieldError, useApiMutation, useMyParts } from '@/lib/hooks';
import type { InventoryItem, Job, Visit, VisitCharge } from '@/lib/types';
import { BottomBar, Button, Card, Empty, Field, Icon, Input, Loading, Muted, Screen, Sheet, Stepper } from '@/components/ui';
import { colors } from '@/components/theme';

export const typedParts = (v: Visit) => (v.charges ?? []).filter((c) => c.type === 'part');
export const partsTotal = (v: Visit) => (v.inventory_usage ?? []).reduce((a, u) => a + u.total_price, 0) + typedParts(v).reduce((a, c) => a + c.total_price, 0);
export const partsCount = (v: Visit) => (v.inventory_usage?.length ?? 0) + typedParts(v).length;

/** The spare parts on this visit's bill: from stock (the technician's own, or the branch's) or typed in by name. */
export function SparePartsStep({ job, visit, onNext }: { job: Job; visit: Visit; onNext: () => void }) {
  const qc = useQueryClient();
  const [picking, setPicking] = useState(false);
  const [typing, setTyping] = useState<VisitCharge | 'new' | null>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['visit', String(visit.id)] });
    qc.invalidateQueries({ queryKey: ['my-parts'] });
  };
  const removeStock = useApiMutation((id: number) => api.delete(`/visits/${visit.id}/spares/${id}`), { onSuccess: refresh });
  const removeTyped = useApiMutation((id: number) => api.delete(`/visits/${visit.id}/parts/${id}`), { onSuccess: refresh });
  const confirmRemove = (name: string, run: () => void) =>
    Alert.alert('Remove this part?', name, [{ text: 'Keep', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: run }]);

  const stock = visit.inventory_usage ?? [];
  const typed = typedParts(visit);

  return (
    <>
      <Screen onRefresh={refresh}>
        <Card title="Spare parts on this visit" right={<Text style={{ fontWeight: '800', color: colors.text }}>{money(partsTotal(visit))}</Text>} padded={false}>
          {!stock.length && !typed.length ? (
            <Empty icon="cube-outline" title="No spare parts added" message="Used a part? Add it below and it goes on the customer’s bill. If not, tap Next." />
          ) : (
            <>
              {typed.map((c, i) => {
                const unpriced = !c.unit_price && !c.under_warranty;
                return (
                  <View key={`t${c.id}`} style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                    <Pressable onPress={() => setTyping(c)} accessibilityRole="button" accessibilityLabel={`Edit ${c.description}`} style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, paddingRight: 4, backgroundColor: pressed ? colors.bg : 'transparent' })}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={{ fontWeight: '600', color: colors.text }}>{c.description}</Text>
                        <Muted>
                          {qty(c.quantity)} × {money(c.unit_price)}
                          {c.job_part_id ? ' · ordered for this job' : ''}
                        </Muted>
                        {c.under_warranty && <Text style={{ color: colors.green, fontSize: 12, fontWeight: '600' }}>Under warranty</Text>}
                        {unpriced && <Text style={{ color: colors.amber, fontSize: 12, fontWeight: '600' }}>No price yet. Tap to enter it.</Text>}
                      </View>
                      <Text style={{ fontWeight: '600', color: colors.text }}>{money(c.total_price)}</Text>
                      <Icon name="create-outline" size={18} color={colors.brand} />
                    </Pressable>
                    <Trash label={`Remove ${c.description}`} onPress={() => confirmRemove(c.description, () => removeTyped.mutate(c.id))} />
                  </View>
                );
              })}
              {stock.map((u, i) => (
                <View key={`s${u.id}`} style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: i || typed.length ? 1 : 0, borderTopColor: colors.border }}>
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, paddingRight: 4 }}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ fontWeight: '600', color: colors.text }}>{u.item?.name}</Text>
                      <Muted>
                        {qty(u.quantity)} {u.item?.unit_of_measure} × {money(u.unit_price)} · {u.from_technician_stock ? 'your stock' : 'branch stock'}
                      </Muted>
                    </View>
                    <Text style={{ fontWeight: '600', color: colors.text }}>{money(u.total_price)}</Text>
                  </View>
                  <Trash label={`Remove ${u.item?.name}`} onPress={() => confirmRemove(`${u.item?.name} goes back to stock.`, () => removeStock.mutate(u.id))} />
                </View>
              ))}
            </>
          )}
          <View style={{ gap: 10, padding: 14, borderTopWidth: 1, borderTopColor: colors.border }}>
            <AddPart title="Add part from stock" hint="Parts you carry, or from the branch" onPress={() => setPicking(true)} />
            <AddPart title="Add other part" hint="Not in stock? Write its name and price" onPress={() => setTyping('new')} />
          </View>
        </Card>
        <EarlierParts job={job} exceptVisitId={visit.id} />
      </Screen>
      <BottomBar>
        <Button title="Next: Work done" size="lg" icon="arrow-forward" style={{ flex: 1 }} onPress={onNext} />
      </BottomBar>
      {picking && <StockSheet visit={visit} onClose={() => setPicking(false)} onAdded={refresh} />}
      {typing && <TypedPartSheet visit={visit} part={typing === 'new' ? null : typing} onClose={() => setTyping(null)} onSaved={refresh} />}
    </>
  );
}

/** One way to add a part: says what it does and when to use it. */
function AddPart({ title, hint, onPress }: { title: string; hint: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} accessibilityHint={hint} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.brand, backgroundColor: colors.brandSoft, opacity: pressed ? 0.6 : 1 })}>
      <Icon name="add-circle" size={28} color={colors.brand} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '700', fontSize: 16, color: colors.brand }}>{title}</Text>
        <Text style={{ fontSize: 13, color: colors.textSoft }}>{hint}</Text>
      </View>
    </Pressable>
  );
}

function Trash({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => ({ width: 46, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}>
      <Icon name="trash-outline" color={colors.red} size={18} />
    </Pressable>
  );
}

/** What earlier visits on the same job already put on a bill, so nobody bills it twice. */
export function EarlierParts({ job, exceptVisitId }: { job: Job; exceptVisitId?: number }) {
  const [open, setOpen] = useState(false);
  const visits = (job.visits ?? []).filter((v) => v.id !== exceptVisitId && v.status !== 'in_progress' && partsCount(v) > 0);
  if (!visits.length) return null;
  const count = visits.reduce((n, v) => n + partsCount(v), 0);
  return (
    <Card padded={false}>
      <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 }}>
        <Icon name="receipt-outline" size={20} color={colors.amber} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '700', color: colors.text }}>Already billed on this job</Text>
          <Muted>{count} spare part{count > 1 ? 's' : ''} on {visits.length > 1 ? `${visits.length} earlier visits` : 'an earlier visit'}</Muted>
        </View>
        <Text style={{ fontWeight: '700', color: colors.text }}>{money(visits.reduce((a, v) => a + partsTotal(v), 0))}</Text>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.faint} />
      </Pressable>
      {open && visits.map((v) => (
        <View key={v.id} style={{ paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border, gap: 6 }}>
          <Muted>{[date(v.start_time), v.technician?.name].filter(Boolean).join(' · ')}</Muted>
          {[...(v.inventory_usage ?? []).map((u) => ({ key: `s${u.id}`, name: u.item?.name ?? 'Spare part', q: u.quantity, total: u.total_price })), ...typedParts(v).map((c) => ({ key: `t${c.id}`, name: c.description, q: c.quantity, total: c.total_price }))].map((p) => (
            <View key={p.key} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
              <Text style={{ flex: 1, color: colors.text }}>{p.name} × {qty(p.q)}</Text>
              <Text style={{ color: colors.text }}>{money(p.total)}</Text>
            </View>
          ))}
        </View>
      ))}
    </Card>
  );
}

/** A part that isn't in stock: its name, price and quantity, as they go on the invoice. */
function TypedPartSheet({ visit, part, onClose, onSaved }: { visit: Visit; part: VisitCharge | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ description: part?.description ?? '', price: part ? toMajor(part.unit_price) : '', quantity: part ? qty(part.quantity) : '1', under_warranty: part?.under_warranty ?? false });
  const [tried, setTried] = useState(false);
  const free = form.under_warranty;
  const price = free ? 0 : toMinor(form.price);
  const problems = {
    description: form.description.trim() ? '' : 'Enter the part name.',
    quantity: Number(form.quantity) > 0 ? '' : 'Enter how many.',
    price: free || form.price.trim() !== '' ? '' : 'Enter the price. Type 0 if it is free.',
  };
  const body = { description: form.description.trim(), quantity: Number(form.quantity), unit_price: price, under_warranty: form.under_warranty };
  const m = useApiMutation(() => (part ? api.patch(`/visits/${visit.id}/parts/${part.id}`, body) : api.post(`/visits/${visit.id}/parts`, body)), {
    toastValidation: false,
    onSuccess: () => { onSaved(); onClose(); },
  });
  const save = () => {
    setTried(true);
    if (!problems.description && !problems.quantity && !problems.price) m.mutate(undefined);
  };
  const e = (local: string, name: string) => (tried && local) || fieldError(m.error, name);
  return (
    <Sheet
      open
      onClose={onClose}
      title={part ? 'Edit spare part' : 'Add other part'}
      footer={
        <>
          <Button title="Cancel" variant="secondary" style={{ flex: 1 }} onPress={onClose} />
          <Button title={part ? 'Save' : `Add ${money(Math.round(price * (Number(form.quantity) || 0)))}`} style={{ flex: 2 }} loading={m.isPending} onPress={save} />
        </>
      }
    >
      <Field label="Part name" required error={e(problems.description, 'description')}>
        <Input value={form.description} autoFocus={!part} maxLength={200} placeholder="e.g. Fan motor" onChangeText={(v) => setForm((f) => ({ ...f, description: v }))} />
      </Field>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '600', color: colors.text }}>Under warranty</Text>
          <Muted>The customer pays nothing for it. It still shows on the invoice.</Muted>
        </View>
        <Switch value={form.under_warranty} onValueChange={(v) => setForm((f) => ({ ...f, under_warranty: v }))} accessibilityLabel="Under warranty" trackColor={{ true: colors.brand, false: colors.border }} />
      </View>
      {!free && (
        <Field label="Price for one" required error={e(problems.price, 'unit_price')}>
          <Input value={form.price} keyboardType="decimal-pad" placeholder="0" onChangeText={(v) => setForm((f) => ({ ...f, price: v.replace(/[^\d.]/g, '') }))} />
        </Field>
      )}
      <Field label="Quantity" required error={e(problems.quantity, 'quantity')}>
        <Stepper value={form.quantity} decimals={3} step={1} min={1} onChange={(v) => setForm((f) => ({ ...f, quantity: v }))} />
      </Field>
    </Sheet>
  );
}

type Picked = { item: Pick<InventoryItem, 'id' | 'code' | 'name' | 'type' | 'unit_of_measure' | 'unit_price'>; source: 'technician' | 'branch'; available: number };

/** The technician's own parts first, then a search of the branch's stock. */
function StockSheet({ visit, onClose, onAdded }: { visit: Visit; onClose: () => void; onAdded: () => void }) {
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [picked, setPicked] = useState<Picked | null>(null);
  const [quantity, setQuantity] = useState('1');
  const [price, setPrice] = useState('');
  const mine = useMyParts();
  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  const items = useQuery({
    queryKey: ['spare-search', debounced],
    queryFn: () => api.get<Paginated<InventoryItem>>('/inventory/items', { search: debounced, active: 1, per_page: 10 }),
    enabled: debounced.length >= 2,
  });
  const add = useApiMutation(() => api.post(`/visits/${visit.id}/spares`, { item_id: picked!.item.id, quantity: Number(quantity), source: picked!.source, unit_price: toMinor(price) }), {
    toastValidation: true,
    onSuccess: () => { onAdded(); onClose(); },
  });
  const pick = (p: Picked) => {
    Keyboard.dismiss();
    setPicked(p);
    setQuantity('1');
    setPrice(toMajor(p.item.unit_price) || '0');
  };
  const nos = picked?.item.unit_of_measure === 'nos';
  const word = debounced.toLowerCase();
  const own = (mine.data?.stock ?? []).filter((p) => !word || `${p.item?.name} ${p.item?.code}`.toLowerCase().includes(word));

  return (
    <Sheet
      open
      onClose={onClose}
      title={picked ? 'Price and quantity' : 'Add part from stock'}
      top={picked ? undefined : <Input value={search} onChangeText={setSearch} placeholder="Search by name or code" autoCorrect={false} accessibilityLabel="Search by name or code" />}
      footer={picked ? (
        <>
          <Button title="Back" variant="secondary" style={{ flex: 1 }} onPress={() => setPicked(null)} />
          <Button title={`Add ${money(Math.round(toMinor(price) * (Number(quantity) || 0)))}`} style={{ flex: 2 }} loading={add.isPending} disabled={!Number(quantity) || price.trim() === ''} onPress={() => add.mutate(undefined)} />
        </>
      ) : undefined}
    >
      {picked ? (
        <>
          <View>
            <Text style={{ fontWeight: '700', fontSize: 17, color: colors.text }}>{picked.item.name}</Text>
            <Muted>
              {picked.item.code} · {picked.item.type === 'common' ? 'always available' : `${qty(picked.available)} ${picked.item.unit_of_measure} ${picked.source === 'technician' ? 'with you' : 'in stock'}`}
            </Muted>
          </View>
          <Field label={`Price (${picked.item.unit_of_measure})`} error={fieldError(add.error, 'unit_price')}>
            <Input value={price} onChangeText={(v) => setPrice(v.replace(/[^\d.]/g, ''))} keyboardType="decimal-pad" />
          </Field>
          <Field label={`Quantity (${picked.item.unit_of_measure})`} error={fieldError(add.error, 'quantity') ?? fieldError(add.error, 'branch_id')}>
            <Stepper value={quantity} onChange={setQuantity} step={nos ? 1 : 0.5} decimals={nos ? 0 : 3} max={picked.item.type === 'common' ? 100000 : Math.max(picked.available, nos ? 1 : 0.5)} />
          </Field>
        </>
      ) : (
        <>
          {!!own.length && (
            <Group title="With you">
              {own.map((p, i) => (
                <StockRow key={p.id} first={!i} name={p.item?.name ?? ''} detail={`${p.item?.code} · ${money(p.item?.unit_price)}`} right={`${qty(p.quantity)} ${p.item?.unit_of_measure}`} onPress={() => pick({ item: p.item!, source: 'technician', available: p.quantity })} />
              ))}
            </Group>
          )}
          {debounced.length < 2 ? (
            <Muted style={{ textAlign: 'center', padding: 8 }}>Type at least 2 letters to search the branch’s stock.</Muted>
          ) : (
            <Group title="Branch stock">
              {items.isPending ? (
                <Loading />
              ) : !items.data?.data.length ? (
                <Muted style={{ padding: 16 }}>No part matches “{debounced}”. Close this and tap “Add other part” to write its name and price.</Muted>
              ) : (
                items.data.data.map((it, i) => {
                  const stock = Number(it.stock_total ?? 0);
                  const common = it.type === 'common';
                  return (
                    <StockRow key={it.id} first={!i} disabled={!common && stock <= 0} name={it.name} detail={`${it.code} · ${money(it.unit_price)}`}
                      right={common ? 'Available' : stock > 0 ? `${qty(stock)} ${it.unit_of_measure}` : 'Out of stock'} onPress={() => pick({ item: it, source: 'branch', available: stock })} />
                  );
                })
              )}
            </Group>
          )}
        </>
      )}
    </Sheet>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 13, fontWeight: '700', color: colors.muted }}>{title}</Text>
      <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 12, overflow: 'hidden' }}>{children}</View>
    </View>
  );
}

function StockRow({ name, detail, right, first, disabled, onPress }: { name: string; detail: string; right: string; first: boolean; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable disabled={disabled} onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: 14, borderTopWidth: first ? 0 : 1, borderTopColor: colors.border, opacity: disabled ? 0.5 : 1, backgroundColor: pressed ? colors.bg : 'transparent' })}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '600', color: colors.text }}>{name}</Text>
        <Muted>{detail}</Muted>
      </View>
      <Text style={{ fontWeight: '700', fontSize: 13, color: disabled ? colors.red : colors.brand }}>{right}</Text>
    </Pressable>
  );
}
