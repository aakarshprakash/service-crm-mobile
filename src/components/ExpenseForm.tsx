import { useState } from 'react';
import { Image, Platform, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { api, type Envelope, type Paginated } from '@/lib/api';
import { fieldError, useApiMutation, useLookups } from '@/lib/hooks';
import { date, label, toMinor, today } from '@/lib/format';
import { preparePhoto } from '@/lib/photos';
import { enqueueReceipt } from '@/lib/uploads';
import type { ExpenseClaim, Job, WalletBalance } from '@/lib/types';
import { Text } from '@/components/Text';
import { toast } from '@/components/toast';
import { Button, DateField, Field, Input, PickBox, PickSheet, Segmented, Sheet, openDatePicker } from '@/components/ui';
import { WalletNote } from '@/components/Wallet';
import { colors } from '@/components/theme';

const dayBefore = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Adds an expense, or edits one still waiting for approval (`claim`). */
export function ExpenseForm({ claim, wallet, onClose }: { claim?: ExpenseClaim; wallet?: WalletBalance | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: lookups } = useLookups();
  const jobs = useQuery({ queryKey: ['tech-jobs-recent'], queryFn: () => api.get<Paginated<Job>>('/jobs', { per_page: 50 }).then((r) => r.data) });
  const [form, setForm] = useState(() =>
    claim
      ? { expense_category_id: claim.expense_category_id, amount: String(claim.amount / 100), claim_date: claim.claim_date.slice(0, 10), job_id: claim.job_id ?? 0, description: claim.description ?? '' }
      : { expense_category_id: 0, amount: '', claim_date: today(), job_id: 0, description: '' },
  );
  const [local, setLocal] = useState<Record<string, string>>({});
  const [receipt, setReceipt] = useState<string | null>(null);
  const [picking, setPicking] = useState<'category' | 'job' | null>(null);
  const yesterday = dayBefore(today());
  const [other, setOther] = useState(() => ![today(), yesterday].includes(form.claim_date));
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (local[k]) setLocal((l) => ({ ...l, [k]: '' }));
  };
  // What the wallet will pay, as the server works it out. A changed claim can use again what it already holds.
  const amount = toMinor(form.amount);
  const covered = claim && amount === claim.amount ? (claim.wallet_amount ?? 0) : claim?.paid_from === 'own_money' ? 0 : Math.max(0, Math.min(amount, (wallet?.available ?? 0) + (claim?.wallet_amount ?? 0)));
  const job = jobs.data?.find((j) => j.id === form.job_id);
  // The claim's job may be older than the recent jobs listed.
  const jobLabel = job ? `${job.crm_call_id} · ${job.customer?.name ?? ''}` : form.job_id && claim?.job?.id === form.job_id ? claim.job.crm_call_id : null;
  // A category switched off since the claim was made is still the claim's category.
  const category = lookups?.expense_categories?.find((c) => c.id === form.expense_category_id)?.name ?? (claim?.expense_category_id === form.expense_category_id ? claim?.category?.name : undefined);

  const m = useApiMutation(
    async () => {
      const payload = { ...form, amount, job_id: form.job_id || null, description: form.description.trim() || null };
      const res = claim ? await api.patch<Envelope<ExpenseClaim>>(`/my/expenses/${claim.id}`, payload) : await api.post<Envelope<ExpenseClaim>>('/my/expenses', payload);
      // The receipt goes through the upload queue: it survives bad signal and app restarts.
      if (receipt) await enqueueReceipt(res.data.id, receipt);
      return res;
    },
    {
      toastValidation: false,
      success: claim ? 'Expense saved' : 'Sent for approval',
      onSuccess: () => {
        for (const key of ['my-expenses', 'my-cash', 'tech-dashboard']) qc.invalidateQueries({ queryKey: [key] });
        onClose();
      },
    },
  );
  const e = (n: string) => local[n] || fieldError(m.error, n);
  const save = () => {
    const problems: Record<string, string> = {};
    if (!form.expense_category_id) problems.expense_category_id = 'Choose what the expense was for.';
    if (amount <= 0) problems.amount = 'Enter the amount you paid.';
    if (!form.claim_date) problems.claim_date = 'Choose the date of the expense.';
    setLocal(problems);
    const first = Object.values(problems)[0];
    if (first) toast.error(first);
    else m.mutate(undefined);
  };

  const pickDay = (v: string) => {
    if (v !== 'other') {
      setOther(false);
      set('claim_date', v === 'today' ? today() : yesterday);
      return;
    }
    // Android opens the calendar straight away; cancelling it leaves the day as it was.
    if (Platform.OS === 'android') {
      openDatePicker(form.claim_date || today(), (d) => {
        setOther(![today(), yesterday].includes(d));
        set('claim_date', d);
      }, { maximumDate: new Date() });
    } else setOther(true);
  };

  const takeReceipt = async (fromLibrary: boolean) => {
    const perm = fromLibrary ? await ImagePicker.requestMediaLibraryPermissionsAsync() : await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return toast.error('Allow camera / photo access in settings to attach the receipt.');
    try {
      const r = fromLibrary ? await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 }) : await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 });
      if (!r.canceled && r.assets?.[0]) setReceipt(await preparePhoto(r.assets[0]));
    } catch {
      toast.error(fromLibrary ? 'Couldn’t open the gallery.' : 'Couldn’t open the camera.');
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={claim ? 'Edit expense' : 'Add an expense'}
      footer={
        <>
          <Button title="Cancel" variant="secondary" style={{ flex: 1 }} onPress={onClose} />
          <Button title={claim ? 'Save changes' : 'Send for approval'} style={{ flex: 2 }} loading={m.isPending} onPress={save} />
        </>
      }
    >
      {/* E.g. the office approved it or it went into a cash handover while the form was open. */}
      {!!e('claim') && <Text style={{ color: colors.red, fontWeight: '600' }}>{e('claim')}</Text>}
      <Field label="Amount" required error={e('amount')}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ fontSize: 26, fontWeight: '800', color: colors.heading }}>₹</Text>
          <Input value={form.amount} keyboardType="decimal-pad" placeholder="0" invalid={!!e('amount')} accessibilityLabel="Amount" style={{ flex: 1, height: 56, fontSize: 24 }} onChangeText={(v) => set('amount', v.replace(/[^\d.]/g, ''))} />
        </View>
        {amount > 0 && <WalletNote amount={amount} wallet={covered} />}
      </Field>
      <Field label="What for?" required error={e('expense_category_id')}>
        <PickBox icon="pricetag-outline" value={category} placeholder="Choose a category" invalid={!!e('expense_category_id')} onPress={() => setPicking('category')} />
      </Field>
      <Field label="Date" required error={e('claim_date')}>
        <Segmented
          value={other ? 'other' : form.claim_date === today() ? 'today' : 'yesterday'}
          onChange={pickDay}
          options={[{ value: 'today', label: 'Today' }, { value: 'yesterday', label: 'Yesterday' }, { value: 'other', label: other && form.claim_date ? date(form.claim_date) : 'Other date' }]}
        />
        {other && Platform.OS !== 'android' && <DateField value={form.claim_date} onChange={(v) => set('claim_date', v)} maximumDate={new Date()} />}
      </Field>
      <Field label="For a job (optional)" error={e('job_id')}>
        <PickBox icon="clipboard-outline" value={jobLabel} placeholder="Not linked to a job" onPress={() => setPicking('job')} />
      </Field>
      <Field label="Note (optional)" error={e('description')}>
        <Input value={form.description} onChangeText={(v) => set('description', v)} placeholder="e.g. Petrol for Whitefield visits" maxLength={500} />
      </Field>
      <Field label="Receipt photo (optional)" hint={claim?.receipt_url && !receipt ? 'Take or pick a new photo to replace it.' : 'A receipt helps the office approve it faster.'}>
        {!receipt && claim?.receipt_url && <Image source={{ uri: claim.receipt_url }} style={{ width: 72, height: 72, borderRadius: 10, backgroundColor: colors.border, marginBottom: 8 }} />}
        {receipt ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Image source={{ uri: receipt }} style={{ width: 72, height: 72, borderRadius: 10, backgroundColor: colors.border }} />
            <Button title="Remove" variant="ghost" size="sm" icon="trash-outline" onPress={() => setReceipt(null)} />
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Camera" icon="camera-outline" variant="secondary" size="sm" style={{ flex: 1 }} onPress={() => takeReceipt(false)} />
            <Button title="Gallery" icon="images-outline" variant="secondary" size="sm" style={{ flex: 1 }} onPress={() => takeReceipt(true)} />
          </View>
        )}
      </Field>
      <PickSheet
        open={picking === 'category'}
        onClose={() => setPicking(null)}
        title="What was it for?"
        searchPlaceholder="Search categories"
        emptyText="The office hasn’t added expense categories yet."
        options={(lookups?.expense_categories ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
        value={String(form.expense_category_id)}
        onPick={(v) => set('expense_category_id', Number(v))}
      />
      <PickSheet
        open={picking === 'job'}
        onClose={() => setPicking(null)}
        title="Link to a job"
        searchPlaceholder="Job number or customer"
        loading={jobs.isPending}
        extra={{ value: '0', label: 'Not linked to a job' }}
        options={(jobs.data ?? []).map((j) => ({ value: String(j.id), label: `${j.crm_call_id} · ${j.customer?.name ?? ''}`, detail: label(j.status) }))}
        value={String(form.job_id)}
        onPick={(v) => set('job_id', Number(v))}
      />
    </Sheet>
  );
}
