import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { api } from '@/lib/api';
import { fieldError, useApiMutation } from '@/lib/hooks';
import { DASHBOARD_KEY } from '@/lib/punch';
import type { Job } from '@/lib/types';
import { Button, Field, Icon, Input, Muted, Sheet } from '@/components/ui';
import { colors } from '@/components/theme';

/** The customer's second number, to add or correct while the job is open. Goes inside the customer card. */
export function AlternateNumber({ job }: { job: Job }) {
  const [open, setOpen] = useState(false);
  const alt = job.customer?.alt_phone?.trim();
  const closed = ['completed', 'cancelled'].includes(job.status);
  if (closed && !alt) return null;
  return (
    <View style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border }}>
      {alt ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icon name="call-outline" size={20} color={colors.green} />
          <View style={{ flex: 1 }}>
            <Muted style={{ fontSize: 12 }}>Alternate number</Muted>
            <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{alt}</Text>
          </View>
          {!closed && <Button title="Change" size="sm" variant="ghost" onPress={() => setOpen(true)} />}
        </View>
      ) : (
        <Button title="Add alternate number" icon="add-circle" size="sm" variant="secondary" onPress={() => setOpen(true)} />
      )}
      {open && <NumberSheet job={job} current={alt ?? ''} onClose={() => setOpen(false)} />}
    </View>
  );
}

const lastTen = (v: string) => v.replace(/\D/g, '').slice(-10);

export function NumberSheet({ job, current, onClose }: { job: Job; current: string; onClose: () => void }) {
  const [number, setNumber] = useState(current);
  const [tried, setTried] = useState(false);
  const problem = !number
    ? 'Enter the phone number.'
    : !/^\+?\d{10,15}$/.test(number)
      ? 'Enter all 10 digits of the number.'
      : lastTen(number) === lastTen(job.customer?.phone ?? '')
        ? 'This is already the customer’s main number. Enter a different one.'
        : '';
  const m = useApiMutation(() => api.post(`/jobs/${job.id}/alternate-number`, { alt_phone: number }), {
    invalidate: [['tech-job', String(job.id)], ['tech-jobs'], DASHBOARD_KEY],
    toastValidation: false,
    success: 'Alternate number saved',
    onSuccess: onClose,
  });
  const save = () => {
    setTried(true);
    if (!problem) m.mutate(undefined);
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title={current ? 'Change alternate number' : 'Add alternate number'}
      footer={
        <>
          <Button title="Cancel" variant="secondary" style={{ flex: 1 }} onPress={onClose} />
          <Button title="Save number" style={{ flex: 2 }} loading={m.isPending} onPress={save} />
        </>
      }
    >
      <Field label="Phone number" required error={(tried && problem) || fieldError(m.error, 'alt_phone')} hint="Someone else to call if the customer doesn’t answer, such as a family member.">
        <Input value={number} autoFocus keyboardType="phone-pad" maxLength={16} placeholder="e.g. 9876543210" onChangeText={(v) => setNumber(v.replace(/(?!^\+)\D/g, ''))} />
      </Field>
    </Sheet>
  );
}
