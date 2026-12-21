import { useEffect, useState } from 'react';
import { Alert, Linking, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Text } from '@/components/Text';
import { api, ApiError, type Envelope } from '@/lib/api';
import { isGone, useLookups } from '@/lib/hooks';
import { getPosition, PERMISSION_OFF, tryPosition } from '@/lib/location';
import { DASHBOARD_KEY, type TechDashboard } from '@/lib/punch';
import type { Job, Visit } from '@/lib/types';
import { toast } from '@/components/toast';
import { ProductFields, callPayload, checkCallForm, initialCallForm, missingProductDetails, type CallForm } from '@/components/CallDetails';
import { ComplaintCard } from '@/components/JobDetails';
import { AlternateNumber } from '@/components/AlternateNumber';
import { CustomerLocationCard } from '@/components/CustomerLocation';
import { PunchFirst } from '@/components/PunchFirst';
import { Banner, BottomBar, Button, Card, Empty, ErrorView, FlowSteps, Loading, Muted, Screen, Segmented } from '@/components/ui';
import { colors } from '@/components/theme';

/** Jobs already reminded about since the app was opened: once each is enough. */
const reminded = new Set<number>();

type ServiceType = 'on_site' | 'tele_call' | 'office';

/**
 * Step 2 of a job: check the complaint and product details, fix what's wrong or missing,
 * pick how the call is being served, then start (timer and location).
 */
export default function StartService() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ['tech-job', id], queryFn: () => api.get<Envelope<Job>>(`/jobs/${id}`).then((r) => r.data) });
  if (q.isPending) return <Loading />;
  if (!q.data || isGone(q.error)) return <ErrorView error={q.error} onRetry={q.refetch} />;
  if (q.data.needs_resume_approval) {
    return (
      <Screen>
        <Empty icon="hourglass-outline" title="Waiting for the office" message="You left this job pending. The office has to approve it before your next visit." />
        <Button title="Back to job" variant="secondary" onPress={() => router.dismissTo({ pathname: '/job/[id]', params: { id: q.data.id } })} />
      </Screen>
    );
  }
  if (!['open', 'pending', 'part_pending'].includes(q.data.status)) {
    return (
      <Screen>
        <Empty icon="information-circle-outline" title="This job can’t be started" message={`It is ${q.data.status.replace(/_/g, ' ')}.`} />
        <Button title="Back to job" variant="secondary" onPress={() => router.dismissTo({ pathname: '/job/[id]', params: { id: q.data.id } })} />
      </Screen>
    );
  }
  return <StartForm job={q.data} />;
}

function StartForm({ job }: { job: Job }) {
  const qc = useQueryClient();
  const [initial, setInitial] = useState(() => initialCallForm(job));
  const [form, setForm] = useState(initial);
  const set = (k: keyof CallForm, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setLocal((l) => (l[k] || (k === 'warranty_type' && l.purchase_date) ? {} : l));
  };
  const [type, setType] = useState<ServiceType>('on_site');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<ApiError | null>(null);
  const [local, setLocal] = useState<Record<string, string>>({});
  const [locError, setLocError] = useState<string | null>(null);
  const [punchFirst, setPunchFirst] = useState(false);
  const { data: lookups } = useLookups();
  const c = job.customer;
  // Said once on opening the page, while they stand at the unit. They can still start without it.
  useEffect(() => {
    if (reminded.has(job.id) || !lookups) return;
    reminded.add(job.id);
    const missing = missingProductDetails(job, initial, lookups.categories);
    if (missing.length) Alert.alert('Complete the product details', `Check the unit and fill in:\n${missing.map((m) => `• ${m}`).join('\n')}`, [{ text: 'OK' }]);
  }, [lookups, job, initial]);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);

  /**
   * The server won't start it. Usually another visit is still running, or this one did start but the answer got lost on
   * a weak signal: either way, offer to open the running visit instead of leaving them here.
   */
  const notStarted = async (e: ApiError) => {
    const running = await api.get<Envelope<TechDashboard>>('/dashboard/technician').then((r) => r.data.active_visit, () => null);
    qc.invalidateQueries({ queryKey: DASHBOARD_KEY });
    if (!running) {
      toast.error(e.message);
      qc.invalidateQueries({ queryKey: ['tech-job', String(job.id)] });
      return;
    }
    const open = () => router.replace({ pathname: '/visit/[id]', params: { id: running.id, job: running.job_id } });
    if (running.job_id === job.id) open();
    else Alert.alert('Another visit is still running', `Finish job ${running.job.crm_call_id} first, then start this one.`, [{ text: 'Not now', style: 'cancel' }, { text: 'Open that visit', onPress: open }]);
  };

  const start = async () => {
    const problems = checkCallForm(form, initial);
    setLocal(problems);
    if (Object.keys(problems).length) {
      toast.error(Object.values(problems)[0]!);
      return;
    }
    setBusy(true);
    setErrors(null);
    setLocError(null);
    try {
      // 1. Save what the technician corrected.
      if (dirty) {
        await api.patch(`/jobs/${job.id}/details`, callPayload(form, initial));
        setInitial(form);
        qc.invalidateQueries({ queryKey: ['tech-job', String(job.id)] });
      }
      // 2. Location: required on site, best effort otherwise.
      let pos = null;
      if (type === 'on_site') {
        try {
          pos = await getPosition();
        } catch (e) {
          // Said on top too: the box about it is at the bottom of a long page.
          setLocError((e as Error).message);
          toast.error((e as Error).message);
          return;
        }
      } else {
        pos = await tryPosition();
      }
      // 3. Start: the response is the new visit, open it straight away.
      const res = await api.post<Envelope<Visit>>(`/jobs/${job.id}/visits/start`, { service_type: type, ...(pos ?? {}) });
      toast.success('Service started. Timer is running.');
      qc.setQueryData(['visit', String(res.data.id)], { images: [], voice_notes: [], inventory_usage: [], ...res.data });
      qc.invalidateQueries({ queryKey: ['tech-job', String(job.id)] });
      qc.invalidateQueries({ queryKey: DASHBOARD_KEY });
      qc.invalidateQueries({ queryKey: ['tech-jobs'] });
      router.replace({ pathname: '/visit/[id]', params: { id: res.data.id, job: job.id } });
    } catch (e) {
      if (e instanceof ApiError && e.field('punch')) setPunchFirst(true);
      else if (e instanceof ApiError && e.field('location')) {
        setLocError(e.field('location')!);
        toast.error(e.field('location')!);
      } else if (e instanceof ApiError && e.field('job')) await notStarted(e);
      else if (e instanceof ApiError && e.status === 422) {
        setErrors(e);
        toast.error(e.message);
      } else toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: `Check ${job.crm_call_id}` }} />
      <Screen>
        <FlowSteps current="check" />

        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>{c?.name}</Text>
              <Muted>{c?.phone}</Muted>
              {!!c?.address && <Muted>{[c.address, c.city, c.pincode].filter(Boolean).join(', ')}</Muted>}
            </View>
            <View style={{ gap: 6 }}>
              <Button title="Call" size="sm" variant="secondary" icon="call" onPress={() => Linking.openURL(`tel:${c?.phone}`)} />
              {!!c?.alt_phone?.trim() && <Button title="Alternate" size="sm" variant="secondary" icon="call-outline" onPress={() => Linking.openURL(`tel:${c.alt_phone!.trim()}`)} />}
            </View>
          </View>
          <AlternateNumber job={job} />
          <Muted style={{ fontSize: 12, marginTop: 8 }}>Other customer details wrong? Ask the office to correct them.</Muted>
        </Card>

        <CustomerLocationCard job={job} />

        <ComplaintCard job={job} />
        <ProductFields job={job} form={form} set={set} error={(f) => local[f] ?? errors?.field(f)} scanHint="Scanned. It’s saved when you start the service." />

        <Card title="Where are you doing this job?">
          <Segmented
            value={type}
            onChange={(v) => { setType(v); setLocError(null); }}
            options={[
              { value: 'on_site', label: 'On site', icon: 'location-outline' },
              { value: 'tele_call', label: 'By phone', icon: 'call-outline' },
              { value: 'office', label: 'Office', icon: 'business-outline' },
            ]}
          />
          <Muted style={{ fontSize: 12 }}>{type === 'on_site' ? 'Your location is recorded when the visit starts.' : 'No site visit: location is optional.'}</Muted>
        </Card>

        {locError && (
          <Banner tone="danger" icon="location-outline" title="Location needed for on-site visits" message={locError}>
            {locError === PERMISSION_OFF && <Button title="Open phone settings" variant="secondary" size="sm" icon="settings-outline" onPress={() => Linking.openSettings()} />}
          </Banner>
        )}
      </Screen>
      <BottomBar>
        <Button title={dirty ? 'Save & start service' : 'Start service'} size="lg" icon="play" loading={busy} style={{ flex: 1 }} onPress={start} />
      </BottomBar>
      <PunchFirst
        open={punchFirst}
        onClose={() => setPunchFirst(false)}
        onPunched={() => {
          setPunchFirst(false);
          start();
        }}
      />
    </>
  );
}
