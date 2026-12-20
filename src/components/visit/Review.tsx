import { type ReactNode } from 'react';
import { Image, Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { label, METHOD_LABEL, money, toMinor } from '@/lib/format';
import type { Visit } from '@/lib/types';
import { BottomBar, Button, Icon, Muted, Row, Screen, type IconName } from '@/components/ui';
import { colors, radius } from '@/components/theme';
import { partsCount } from './SpareParts';
import type { Step } from './StepStrip';
import { RESULT_LABEL, type CloseVisit } from './useCloseVisit';

/** Everything on one screen before the visit closes; tap a block to go and change it. */
export function Review({ c, visit, goTo }: { c: CloseVisit; visit: Visit; goTo: (s: Step) => void }) {
  const { form, cancelling, uploads } = c;
  const edit = (s: Step) => () => {
    if (c.submit.isPending) return;
    c.setReviewing(false);
    goTo(s);
  };
  const photos = [...(visit.images ?? []).filter((p) => p.type !== 'signature').map((p) => p.url), ...uploads.filter((u) => u.kind === 'image').map((u) => u.uri)];
  const actionName = c.lookups?.action_taken_options.find((a) => String(a.id) === form.action_taken_id)?.name;
  const parts = partsCount(visit);
  const title = c.waitingUploads
    ? 'Finishing uploads…'
    : form.status === 'completed'
      ? c.total > 0 ? 'Generate invoice' : 'Complete visit'
      : form.status === 'pending' ? 'Save as pending' : form.status === 'part_pending' ? 'Save as part pending' : 'Send for approval';
  return (
    <>
      <Screen>
        <View style={{ gap: 2 }}>
          <Text style={{ fontSize: 22, fontWeight: '800', color: colors.heading }}>{cancelling ? 'Review cancellation' : 'Review & complete'}</Text>
          <Muted>The visit can’t be edited afterwards. Tap a block to change it.</Muted>
        </View>

        <Block icon="construct-outline" title="Work done" onPress={edit('work')}>
          <Row k="Visit result" v={RESULT_LABEL[form.status]} strong />
          {!cancelling && <Row k="Action taken" v={actionName ?? '—'} />}
          <View style={{ gap: 2, paddingVertical: 4 }}>
            <Muted>{cancelling ? 'Reason' : 'Service summary'}</Muted>
            <Text style={{ color: colors.text, fontSize: 14 }}>{form.service_summary.trim()}</Text>
          </View>
        </Block>

        {!cancelling && (
          <Block icon="receipt-outline" title="Bill" right={money(c.billTotal)} onPress={edit('bill')}>
            {c.lines.map((l) => (
              <Row key={l.key} k={l.description} v={money(toMinor(l.amount))} />
            ))}
            {parts > 0 && <Row k={`Spare parts (${parts})`} v={money(c.spares)} />}
            {c.discount > 0 && <Row k="Discount by the office" v={`− ${money(c.discount)}`} />}
            {c.tax > 0 && <Row k="GST added" v={money(c.tax)} />}
            {c.total > 0 ? <Row k="Bill type" v={c.gst ? (c.inclusive ? 'GST, included in the prices' : 'GST, added on top') : 'Non-GST bill'} /> : <Muted>Nothing to bill on this visit.</Muted>}
          </Block>
        )}

        {!cancelling && c.due > 0 && (
          <Block icon="wallet-outline" title="Payment" right={money(c.due)} onPress={edit('bill')}>
            {c.earlierDue > 0 && <Row k="Includes earlier unpaid bills" v={money(c.earlierDue)} vStyle={{ color: colors.amber }} />}
            <Row k="Paid by" v={METHOD_LABEL[form.payment_method] ?? label(form.payment_method)} />
            {c.both && <Row k="Cash received" v={money(c.split.cash)} />}
            {c.both && <Row k="UPI received" v={money(c.split.upi)} />}
            <Row k={c.both ? 'Total received' : 'Collected now'} v={money(c.collected)} strong vStyle={{ color: colors.green }} />
            {c.collected < c.due && <Row k="Stays on the customer’s account" v={money(c.due - c.collected)} vStyle={{ color: colors.amber }} />}
            {!!form.payment_reference.trim() && <Row k="Reference" v={form.payment_reference.trim()} />}
          </Block>
        )}

        {!cancelling && (
          <Block icon="create-outline" title="Sign-off" onPress={edit('sign')}>
            <Row k="Customer signature" v={c.hasSignature ? 'Added' : 'Not taken'} vStyle={{ color: c.hasSignature ? colors.green : colors.muted }} />
            {form.status === 'completed' && <Row k="Satisfaction code" v={form.customer_satisfaction_code.trim() || 'Not given'} />}
          </Block>
        )}

        <Block icon="camera-outline" title={`Photos (${photos.length})`} onPress={edit('photos')}>
          {photos.length > 0 ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {photos.slice(0, 4).map((uri) => (
                <Image key={uri} source={{ uri }} style={{ flex: 1, maxWidth: 90, height: 64, borderRadius: 8, backgroundColor: colors.border }} />
              ))}
            </View>
          ) : (
            <Muted>No photos on this visit.</Muted>
          )}
        </Block>

        {uploads.length > 0 && (
          <Muted style={{ textAlign: 'center' }}>
            {uploads.some((u) => u.status === 'failed')
              ? 'An upload was refused by the server. Open the Photos page to retry or remove it.'
              : `${uploads.length} upload${uploads.length > 1 ? 's' : ''} still going. The visit closes as soon as ${uploads.length > 1 ? 'they finish' : 'it finishes'}.`}
          </Muted>
        )}
      </Screen>
      <BottomBar>
        <Button title="Edit" variant="secondary" size="lg" style={{ flex: 1 }} disabled={c.submit.isPending} onPress={() => c.setReviewing(false)} />
        <Button
          title={title}
          size="lg"
          variant={cancelling ? 'danger' : 'primary'}
          icon={form.status === 'completed' ? 'document-text-outline' : 'checkmark-circle'}
          loading={c.submit.isPending}
          style={{ flex: 2.4 }}
          onPress={() => c.submit.mutate(undefined)}
        />
      </BottomBar>
    </>
  );
}

function Block({ icon, title, right, onPress, children }: { icon: IconName; title: string; right?: string; onPress: () => void; children?: ReactNode }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Change ${title.toLowerCase()}`}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1, backgroundColor: colors.card, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 8 })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={17} color={colors.brand} />
        </View>
        <Text style={{ flex: 1, fontWeight: '700', color: colors.text, fontSize: 15 }}>{title}</Text>
        {!!right && <Text style={{ fontWeight: '800', color: colors.text, fontSize: 16 }}>{right}</Text>}
        <Icon name="pencil" size={16} color={colors.brand} />
      </View>
      <View>{children}</View>
    </Pressable>
  );
}
