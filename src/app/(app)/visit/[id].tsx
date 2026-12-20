import { useCallback, useState } from 'react';
import { Alert, BackHandler, Image, Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { api, type Envelope } from '@/lib/api';
import { queuePhoto } from '@/lib/photos';
import { discardUpload, forgetCapture, rememberCapture, retryAll, retryUpload, useUploads, type UploadItem } from '@/lib/uploads';
import { fieldError, isGone, useApiMutation, useLookups, useNow } from '@/lib/hooks';
import { label } from '@/lib/format';
import type { Job, Visit } from '@/lib/types';
import { toast } from '@/components/toast';
import { BottomBar, Button, Card, Empty, ErrorView, Icon, Loading, Muted, Screen } from '@/components/ui';
import { ProductFields, callPayload, checkCallForm, initialCallForm, type CallForm } from '@/components/CallDetails';
import { ComplaintCard, EarlierPhotos, PhotoThumb, thumb } from '@/components/JobDetails';
import { AlternateNumber } from '@/components/AlternateNumber';
import { CustomerLocationCard } from '@/components/CustomerLocation';
import { RescheduleVisit } from '@/components/RescheduleVisit';
import { VoiceNotes } from '@/components/VoiceNotes';
import { StepStrip, type Step, type StepItem } from '@/components/visit/StepStrip';
import { partsCount, SparePartsStep, typedParts } from '@/components/visit/SpareParts';
import { WorkStep } from '@/components/visit/WorkStep';
import { BillStep } from '@/components/visit/BillStep';
import { SignStep } from '@/components/visit/SignStep';
import { Review } from '@/components/visit/Review';
import { Completed } from '@/components/visit/Completed';
import { useCloseVisit, type Done } from '@/components/visit/useCloseVisit';
import { closedVisitHeader } from '@/components/HomeArrow';
import { colors, radius } from '@/components/theme';

export default function VisitScreen() {
  const { id, job } = useLocalSearchParams<{ id: string; job: string }>();
  // Opened for another visit while on this screen: start afresh, not on the last one's "Job completed".
  return <VisitLoader key={id} id={id} jobId={job} />;
}

/** Back to the job's page, also when the visit was opened from the home screen and the job never was. */
const toJob = (id: number) => router.dismissTo({ pathname: '/job/[id]', params: { id } });

function VisitLoader({ id, jobId }: { id: string; jobId: string }) {
  const job = useQuery({ queryKey: ['tech-job', jobId], queryFn: () => api.get<Envelope<Job>>(`/jobs/${jobId}`).then((r) => r.data) });
  const visit = useQuery({ queryKey: ['visit', id], queryFn: () => api.get<Envelope<Visit>>(`/visits/${id}`).then((r) => r.data) });
  const [done, setDone] = useState<Done | null>(null);

  if (job.isPending || visit.isPending) return <Loading />;
  if (!job.data || !visit.data || isGone(job.error) || isGone(visit.error)) return <ErrorView error={job.error ?? visit.error} onRetry={() => { job.refetch(); visit.refetch(); }} />;
  if (done) return <Completed job={job.data} result={done} />;
  if (visit.data.status !== 'in_progress') {
    return (
      <Screen>
        <Stack.Screen options={{ ...closedVisitHeader, title: job.data.crm_call_id }} />
        <Empty icon="checkmark-circle-outline" title="This visit is already closed" message={visit.data.auto_closed ? 'It was still running at the end of the day, so it was closed automatically. Your photos and parts are kept.' : undefined} />
        <Button title="Back to job" onPress={() => toJob(job.data!.id)} />
      </Screen>
    );
  }
  return <OpenVisit job={job.data} visit={visit.data} onDone={setDone} />;
}

/** Photos → Spare parts → Work done → Bill → Sign-off → Review. The job's details, checked before starting, are one tap away. */
function OpenVisit({ job, visit, onDone }: { job: Job; visit: Visit; onDone: (d: Done) => void }) {
  const [step, setStep] = useState<Step>('photos');
  const [details, setDetails] = useState(false);
  const [rescheduling, setRescheduling] = useState(false);
  const queuedPhotos = useUploads(visit.id).filter((u) => u.kind === 'image').length;
  const close = useCloseVisit({ job, visit, onDone, goTo: setStep });
  const problem = (keys: string[]) => keys.some((k) => !!close.local[k]);
  const steps: StepItem[] = [
    { key: 'photos', label: 'Photos', count: (visit.images?.filter((i) => i.type !== 'signature').length ?? 0) + (visit.voice_notes?.length ?? 0) + queuedPhotos },
    { key: 'parts', label: 'Spare parts', count: partsCount(visit) },
    { key: 'work', label: 'Work done', problem: problem(['status', 'action_taken_id', 'service_summary']) },
    // A cancellation is only a reason for the office: nothing to bill or sign.
    ...(close.cancelling
      ? []
      : [
          { key: 'bill' as const, label: 'Bill', problem: problem(['charges', 'payment_method', 'amount_collected', 'cash_amount', 'upi_amount', 'payment_reference']) },
          { key: 'sign' as const, label: 'Sign-off', problem: problem(['signature']) },
        ]),
  ];
  const page = (key: Step) => ({ flex: 1, display: step === key && !close.reviewing && !details ? 'flex' : 'none' }) as const;

  // The arrow at the top and the phone's back button do the same: one page back, and from the first page to the job.
  // The visit keeps running.
  const at = steps.findIndex((s) => s.key === step);
  const before = steps[at - 1]?.key;
  const { reviewing, setReviewing } = close;
  const sending = close.submit.isPending;
  const goBack = useCallback(() => {
    if (sending) return;
    if (details) setDetails(false);
    else if (reviewing) setReviewing(false);
    else if (before) setStep(before);
    else toJob(job.id);
  }, [sending, details, reviewing, setReviewing, before, job.id]);
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        goBack();
        return true;
      });
      return () => sub.remove();
    }, [goBack]),
  );

  return (
    <>
      <Stack.Screen
        options={{
          title: job.customer?.name ?? job.crm_call_id,
          headerTitleAlign: 'left',
          headerBackVisible: false,
          headerLeft: () => (
            <Pressable onPress={goBack} hitSlop={14} accessibilityRole="button" accessibilityLabel="Back" style={({ pressed }) => ({ marginRight: 12, opacity: pressed ? 0.5 : 1 })}>
              <Icon name="arrow-back" size={24} color={colors.heading} />
            </Pressable>
          ),
          // Tinted and a little bigger than plain text, so technicians notice it.
          headerRight: () => (
            <Pressable onPress={() => !sending && setDetails((d) => !d)} hitSlop={10} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 12, borderRadius: 20, backgroundColor: colors.brandSoft, opacity: pressed ? 0.6 : 1 })}>
              <Icon name={details ? 'close' : 'information-circle-outline'} size={22} color={colors.brand} />
              <Text style={{ color: colors.brand, fontWeight: '700', fontSize: 16 }}>{details ? 'Close' : 'Job details'}</Text>
            </Pressable>
          ),
        }}
      />
      <View style={{ backgroundColor: colors.card, paddingHorizontal: 12, paddingTop: 4, paddingBottom: 8 }}>
        <View style={{ backgroundColor: colors.navy, borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 11, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <Icon name="clipboard-outline" size={20} color={colors.onBrand} />
          <Text numberOfLines={1} style={{ flex: 1, color: colors.onBrand, fontWeight: '600', fontSize: 16 }}>{job.crm_call_id}</Text>
          <Icon name="stopwatch-outline" size={22} color={colors.onBrand} />
          <VisitTimer start={visit.start_time} />
        </View>
      </View>
      {!close.reviewing && !details && <StepStrip steps={steps} current={step} onPick={setStep} />}
      {/* All stay mounted, so moving between pages never loses what's been typed in another. */}
      <View style={{ flex: 1, display: details ? 'flex' : 'none' }}>
        <DetailsPage job={job} visit={visit} onDone={() => setDetails(false)} />
      </View>
      <View style={page('photos')}>
        <PhotosTab job={job} visit={visit} onNext={() => setStep('parts')} />
      </View>
      <View style={page('parts')}>
        <SparePartsStep job={job} visit={visit} onNext={() => setStep('work')} />
      </View>
      <View style={page('work')}>
        <WorkStep c={close} earlierSummary={(job.visits ?? []).filter((v) => v.id !== visit.id && v.service_summary).at(-1)?.service_summary} stockParts={visit.inventory_usage?.length ?? 0} onNext={() => setStep('bill')} onCancelReview={() => { close.submit.reset(); close.setReviewing(true); }} onReschedule={() => setRescheduling(true)} />
      </View>
      <View style={page('bill')}>
        <BillStep c={close} job={job} partCount={partsCount(visit)} unpriced={typedParts(visit).filter((p) => !p.unit_price && !p.under_warranty).length} onNext={() => setStep('sign')} goToParts={() => setStep('parts')} />
      </View>
      <View style={page('sign')}>
        <SignStep c={close} job={job} visit={visit} />
      </View>
      {close.reviewing && !details && <Review c={close} visit={visit} goTo={setStep} />}
      {/* Moved to another day: the visit is closed, so back to the job, which shows the new time. */}
      <RescheduleVisit job={job} open={rescheduling} onClose={() => setRescheduling(false)} visitRunning onDone={() => toJob(job.id)} />
    </>
  );
}

/** Live visit timer. Only this small piece redraws every second, not the whole visit screen. */
function VisitTimer({ start }: { start: string }) {
  const now = useNow(1000);
  const elapsed = Math.max(0, Math.floor((now - new Date(start).getTime()) / 1000));
  const hh = (n: number) => String(n).padStart(2, '0');
  return (
    <Text style={{ color: colors.onBrand, fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'] }}>
      {hh(Math.floor(elapsed / 3600))}:{hh(Math.floor((elapsed % 3600) / 60))}:{hh(elapsed % 60)}
    </Text>
  );
}

/** The job summary as the office wrote it (read-only), and the unit: locked fields shown, the rest editable. */
function DetailsPage({ job, visit, onDone }: { job: Job; visit: Visit; onDone: () => void }) {
  const c = job.customer;
  const [saved, setSaved] = useState(() => initialCallForm(job));
  const [form, setForm] = useState(saved);
  const [local, setLocal] = useState<Record<string, string>>({});
  const set = (k: keyof CallForm, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (Object.keys(local).length) setLocal({});
  };
  const m = useApiMutation(() => api.patch(`/visits/${visit.id}`, callPayload(form, saved)), {
    invalidate: [['tech-job', String(job.id)]],
    toastValidation: false,
    success: 'Saved',
    onSuccess: onDone,
  });
  const e = (n: string) => local[n] ?? fieldError(m.error, n);
  const save = () => {
    const problems = checkCallForm(form, saved);
    setLocal(problems);
    if (Object.keys(problems).length) toast.error(Object.values(problems)[0]!);
    else if (JSON.stringify(form) === JSON.stringify(saved)) onDone();
    else m.mutate(undefined, { onSuccess: () => setSaved(form) });
  };

  return (
    <>
    <Screen>
      <Card>
        <Text style={{ fontWeight: '700', color: colors.text }}>{c?.name}</Text>
        <Muted>{c?.phone}</Muted>
        {!!c?.address && <Muted>{[c.address, c.city, c.pincode].filter(Boolean).join(', ')}</Muted>}
        <AlternateNumber job={job} />
      </Card>
      <CustomerLocationCard job={job} />
      <ComplaintCard job={job} />
      <ProductFields job={job} form={form} set={set} error={e} scanHint="Scanned. Tap “Save details” to keep it." />
    </Screen>
    <BottomBar>
      <Button title="Save details" size="lg" icon="checkmark" style={{ flex: 1 }} loading={m.isPending} onPress={save} />
    </BottomBar>
    </>
  );
}

/** Until the company's own list has loaded, and on servers that don't send one. */
const DEFAULT_PHOTO_TYPES = [
  { key: 'bill', label: 'Bill' },
  { key: 'serial', label: 'Serial number' },
  { key: 'complaint_part', label: 'Faulty part' },
  { key: 'new_part', label: 'New part' },
  { key: 'other', label: 'Other' },
];

function PhotosTab({ job, visit, onNext }: { job: Job; visit: Visit; onNext: () => void }) {
  const qc = useQueryClient();
  const pending = useUploads(visit.id).filter((u) => u.kind === 'image');
  const [preparing, setPreparing] = useState<string | null>(null);
  const lookupsQuery = useLookups();
  const lookups = lookupsQuery.data;
  const configured = lookups?.photo_types?.length ? lookups.photo_types : DEFAULT_PHOTO_TYPES;
  // Photos in a section removed since they were taken stay visible, so they can still be retried or deleted.
  const orphans = [...new Set([...(visit.images ?? []).map((i) => i.type), ...pending.map((u) => u.type)])].filter((t) => t !== 'signature' && !configured.some((s) => s.key === t));
  const sections = [...configured.map((s) => ({ ...s, removed: false })), ...orphans.map((key) => ({ key, label: lookups?.photo_labels?.[key] ?? label(key), removed: true }))];

  const take = async (type: string, fromLibrary: boolean) => {
    const perm = fromLibrary ? await ImagePicker.requestMediaLibraryPermissionsAsync() : await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      toast.error(fromLibrary ? 'Allow photo access in settings to attach photos.' : 'Allow camera access in settings to take photos.');
      return;
    }
    // If Android closes the app while the camera is open, the photo is recovered on restart.
    if (!fromLibrary) rememberCapture(visit.id, visit.job_id, type);
    let result: ImagePicker.ImagePickerResult;
    try {
      result = fromLibrary
        ? await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: true, selectionLimit: 10, orderedSelection: true })
        : await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 });
    } catch {
      toast.error(fromLibrary ? 'Couldn’t open the gallery.' : 'Couldn’t open the camera.');
      return;
    } finally {
      forgetCapture();
    }
    if (result.canceled || !result.assets?.length) return;
    setPreparing(type);
    try {
      for (const asset of result.assets) await queuePhoto(visit.id, type, asset);
    } catch {
      toast.error('Couldn’t save the photo on the phone. Free up some storage and try again.');
    } finally {
      setPreparing(null);
    }
  };

  const remove = (imageId: number) =>
    Alert.alert('Delete this photo?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          api
            .delete(`/visits/${visit.id}/images/${imageId}`)
            .then(() => qc.invalidateQueries({ queryKey: ['visit', String(visit.id)] }))
            .catch((e: Error) => toast.error(e.message)),
      },
    ]);

  return (
    <>
    <Screen refreshing={false} onRefresh={() => { retryAll(); lookupsQuery.refetch(); qc.invalidateQueries({ queryKey: ['visit', String(visit.id)] }); }}>
      {/* A return visit: what was photographed last time stays here to compare with. */}
      <EarlierPhotos job={job} exceptVisitId={visit.id} />
      <VoiceNotes visit={visit} />
      {sections.map((t) => {
        const photos = visit.images?.filter((i) => i.type === t.key) ?? [];
        const queued = pending.filter((u) => u.type === t.key);
        const count = photos.length + queued.length;
        return (
          <Card key={t.key} title={t.label} right={<Muted>{count || ''}</Muted>}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {photos.map((p) => (
                <PhotoThumb key={p.id} image={p} onLongPress={() => remove(p.id)} />
              ))}
              {queued.map((u) => (
                <PendingThumb key={u.id} item={u} />
              ))}
            </View>
            {!t.removed && (
              <View style={{ flexDirection: 'row', gap: 8, marginTop: count ? 10 : 0 }}>
                <Button title="Camera" icon="camera-outline" size="sm" style={{ flex: 1 }} loading={preparing === t.key} disabled={!!preparing} onPress={() => take(t.key, false)} />
                <Button title="Gallery" icon="images-outline" size="sm" variant="secondary" style={{ flex: 1 }} disabled={!!preparing} onPress={() => take(t.key, true)} />
              </View>
            )}
          </Card>
        );
      })}
      <Muted style={{ textAlign: 'center' }}>Photos upload in the background and are kept on the phone until they reach the office, even without signal. Tap a photo to see it, long-press to delete it.</Muted>
    </Screen>
    <BottomBar>
      <Button title="Next: Spare parts" size="lg" icon="arrow-forward" style={{ flex: 1 }} onPress={onNext} />
    </BottomBar>
    </>
  );
}

/** A photo still on the phone: upload progress, waiting for network, or refused (retry / remove). */
function PendingThumb({ item }: { item: UploadItem }) {
  const failed = item.status === 'failed';
  const onPress = () =>
    Alert.alert(
      failed ? 'Photo not uploaded' : 'Photo waiting to upload',
      failed ? item.error ?? 'The server refused this photo.' : item.error ?? 'It will upload automatically when the connection is back.',
      [
        { text: 'Close', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => discardUpload(item.id) },
        { text: 'Retry now', onPress: () => retryUpload(item.id) },
      ],
    );
  return (
    <Pressable onPress={onPress} accessibilityLabel={failed ? 'Upload failed, tap for options' : 'Uploading photo'}>
      <Image source={{ uri: item.uri }} style={[thumb, { opacity: 0.55 }]} />
      <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
        {failed ? (
          <Icon name="alert-circle" size={28} color={colors.red} />
        ) : item.status === 'uploading' ? (
          <Text style={{ fontWeight: '700', color: colors.text }}>{Math.round(item.progress * 100)}%</Text>
        ) : (
          <Icon name="cloud-upload-outline" size={24} color={colors.text} />
        )}
      </View>
      {item.status === 'uploading' && (
        <View style={{ position: 'absolute', left: 6, right: 6, bottom: 6, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.7)' }}>
          <View style={{ width: `${Math.max(4, item.progress * 100)}%`, height: 4, borderRadius: 2, backgroundColor: colors.brand }} />
        </View>
      )}
    </Pressable>
  );
}
