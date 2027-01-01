import { useState } from 'react';
import { Text } from '@/components/Text';
import { Banner, BottomBar, Button, Field, Input, PickBox, PickSheet, Screen, Segmented } from '@/components/ui';
import { toast } from '@/components/toast';
import { VoiceNotes } from '@/components/VoiceNotes';
import { colors } from '@/components/theme';
import { RESULT_LABEL, type CloseVisit } from './useCloseVisit';

/** How the visit ended, what was done, and a summary in the technician's words. */
export function WorkStep({ c, stockParts, earlierSummary, onNext, onCancelReview, onReschedule }: { c: CloseVisit; stockParts: number; /** Written on the last visit: it starts this one. */ earlierSummary?: string | null; onNext: () => void; onCancelReview: () => void; /** Customer not available: move the visit instead. */ onReschedule: () => void }) {
  const [pickAction, setPickAction] = useState(false);
  const { form, set, error: e, cancelling } = c;
  const actions = c.lookups?.action_taken_options ?? [];
  const next = () => {
    const problem = c.passes(['work']);
    if (problem) {
      toast.error(problem);
    } else if (cancelling) {
      onCancelReview();
    } else {
      c.saveSummary();
      onNext();
    }
  };
  return (
    <>
      <Screen>
        <Field label="How did the visit end?" required error={e('status')}>
          <Segmented<string>
            columns={2}
            value={form.status}
            onChange={(v) => (v === 'reschedule' ? onReschedule() : set('status', v as typeof form.status))}
            options={[...(['completed', 'pending', 'part_pending', 'cancelled'] as const).map((value) => ({ value, label: RESULT_LABEL[value] })), { value: 'reschedule', label: 'Reschedule', icon: 'calendar-outline' as const }]}
          />
        </Field>
        {cancelling && (
          <Banner tone="danger" icon="hourglass-outline" title="The office must approve this" message="The job stays open until they decide. Nothing is billed on this visit.">
            {stockParts > 0 && <Text style={{ color: colors.red, fontWeight: '700' }}>Remove the {stockParts > 1 ? `${stockParts} parts` : 'part'} taken from stock on the Spare parts page first.</Text>}
          </Banner>
        )}
        {cancelling && (
          <Banner tone="info" icon="calendar-outline" title="Customer not available?" message="Don’t cancel. Reschedule the visit to another day instead.">
            <Button title="Reschedule visit" variant="secondary" size="sm" icon="calendar-outline" onPress={onReschedule} />
          </Banner>
        )}
        {(form.status === 'pending' || form.status === 'part_pending') && (
          <Banner tone="info" icon="information-circle-outline" title="The job stays with you" message="To go back for the next visit, ask the office to approve it from the job screen." />
        )}
        {/* Only mounted when asked for: the photos page has its own recorder. The server may ask too, if the setting changed since sign-in. */}
        {form.status === 'pending' && (c.needsVoice || !!e('voice')) && (
          <Field label="Voice note: why is it pending?" required error={c.hasVoice ? undefined : e('voice')} hint={c.hasVoice ? undefined : 'Tap record and say why the job can’t be finished today.'}>
            <VoiceNotes visit={c.visit} />
          </Field>
        )}
        {!cancelling && (
          <Field label="Action taken" required={form.status === 'completed'} error={e('action_taken_id')}>
            <PickBox icon="construct-outline" value={actions.find((a) => String(a.id) === form.action_taken_id)?.name} placeholder="Choose what you did" invalid={!!e('action_taken_id')} onPress={() => setPickAction(true)} />
          </Field>
        )}
        <Field
          label={cancelling ? 'Reason for cancelling' : 'Service summary'}
          required
          error={e('service_summary')}
          hint={!!earlierSummary && form.service_summary.trim() === earlierSummary.trim() ? 'This is from the last visit. Write what you did this time.' : cancelling ? 'At least 10 characters, so the office can decide.' : form.status === 'part_pending' ? 'Write which part is needed, so the office can order it.' : undefined}
        >
          <Input
            multiline
            maxLength={2000}
            style={{ minHeight: 120 }}
            value={form.service_summary}
            invalid={!!e('service_summary')}
            onChangeText={(v) => set('service_summary', v)}
            placeholder={cancelling ? 'Why should this job be cancelled?' : 'What was checked and done, advice given…'}
          />
        </Field>
      </Screen>
      <BottomBar>
        <Button title={cancelling ? 'Review cancellation' : 'Next: Bill'} size="lg" variant={cancelling ? 'danger' : 'primary'} icon="arrow-forward" style={{ flex: 1 }} onPress={next} />
      </BottomBar>
      <PickSheet open={pickAction} onClose={() => setPickAction(false)} title="Action taken" searchPlaceholder="Search actions" options={actions.map((a) => ({ value: String(a.id), label: a.name }))} value={form.action_taken_id} onPick={(v) => set('action_taken_id', v)} />
    </>
  );
}
