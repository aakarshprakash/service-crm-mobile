import { useState } from 'react';
import { View } from 'react-native';
import { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useQueryClient } from '@tanstack/react-query';
import { Text } from '@/components/Text';
import { api } from '@/lib/api';
import { schedule } from '@/lib/format';
import { fieldError, useApiMutation } from '@/lib/hooks';
import { DASHBOARD_KEY } from '@/lib/punch';
import type { Job } from '@/lib/types';
import { Banner, Button, Field, Icon, Input, Muted, Segmented, Sheet } from '@/components/ui';
import { colors, radius } from '@/components/theme';

const REASONS = ['Customer not available', 'Asked for another day', 'House locked', 'Other reason'] as const;
type Reason = (typeof REASONS)[number];
type DayChoice = 'today' | 'tomorrow' | 'pick';
/** Minutes after midnight, or 'other' for a time picked on the clock. */
const SLOTS = [['600', '10 AM'], ['720', '12 PM'], ['840', '2 PM'], ['960', '4 PM'], ['1080', '6 PM']] as const;

const midnight = (plusDays = 0) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + plusDays);
  return d;
};
const clock = (minutes: number) => new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
const dayLabel = (d: Date) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

/**
 * Customer not at home or asked for another day: the technician picks a new day and time themselves.
 * The job stays with them, the office is told, and a visit already started closes with nothing billed.
 */
export function RescheduleVisit({ job, open, onClose, onDone, visitRunning }: { job: Job; open: boolean; onClose: () => void; onDone?: () => void; visitRunning?: boolean }) {
  const qc = useQueryClient();
  const [reason, setReason] = useState<Reason>('Customer not available');
  const [other, setOther] = useState('');
  const [dayChoice, setDayChoice] = useState<DayChoice>('tomorrow');
  const [picked, setPicked] = useState(() => midnight(2));
  const [slot, setSlot] = useState<string>('600');
  const [minutes, setMinutes] = useState(600);

  const day = dayChoice === 'today' ? midnight() : dayChoice === 'tomorrow' ? midnight(1) : picked;
  const when = new Date(day.getTime() + minutes * 60_000);
  const passed = when.getTime() <= Date.now();
  const why = reason === 'Other reason' ? other.trim() : reason;

  const m = useApiMutation(() => api.post(`/jobs/${job.id}/reschedule-visit`, { scheduled_at: when.toISOString(), reason: why }), {
    toastValidation: false,
    success: `Visit moved to ${schedule(when.toISOString()).text}`,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tech-job', String(job.id)] });
      qc.invalidateQueries({ queryKey: ['tech-jobs'] });
      qc.invalidateQueries({ queryKey: DASHBOARD_KEY });
      qc.invalidateQueries({ queryKey: ['visit'] });
      onClose();
      onDone?.();
    },
  });

  const pickDay = (v: DayChoice) => {
    if (v !== 'pick') return setDayChoice(v);
    DateTimePickerAndroid.open({
      value: picked,
      mode: 'date',
      minimumDate: midnight(),
      maximumDate: midnight(59),
      onChange: (e: DateTimePickerEvent, d?: Date) => {
        if (e.type !== 'set' || !d) return;
        d.setHours(0, 0, 0, 0);
        setPicked(d);
        setDayChoice('pick');
      },
    });
  };
  const pickTime = (v: string) => {
    if (v !== 'other') {
      setSlot(v);
      setMinutes(Number(v));
      return;
    }
    DateTimePickerAndroid.open({
      value: new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60),
      mode: 'time',
      onChange: (e: DateTimePickerEvent, d?: Date) => {
        if (e.type !== 'set' || !d) return;
        const chosen = d.getHours() * 60 + d.getMinutes();
        const preset = SLOTS.find(([k]) => Number(k) === chosen);
        setSlot(preset ? preset[0] : 'other');
        setMinutes(chosen);
      },
    });
  };

  const error = fieldError(m.error, 'job') ?? fieldError(m.error, 'scheduled_at');
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Reschedule visit"
      footer={
        <>
          <Button title="Go back" variant="secondary" style={{ flex: 1 }} onPress={onClose} />
          <Button title="Reschedule" icon="calendar" style={{ flex: 1 }} loading={m.isPending} disabled={passed || why.length < 3} onPress={() => m.mutate(undefined)} />
        </>
      }
    >
      <Muted>Agree a new time with the customer. The job stays with you, and the office is told.</Muted>
      {visitRunning && <Banner tone="info" icon="information-circle-outline" title="The visit you started will close" message="Nothing is billed. Your photos stay for the next visit." />}

      <Field label="Why?" error={fieldError(m.error, 'reason')}>
        <Segmented columns={2} value={reason} onChange={setReason} options={REASONS.map((r) => ({ value: r, label: r }))} />
      </Field>
      {reason === 'Other reason' && <Input maxLength={300} value={other} onChangeText={setOther} placeholder="Write the reason" />}

      <Field label="New day">
        <Segmented columns={3} value={dayChoice} onChange={pickDay} options={[{ value: 'today', label: 'Today' }, { value: 'tomorrow', label: 'Tomorrow' }, { value: 'pick', label: dayChoice === 'pick' ? dayLabel(picked) : 'Pick date', icon: 'calendar-outline' }]} />
      </Field>
      <Field label="Time">
        <Segmented columns={3} value={slot} onChange={pickTime} options={[...SLOTS.map(([value, label]) => ({ value, label })), { value: 'other', label: slot === 'other' ? clock(minutes) : 'Other time', icon: 'time-outline' }]} />
      </Field>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.md, backgroundColor: passed ? colors.redSoft : colors.brandSoft }}>
        <Icon name={passed ? 'alert-circle' : 'calendar'} size={22} color={passed ? colors.red : colors.brand} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '700', fontSize: 16, color: passed ? colors.red : colors.heading }}>{passed ? 'This time has passed' : schedule(when.toISOString()).text}</Text>
          <Muted>{passed ? 'Pick a later day or time.' : 'New visit time'}</Muted>
        </View>
      </View>
      {!!error && <Text style={{ color: colors.red, fontWeight: '600' }}>{error}</Text>}
    </Sheet>
  );
}
