import { useState } from 'react';
import { Image, Keyboard, View } from 'react-native';
import { enqueueSignature } from '@/lib/uploads';
import type { Job, Visit } from '@/lib/types';
import { toast } from '@/components/toast';
import { Badge, BottomBar, Button, Card, Field, Input, Muted, Screen } from '@/components/ui';
import { SignaturePad } from '@/components/SignaturePad';
import { colors } from '@/components/theme';
import type { CloseVisit } from './useCloseVisit';

/** The customer's side: the satisfaction code (only for a completed visit) and their signature. */
export function SignStep({ c, job, visit }: { c: CloseVisit; job: Job; visit: Visit }) {
  const [signing, setSigning] = useState(false);
  const { form, set, error: e } = c;
  const review = () => {
    const problem = c.passes(['work', 'bill', 'sign']);
    if (problem) {
      toast.error(problem);
      return;
    }
    Keyboard.dismiss();
    c.submit.reset();
    c.setReviewing(true);
  };
  return (
    <>
      <Screen>
        {form.status === 'completed' && (
          <Field label="Customer satisfaction code" error={e('customer_satisfaction_code')} hint="Ask the customer for this code. Leave it empty if they don’t have one.">
            <Input value={form.customer_satisfaction_code} autoCapitalize="characters" autoCorrect={false} maxLength={50} onChangeText={(v) => set('customer_satisfaction_code', v)} />
          </Field>
        )}
        <Card title="Customer signature" right={<Badge text={c.hasSignature ? 'added' : c.needsSignature ? 'required' : 'optional'} tone={c.hasSignature ? 'completed' : c.needsSignature ? 'pending' : 'cancelled'} />}>
          {c.hasSignature ? (
            <View style={{ gap: 6 }}>
              <Image source={{ uri: c.queuedSignature?.uri ?? c.savedSignature?.url }} resizeMode="contain" style={{ height: 120, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff' }} />
              <Muted>
                Signed by {c.queuedSignature?.signerName ?? visit.signer_name ?? 'customer'}
                {c.queuedSignature ? (c.queuedSignature.status === 'failed' ? ' · not uploaded' : ' · uploading…') : ''}
              </Muted>
            </View>
          ) : (
            <Muted style={e('signature') ? { color: colors.red } : undefined}>{e('signature') || 'Hand the phone to the customer to sign once the work is done. It is printed on the invoice.'}</Muted>
          )}
          <Button title={c.hasSignature ? 'Sign again' : 'Take customer signature'} icon="create-outline" variant={c.hasSignature ? 'ghost' : 'secondary'} style={{ marginTop: 12 }} onPress={() => setSigning(true)} />
        </Card>
      </Screen>
      <BottomBar>
        <Button title="Review & complete" size="lg" icon="arrow-forward" style={{ flex: 1 }} onPress={review} />
      </BottomBar>
      <SignaturePad
        open={signing}
        defaultName={job.customer?.name}
        onClose={() => setSigning(false)}
        onSave={(png, name) => {
          enqueueSignature(visit.id, png, name);
          setSigning(false);
          c.setLocal((l) => ({ ...l, signature: '' }));
          toast.success('Signature saved');
        }}
      />
    </>
  );
}
