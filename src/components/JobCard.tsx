import { memo, useState, type ReactElement } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Text } from '@/components/Text';
import { callAge, date, label, schedule } from '@/lib/format';
import { NumberSheet } from '@/components/AlternateNumber';
import { brandOf, modelOf, productTypeOf } from '@/components/JobDetails';
import type { Job } from '@/lib/types';
import { Badge, Icon, type IconName } from '@/components/ui';
import { colors, radius } from '@/components/theme';

const CALL_TYPE: Record<string, string> = { crm_call: 'CRM call', walk_in: 'Walk-in', referral: 'Referral', portal: 'Customer portal' };

/** Visit time, made prominent: red when overdue, blue for today. */
export function ScheduleChip({ job, size = 'md' }: { job: Job; size?: 'md' | 'lg' }) {
  const s = schedule(job.scheduled_at);
  const finished = ['completed', 'cancelled'].includes(job.status);
  const overdue = !finished && s.when === 'past';
  const tone = overdue ? { fg: colors.red, bg: colors.redSoft } : s.when === 'today' && !finished ? { fg: colors.brand, bg: colors.brandSoft } : { fg: colors.text, bg: colors.chip };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: tone.bg, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: size === 'lg' ? 8 : 5 }}>
      <Icon name={overdue ? 'alert-circle' : 'calendar'} size={size === 'lg' ? 18 : 15} color={tone.fg} />
      <Text style={{ color: tone.fg, fontWeight: '700', fontSize: size === 'lg' ? 16 : 13 }}>
        {overdue ? 'Overdue · ' : ''}
        {s.text}
      </Text>
    </View>
  );
}

function Tag({ icon, text, tone = colors.muted, bg = colors.chip }: { icon?: IconName; text: string; tone?: string; bg?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: bg, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
      {icon && <Icon name={icon} size={12} color={tone} />}
      <Text style={{ color: tone, fontSize: 12, fontWeight: '600' }}>{text}</Text>
    </View>
  );
}

/** Call type, service type, warranty and purchase date as small tags. */
export function JobTags({ job }: { job: Job }) {
  const p = job.customer_product;
  const tags: ReactElement[] = [];
  tags.push(<Tag key="call" icon="call-outline" text={CALL_TYPE[job.call_type] ?? label(job.call_type)} />);
  if (job.service_type) tags.push(<Tag key="svc" icon={job.service_type === 'on_site' ? 'home-outline' : job.service_type === 'tele_call' ? 'headset-outline' : 'business-outline'} text={label(job.service_type)} />);
  if (p) {
    if (p.under_warranty) tags.push(<Tag key="w" icon="shield-checkmark" text={`${p.warranty_type === 'amc' ? 'AMC' : p.warranty_type === 'extended' ? 'Extended warranty' : 'In warranty'}${p.warranty_expiry ? ` till ${date(p.warranty_expiry)}` : ''}`} tone={colors.green} bg={colors.greenSoft} />);
    else if (p.warranty_type || p.warranty_expiry) tags.push(<Tag key="w" icon="shield-outline" text="Out of warranty" tone={colors.amber} bg={colors.amberSoft} />);
    if (p.purchase_date) tags.push(<Tag key="pd" icon="bag-handle-outline" text={`Bought ${date(p.purchase_date)}`} />);
  }
  if (job.needs_resume_approval) tags.push(<Tag key="resume" icon="hourglass-outline" text={job.resume_requested_at ? 'Asked office to resume' : 'Needs office approval'} tone={colors.amber} bg={colors.amberSoft} />);
  // Only known when the job came with the customer's coordinates.
  if (job.customer?.lat === null && !['completed', 'cancelled'].includes(job.status)) tags.push(<Tag key="loc" icon="location-outline" text="Location missing" tone={colors.amber} bg={colors.amberSoft} />);
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{tags}</View>;
}

/** Area (service location, or city + PIN) in bold, then the street address. */
export function JobAddress({ job, lines = 2 }: { job: Job; lines?: number }) {
  const c = job.customer;
  const area = [job.service_location?.name ?? c?.city, c?.pincode].filter(Boolean).join(' · ');
  return (
    <View style={{ flexDirection: 'row', gap: 8, backgroundColor: colors.bg, borderRadius: radius.sm, padding: 10 }}>
      <Icon name="location" size={18} color={colors.brand} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontWeight: '700' }} numberOfLines={1}>{area || 'Area not set'}</Text>
        <Text style={{ color: colors.muted, fontSize: 13 }} numberOfLines={lines}>{c?.address || 'No address on record'}</Text>
      </View>
    </View>
  );
}

/** Google Maps link: the customer's pin when known, otherwise a search on their address. */
export function jobMapUrl(job: Job): string | null {
  const c = job.customer;
  if (c?.lat != null && c?.lng != null) return `https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}`;
  const addr = [c?.address, job.service_location?.name ?? c?.city, c?.pincode].filter(Boolean).join(', ');
  return addr ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr)}` : null;
}

function ActionPill({ icon, text, color, bg, onPress }: { icon: IconName; text: string; color: string; bg: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={text} style={({ pressed }) => ({ flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: bg, borderRadius: radius.sm, paddingHorizontal: 4, opacity: pressed ? 0.6 : 1 })}>
      <Icon name={icon} size={17} color={color} />
      <Text numberOfLines={1} style={{ color, fontWeight: '700', fontSize: 13, flexShrink: 1 }}>{text}</Text>
    </Pressable>
  );
}

/** One of the customer's numbers: tap to call it. */
function NumberPill({ title, number, onPress }: { title: string; number: string | null; onPress: () => void }) {
  const fg = number ? colors.green : colors.brand;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={number ? `Call ${title.toLowerCase()} ${number}` : 'Add alternate number'} style={({ pressed }) => ({ flex: 1, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: radius.sm, paddingHorizontal: 10, backgroundColor: number ? colors.greenSoft : 'transparent', borderWidth: 1, borderStyle: number ? 'solid' : 'dashed', borderColor: number ? colors.greenSoft : colors.inputBorder, opacity: pressed ? 0.6 : 1 })}>
      <Icon name={number ? 'call' : 'add-circle'} size={18} color={fg} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ fontSize: 11, color: colors.muted }}>{number ? title : 'Alternate number'}</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: 14, fontWeight: '700', color: fg }}>{number ?? 'Add'}</Text>
      </View>
    </Pressable>
  );
}

/** Both numbers to call, side by side, then WhatsApp and Directions. They handle their own taps, so the card doesn't open. */
export function JobActions({ job }: { job: Job }) {
  const phone = job.customer?.phone?.trim();
  // The customer's second number: often a family member who is at home when the customer isn't.
  const alt = job.customer?.alt_phone?.trim();
  const map = jobMapUrl(job);
  const [adding, setAdding] = useState(false);
  const closed = ['completed', 'cancelled'].includes(job.status); // nothing more can be added to it
  const wa = phone ? (phone.replace(/\D/g, '').length === 10 ? '91' + phone.replace(/\D/g, '') : phone.replace(/\D/g, '')) : '';
  const dial = (number: string) => Linking.openURL(`tel:${number}`).catch(() => undefined);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {phone && <NumberPill title="Main number" number={phone} onPress={() => dial(phone)} />}
        {(alt || !closed) && <NumberPill title="Alternate number" number={alt || null} onPress={() => (alt ? dial(alt) : setAdding(true))} />}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {phone && <ActionPill icon="logo-whatsapp" text="WhatsApp" color={colors.whatsapp} bg={colors.greenSoft} onPress={() => Linking.openURL(`https://wa.me/${wa}`).catch(() => undefined)} />}
        {map && <ActionPill icon="navigate" text="Directions" color={colors.brand} bg={colors.brandSoft} onPress={() => Linking.openURL(map).catch(() => undefined)} />}
      </View>
      {adding && <NumberSheet job={job} current="" onClose={() => setAdding(false)} />}
    </View>
  );
}

/** Every card has a red outline and shadow, so a technician sees where one job ends and the next begins. Memoised: a list redraws only the cards whose job changed, not all of them on every refresh. */
export const JobCard = memo(function JobCard({ job: j }: { job: Job }) {
  const p = j.customer_product;
  const c = j.customer;
  // Brand · product type · model, as the office's job form names them.
  const product = [brandOf(p), productTypeOf(p) ?? j.product_category, modelOf(p)].filter(Boolean).join(' · ');
  const serial = p?.serial_no || p?.outdoor_serial_no;
  const old = (j.call_age_days ?? 0) >= 7 ? colors.red : (j.call_age_days ?? 0) >= 3 ? colors.amber : colors.muted;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/job/[id]', params: { id: j.id } })}
      style={({ pressed }) => ({ backgroundColor: pressed ? colors.bg : colors.card, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.redBorder, boxShadow: '0px 4px 14px rgba(220, 38, 38, 0.22)', padding: 14, gap: 10 })}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <View style={{ flexShrink: 1 }}>
          <Text style={{ fontWeight: '700', color: colors.text }}>{j.crm_call_id}</Text>
          {j.call_age_days != null && !['completed', 'cancelled'].includes(j.status) && <Text style={{ fontSize: 12, fontWeight: '600', color: old }}>{callAge(j.call_age_days)}</Text>}
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {j.priority === 'high' && <Badge text="high" />}
          <Badge text={j.status} />
        </View>
      </View>

      <ScheduleChip job={j} />

      <View style={{ gap: 3 }}>
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16 }} numberOfLines={1}>
          {c?.name}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Icon name="construct-outline" size={14} color={colors.red} />
          <Text style={{ color: colors.text, fontWeight: '600', flex: 1 }} numberOfLines={1}>
            {j.complaint_type?.name ?? 'Service'}
          </Text>
        </View>
        {product ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Icon name="cube-outline" size={14} color={colors.muted} />
            <Text style={{ color: colors.muted, fontSize: 13, flex: 1 }} numberOfLines={1}>{product}</Text>
          </View>
        ) : null}
        {serial ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Icon name="barcode-outline" size={14} color={colors.muted} />
            <Text style={{ color: colors.muted, fontSize: 13, flex: 1 }} numberOfLines={1}>{serial}</Text>
          </View>
        ) : null}
      </View>

      <JobAddress job={j} />

      <JobTags job={j} />

      <JobActions job={j} />
    </Pressable>
  );
});
