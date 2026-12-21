import { useState } from 'react';
import { View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { Text } from '@/components/Text';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { fieldError, useApiMutation } from '@/lib/hooks';
import type { Job } from '@/lib/types';
import { Button, Card, Field, Input, Muted, Sheet } from '@/components/ui';
import { colors } from '@/components/theme';

const FIRST_SHOWN = 3;

/** Notes between the office and the technician on this job, newest first, and a way to add one. */
export function JobNotes({ job }: { job: Job }) {
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState('');
  const [all, setAll] = useState(false);
  const notes = (job.status_history ?? [])
    .filter((h) => h.status === 'note' && h.remarks)
    .sort((a, b) => new Date(b.changed_at).getTime() - new Date(a.changed_at).getTime());
  const m = useApiMutation(() => api.post(`/jobs/${job.id}/notes`, { note: note.trim() }), {
    toastValidation: false,
    success: 'Note sent to the office',
    onSuccess: () => {
      setNote('');
      setAdding(false);
      qc.invalidateQueries({ queryKey: ['tech-job', String(job.id)] });
    },
  });

  return (
    <Card title="Notes" right={<Button title="Add a note" size="sm" variant="ghost" icon="add" onPress={() => setAdding(true)} />}>
      {!notes.length && <Muted>No notes on this job. Add one to tell the office something.</Muted>}
      {(all ? notes : notes.slice(0, FIRST_SHOWN)).map((n, i) => (
        <View key={n.id} style={{ paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, gap: 2 }}>
          <Text style={{ color: colors.text, fontSize: 14 }}>{n.remarks}</Text>
          <Muted style={{ fontSize: 12 }}>{[n.user?.name, dateTime(n.changed_at)].filter(Boolean).join(' · ')}</Muted>
        </View>
      ))}
      {notes.length > FIRST_SHOWN && <Button title={all ? 'Show less' : `Show all ${notes.length}`} size="sm" variant="ghost" onPress={() => setAll((a) => !a)} />}
      <Sheet
        open={adding}
        onClose={() => setAdding(false)}
        title="Add a note"
        footer={
          <>
            <Button title="Cancel" variant="secondary" style={{ flex: 1 }} onPress={() => setAdding(false)} />
            <Button title="Send to office" style={{ flex: 2 }} loading={m.isPending} disabled={!note.trim()} onPress={() => m.mutate(undefined)} />
          </>
        }
      >
        <Field error={fieldError(m.error, 'note')}>
          <Input multiline style={{ minHeight: 110 }} maxLength={500} value={note} onChangeText={setNote} placeholder="What did you find? What did the customer say?" />
        </Field>
      </Sheet>
    </Card>
  );
}
