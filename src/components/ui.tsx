import { useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import DateTimePicker, { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { FONT, Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ApiError } from '@/lib/api';
import { useConnectivity } from '@/lib/connectivity';
import { label } from '@/lib/format';
import { colors, onSchemeChange, radius, shadow, statusTone } from './theme';

export type IconName = keyof typeof Ionicons.glyphMap;

export function Icon({ name, size = 20, color = colors.text }: { name: IconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} />;
}

/** Scrollable screen body with pull-to-refresh. */
// `headerless`: no navigation header above (e.g. the forced password screen), so the keyboard offset is only the status bar.
export function Screen({ children, refreshing, onRefresh, padded = true, style, headerless }: { children: ReactNode; refreshing?: boolean; onRefresh?: () => void; padded?: boolean; style?: StyleProp<ViewStyle>; headerless?: boolean }) {
  const insets = useSafeAreaInsets();
  const box = useRef<View>(null);
  // How far down the window this view starts: the status bar and header, and whatever else sits above it (a visit's
  // timer and steps). Assuming only the header left the number pad covering the field being typed in.
  const header = insets.top + (headerless ? 0 : 56);
  const [top, setTop] = useState(header);
  return (
    <View ref={box} style={{ flex: 1 }} onLayout={() => box.current?.measureInWindow((_x, y) => setTop(Math.max(header, Math.round(y))))}>
    {/* Android draws edge to edge, so the window no longer shrinks for the keyboard: pad on both platforms. */}
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior="padding" keyboardVerticalOffset={top}>
      <ScrollView
        // Clear of the phone's own buttons (three-button navigation is tall on some Samsung phones).
        contentContainerStyle={[padded && { padding: 16, paddingBottom: 32 + insets.bottom }, { gap: 12 }, style]}
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} colors={[colors.brand]} /> : undefined}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
    </View>
  );
}

export function Card({ children, title, right, style, padded = true }: { children: ReactNode; title?: string; right?: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  return (
    <View style={[styles.card, style]}>
      {(title || right) && (
        <View style={[styles.cardHead, !padded && { paddingHorizontal: 16 }]}>
          {title ? <Text style={styles.cardTitle}>{title}</Text> : <View />}
          {right}
        </View>
      )}
      <View style={padded ? { padding: 16, paddingTop: title || right ? 0 : 16 } : undefined}>{children}</View>
    </View>
  );
}

/** A card that shows one line until it is tapped. `always` stays in view: something still to do shouldn't be hidden. */
export function Fold({ title, detail, detailColor, right, always, children }: { title: string; detail?: string; detailColor?: string; right?: string; always?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.card}>
      <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${title}${right ? `, ${right}` : ''}. ${open ? 'Hide' : 'Show'} details`} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16, opacity: pressed ? 0.6 : 1 })}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.cardTitle}>{title}</Text>
          {!!detail && <Text style={{ fontSize: 13, color: detailColor ?? colors.muted, fontWeight: detailColor ? '700' : '400' }}>{detail}</Text>}
        </View>
        {!!right && <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text }}>{right}</Text>}
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.muted} />
      </Pressable>
      {open && <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>{children}</View>}
      {!!always && <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>{always}</View>}
    </View>
  );
}

type Variant = 'primary' | 'secondary' | 'success' | 'danger' | 'ghost';

export function Button({
  title, onPress, variant = 'primary', icon, loading, disabled, size = 'md', style,
}: { title: string; onPress?: () => void; variant?: Variant; icon?: IconName; loading?: boolean; disabled?: boolean; size?: 'sm' | 'md' | 'lg'; style?: StyleProp<ViewStyle> }) {
  const v = {
    primary: { bg: colors.primaryBg, fg: colors.onBrand, border: colors.primaryBg },
    secondary: { bg: colors.card, fg: colors.text, border: colors.border },
    success: { bg: colors.successBg, fg: colors.onBrand, border: colors.successBg },
    danger: { bg: colors.dangerBg, fg: colors.onBrand, border: colors.dangerBg },
    ghost: { bg: 'transparent', fg: colors.brand, border: 'transparent' },
  }[variant];
  const h = { sm: 36, md: 46, lg: 54 }[size];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { height: h, backgroundColor: v.bg, borderColor: v.border, opacity: disabled ? 0.5 : pressed ? 0.85 : 1, paddingHorizontal: size === 'sm' ? 12 : 16 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={v.fg} /> : icon ? <Ionicons name={icon} size={size === 'sm' ? 16 : 20} color={v.fg} /> : null}
      <Text style={{ color: v.fg, fontWeight: '600', fontSize: size === 'sm' ? 13 : size === 'lg' ? 17 : 15 }}>{title}</Text>
    </Pressable>
  );
}

export function Field({ label: text, error, hint, children, required }: { label?: string; error?: string; hint?: string; children: ReactNode; required?: boolean }) {
  return (
    <View style={{ gap: 6 }}>
      {text && (
        <Text style={styles.label}>
          {text}
          {required && <Text style={{ color: colors.red }}> *</Text>}
        </Text>
      )}
      {children}
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Input(props: TextInputProps & { invalid?: boolean }) {
  const { invalid, style, multiline, ...rest } = props;
  return (
    <TextInput
      placeholderTextColor={colors.faint}
      {...rest}
      multiline={multiline}
      style={[styles.input, multiline && { height: undefined, minHeight: 84, paddingTop: 12, textAlignVertical: 'top' }, invalid && { borderColor: colors.red }, style]}
    />
  );
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const toIsoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromIsoDate = (s: string) => (ISO_DATE.test(s) ? new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10))) : new Date());

/** A date (YYYY-MM-DD) picked from the phone's calendar. Tapping the box opens it; there is no keyboard. */
/** Android's calendar, opened straight from a button. Nothing happens when it is cancelled. */
export function openDatePicker(value: string, onPick: (v: string) => void, limits?: { minimumDate?: Date; maximumDate?: Date }) {
  DateTimePickerAndroid.open({ value: fromIsoDate(value), mode: 'date', ...limits, onChange: (e: DateTimePickerEvent, d?: Date) => e.type === 'set' && d && onPick(toIsoDate(d)) });
}

export function DateField({ value, onChange, invalid, placeholder = 'Select date', minimumDate, maximumDate }: {
  value: string; onChange: (v: string) => void; invalid?: boolean; placeholder?: string; minimumDate?: Date; maximumDate?: Date;
}) {
  const [iosOpen, setIosOpen] = useState(false);
  const [iosDate, setIosDate] = useState(() => fromIsoDate(value));
  const open = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({ value: fromIsoDate(value), mode: 'date', minimumDate, maximumDate, onChange: (_e: DateTimePickerEvent, d?: Date) => d && onChange(toIsoDate(d)) });
    } else {
      setIosDate(fromIsoDate(value));
      setIosOpen(true);
    }
  };
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={value ? `Date ${value}. Change` : 'Pick a date'}
        style={[styles.input, { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, invalid && { borderColor: colors.red }]}
      >
        <Text style={{ fontSize: 16, color: value ? colors.text : colors.faint }}>{value || placeholder}</Text>
        {!!value && (
          <Pressable onPress={() => onChange('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear the date">
            <Ionicons name="close-circle" size={20} color={colors.faint} />
          </Pressable>
        )}
      </Pressable>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel="Pick a date"
        style={({ pressed }) => ({ width: 48, height: 48, borderRadius: radius.sm + 2, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}
      >
        <Ionicons name="calendar-outline" size={22} color={colors.onBrand} />
      </Pressable>
      {iosOpen && (
        <Modal transparent animationType="fade" onRequestClose={() => setIosOpen(false)}>
          <Pressable style={styles.backdrop} onPress={() => setIosOpen(false)} />
          <View style={[styles.sheet, { padding: 16, gap: 8 }]}>
            <DateTimePicker value={iosDate} mode="date" display="inline" minimumDate={minimumDate} maximumDate={maximumDate} onChange={(_e, d) => d && setIosDate(d)} />
            <Button title="Use this date" onPress={() => { onChange(toIsoDate(iosDate)); setIosOpen(false); }} />
          </View>
        </Modal>
      )}
    </View>
  );
}

/** Row of mutually exclusive choices (status filter, payment method, service type…). */
export function Segmented<T extends string>({ value, onChange, options, columns }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; icon?: IconName; count?: number }[]; columns?: number }) {
  const cell = columns ? { flexBasis: `${100 / columns - 2}%` as const, flexGrow: 1 } : null;
  // Empty cells fill a short last row, so its buttons stay the same width as the rows above.
  const spare = columns ? (columns - (options.length % columns)) % columns : 0;
  return (
    <View style={[styles.segmented, columns ? { flexWrap: 'wrap' } : null]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.segment, cell, on && styles.segmentOn]}
          >
            {o.icon && <Ionicons name={o.icon} size={18} color={on ? colors.brand : colors.muted} />}
            <Text style={[styles.segmentText, on && { color: colors.brand }]} numberOfLines={1}>
              {o.label}
              {o.count !== undefined ? ` ${o.count}` : ''}
            </Text>
          </Pressable>
        );
      })}
      {Array.from({ length: spare }, (_, i) => (
        <View key={i} style={cell} />
      ))}
    </View>
  );
}

export function Badge({ text, tone }: { text: string; tone?: string }) {
  const t = statusTone[tone ?? text] ?? { fg: colors.muted, bg: colors.chip };
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }]}>
      <Text style={{ color: t.fg, fontSize: 12, fontWeight: '600' }}>{label(text)}</Text>
    </View>
  );
}

export function Row({ k, v, strong, vStyle }: { k: string; v: ReactNode; strong?: boolean; vStyle?: StyleProp<TextStyle> }) {
  return (
    <View style={styles.row}>
      <Text style={{ color: colors.muted, fontSize: 14, flexShrink: 1 }}>{k}</Text>
      {typeof v === 'string' || typeof v === 'number' ? <Text style={[{ color: colors.text, fontSize: 14, fontWeight: strong ? '700' : '400', textAlign: 'right', flexShrink: 1 }, vStyle]}>{v}</Text> : v}
    </View>
  );
}

/** A message that needs attention, with room for an action underneath. */
export function Banner({ tone = 'warn', icon, title, message, children }: { tone?: 'warn' | 'danger' | 'info'; icon?: IconName; title: string; message?: string | null; children?: ReactNode }) {
  const t = { warn: { fg: colors.amber, bg: colors.amberSoft, line: colors.amberBorder }, danger: { fg: colors.red, bg: colors.redSoft, line: colors.red + '40' }, info: { fg: colors.brand, bg: colors.brandSoft, line: colors.brand + '40' } }[tone];
  return (
    <View style={{ backgroundColor: t.bg, borderColor: t.line, borderWidth: 1, borderRadius: radius.md, padding: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {icon && <Ionicons name={icon} size={20} color={t.fg} />}
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: t.fg, fontWeight: '700' }}>{title}</Text>
          {message ? <Text style={{ color: t.fg, fontSize: 13 }}>{message}</Text> : null}
        </View>
      </View>
      {children}
    </View>
  );
}

/** Boxes that open a list: what was chosen, or a prompt. */
export function PickBox({ value, placeholder, onPress, invalid, icon }: { value?: string | null; placeholder: string; onPress: () => void; invalid?: boolean; icon?: IconName }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={value ? `${value}. Change` : placeholder}
      style={({ pressed }) => [styles.input, { height: undefined, minHeight: 48, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 10 }, invalid && { borderColor: colors.red }, pressed && { borderColor: colors.brand }]}
    >
      {icon && <Ionicons name={icon} size={18} color={value ? colors.brand : colors.faint} />}
      <Text style={{ flex: 1, fontSize: 16, color: value ? colors.text : colors.faint }}>{value || placeholder}</Text>
      <Ionicons name="chevron-down" size={18} color={colors.faint} />
    </Pressable>
  );
}

export interface PickOption { value: string; label: string; detail?: string; right?: string }

/**
 * A list to pick one from, with a search box once it is long enough to need one. `extra` sits on top (e.g. "Not linked
 * to a job"); `onCustom` offers what was typed when the list doesn't have it.
 */
export function PickSheet({ open, onClose, title, options, value, onPick, searchPlaceholder = 'Search', emptyText = 'Nothing here yet.', extra, customLabel, onCustom, loading }: {
  open: boolean; onClose: () => void; title: string; options: PickOption[]; value?: string; onPick: (value: string) => void;
  searchPlaceholder?: string; emptyText?: string; extra?: PickOption; customLabel?: (typed: string) => string; onCustom?: (typed: string) => void; loading?: boolean;
}) {
  const [search, setSearch] = useState('');
  const close = () => {
    setSearch('');
    onClose();
  };
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const list = options.filter((o) => words.every((w) => `${o.label} ${o.detail ?? ''}`.toLowerCase().includes(w)));
  const row = (o: PickOption, first: boolean) => {
    const on = o.value === value;
    return (
      <Pressable
        key={o.value}
        onPress={() => { onPick(o.value); close(); }}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 13, minHeight: 48, borderTopWidth: first ? 0 : 1, borderTopColor: colors.border, backgroundColor: pressed || on ? colors.brandSoft : 'transparent' })}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 16, fontWeight: on ? '700' : '500', color: on ? colors.brand : colors.text }}>{o.label}</Text>
          {!!o.detail && <Muted>{o.detail}</Muted>}
        </View>
        {!!o.right && <Text style={{ fontWeight: '600', color: colors.textSoft }}>{o.right}</Text>}
        {on && <Ionicons name="checkmark" size={20} color={colors.brand} />}
      </Pressable>
    );
  };
  return (
    <Sheet
      open={open}
      onClose={close}
      title={title}
      top={options.length > 6 || onCustom ? <Input value={search} onChangeText={setSearch} placeholder={searchPlaceholder} autoCorrect={false} accessibilityLabel={searchPlaceholder} /> : undefined}
    >
      <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: 'hidden' }}>
        {extra && !words.length && row(extra, true)}
        {list.map((o, i) => row(o, i === 0 && !(extra && !words.length)))}
        {onCustom && customLabel && (
          <Pressable onPress={() => { onCustom(search.trim()); close(); }} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 13, minHeight: 48, borderTopWidth: list.length ? 1 : 0, borderTopColor: colors.border, backgroundColor: pressed ? colors.brandSoft : 'transparent' })}>
            <Ionicons name="add-circle-outline" size={20} color={colors.brand} />
            <Text style={{ flex: 1, fontSize: 16, fontWeight: '600', color: colors.brand }}>{customLabel(search.trim())}</Text>
          </Pressable>
        )}
        {!list.length && !onCustom && <Muted style={{ padding: 16 }}>{loading ? 'Loading…' : words.length ? `Nothing matches “${search.trim()}”.` : emptyText}</Muted>}
      </View>
    </Sheet>
  );
}

const FLOW = [{ key: 'job', label: 'Job' }, { key: 'check', label: 'Check' }, { key: 'service', label: 'Service' }, { key: 'complete', label: 'Complete' }] as const;

/** Where the technician is on a job: Job → Check → Service → Complete. */
export function FlowSteps({ current }: { current: (typeof FLOW)[number]['key'] }) {
  const at = FLOW.findIndex((s) => s.key === current);
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={`Step ${at + 1} of ${FLOW.length}: ${FLOW[at]?.label}`} style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
      {FLOW.map((s, i) => {
        const done = i < at;
        const on = i === at;
        return (
          <View key={s.key} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
            <View style={{ alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1, height: 2, backgroundColor: i === 0 ? 'transparent' : i <= at ? colors.brand : colors.border }} />
              <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: done || on ? colors.brand : colors.chip }}>
                {done ? <Ionicons name="checkmark" size={14} color={colors.onBrand} /> : <Text style={{ fontSize: 12, fontWeight: '700', color: on ? colors.onBrand : colors.muted }}>{i + 1}</Text>}
              </View>
              <View style={{ flex: 1, height: 2, backgroundColor: i === FLOW.length - 1 ? 'transparent' : i < at ? colors.brand : colors.border }} />
            </View>
            <Text style={{ fontSize: 12, fontWeight: on ? '700' : '500', color: on ? colors.text : colors.muted }}>{s.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** The screen's next step, always in reach at the bottom instead of below a long scroll. */
export function BottomBar({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={{ flexDirection: 'row', gap: 8, padding: 12, paddingBottom: insets.bottom + 12, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border }}>{children}</View>;
}

export function Muted({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[{ color: colors.muted, fontSize: 13 }, style]}>{children}</Text>;
}

export function H1({ children }: { children: ReactNode }) {
  return <Text style={{ fontSize: 22, fontWeight: '700', color: colors.text }}>{children}</Text>;
}

export function Loading() {
  const { offline, noNetwork } = useConnectivity();
  return (
    <View style={{ padding: 40, alignItems: 'center', gap: 12 }}>
      <ActivityIndicator size="large" color={colors.brand} />
      {offline && <Text style={{ color: colors.muted, textAlign: 'center' }}>{noNetwork ? 'No internet connection.' : 'Can’t reach the server.'} This loads automatically when you’re back online.</Text>}
    </View>
  );
}

export function Empty({ icon = 'file-tray-outline', title, message }: { icon?: IconName; title: string; message?: string }) {
  return (
    <View style={{ alignItems: 'center', padding: 32, gap: 6 }}>
      <Ionicons name={icon} size={36} color={colors.faint} />
      <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text }}>{title}</Text>
      {message && <Text style={{ color: colors.muted, textAlign: 'center' }}>{message}</Text>}
    </View>
  );
}

export function ErrorView({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const msg = error instanceof ApiError || error instanceof Error ? error.message : 'Something went wrong.';
  // Only a request that never got an answer looks like a connection problem.
  const noAnswer = error instanceof ApiError && error.status === 0;
  return (
    <View style={{ alignItems: 'center', padding: 32, gap: 12 }}>
      <Ionicons name={noAnswer ? 'cloud-offline-outline' : 'alert-circle-outline'} size={36} color={colors.faint} />
      <Text style={{ color: colors.text, textAlign: 'center' }}>{msg}</Text>
      {onRetry && <Button title="Try again" variant="secondary" size="sm" onPress={onRetry} />}
    </View>
  );
}

/** Bottom sheet style modal. */
// `top`: stays put above what scrolls, e.g. a search box.
export function Sheet({ open, onClose, title, children, footer, top }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; top?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    // Full-screen modal window, so the keyboard position and this view share coordinates.
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={colors.muted} />
            </Pressable>
          </View>
          {top && <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>{top}</View>}
          <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer && <View style={styles.sheetFoot}>{footer}</View>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function StatTile({ label: l, value, tone = colors.brand, icon, onPress }: { label: string; value: ReactNode; tone?: string; icon?: IconName; onPress?: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [styles.tile, { backgroundColor: tone + '12', borderColor: tone + '26' }, pressed && { opacity: 0.8 }]}
    >
      {icon && <Ionicons name={icon} size={18} color={tone} style={{ marginBottom: 6 }} />}
      <Text style={{ fontSize: 24, fontWeight: '800', color: tone }}>{value}</Text>
      <Text style={{ fontSize: 12, color: colors.muted, fontWeight: '600' }} numberOfLines={1}>
        {l}
      </Text>
    </Pressable>
  );
}

/** Navigation row: outlined icon in a tinted square, title, optional detail, chevron. */
export function ListRow({ icon, title, detail, right, onPress, tone = colors.brand, first }: { icon: IconName; title: string; detail?: string; right?: ReactNode; onPress?: () => void; tone?: string; first?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 13, borderTopWidth: first ? 0 : 1, borderTopColor: colors.border, backgroundColor: pressed ? colors.bg : 'transparent' }]}
    >
      <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: tone + '14', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={19} color={tone} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text }}>{title}</Text>
        {detail ? <Text style={{ fontSize: 12, color: colors.muted }} numberOfLines={1}>{detail}</Text> : null}
      </View>
      {right}
      {onPress && <Ionicons name="chevron-forward" size={18} color={colors.faint} />}
    </Pressable>
  );
}

/** − value + control for quantities (parts used on a visit). */
export function Stepper({ value, onChange, step = 1, min = step, max = 100000, decimals = 0 }: { value: string; onChange: (v: string) => void; step?: number; min?: number; max?: number; decimals?: number }) {
  const n = Number(value) || 0;
  const set = (v: number) => onChange(String(+Math.min(max, Math.max(min, v)).toFixed(Math.max(decimals, 3)).replace(/\.?0+$/, '')));
  const btn = (icon: IconName, label: string, delta: number, disabled: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={() => set(n + delta)}
      hitSlop={6}
      style={({ pressed }) => ({ width: 46, height: 46, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: pressed ? colors.brandSoft : colors.card, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1 })}
    >
      <Ionicons name={icon} size={22} color={colors.brand} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {btn('remove', 'Less', -step, n - step < min)}
      <TextInput
        value={value}
        onChangeText={(v) => onChange(v.replace(decimals ? /[^\d.]/g : /\D/g, ''))}
        keyboardType={decimals ? 'decimal-pad' : 'number-pad'}
        selectTextOnFocus
        style={[styles.input, { flex: 1, textAlign: 'center', fontFamily: FONT.semibold, fontSize: 18 }]}
        accessibilityLabel="Quantity"
      />
      {btn('add', 'More', step, n + step > max)}
    </View>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, ...shadow },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, paddingBottom: 10 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: radius.sm + 2, borderWidth: 1 },
  title: { fontSize: 20, fontWeight: '700', color: colors.text },
  label: { fontSize: 13, fontWeight: '600', color: colors.textSoft },
  error: { fontSize: 12, color: colors.red },
  hint: { fontSize: 12, color: colors.muted },
  input: { height: 48, borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radius.sm + 2, paddingHorizontal: 14, fontSize: 16, color: colors.text, backgroundColor: colors.card, fontFamily: FONT.regular },
  segmented: { flexDirection: 'row', gap: 6 },
  segment: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm + 2, paddingVertical: 10, paddingHorizontal: 6, backgroundColor: colors.card, marginBottom: 6 },
  segmentOn: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  segmentText: { fontSize: 13, fontWeight: '600', color: colors.muted },
  badge: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 4 },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.4)' },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: '92%' },
  sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: colors.border },
  sheetTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  sheetFoot: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  tile: { flex: 1, borderRadius: radius.md, borderWidth: 1, padding: 14, gap: 1 },
});

// Rebuilt when light / dark mode changes: the palette is read when the sheet is created.
export let styles = makeStyles();
onSchemeChange(() => {
  styles = makeStyles();
});
