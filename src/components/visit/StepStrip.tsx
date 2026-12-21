import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { Icon } from '@/components/ui';
import { colors } from '@/components/theme';

export type Step = 'photos' | 'parts' | 'work' | 'bill' | 'sign';

export interface StepItem { key: Step; label: string; count?: number; problem?: boolean }

/** The visit's pages in order, all on one row so nothing is hidden off the side. Any page can be opened at any time. */
export function StepStrip({ steps, current, onPick }: { steps: StepItem[]; current: Step; onPick: (s: Step) => void }) {
  const index = steps.findIndex((s) => s.key === current);
  return (
    <View style={{ flexDirection: 'row', backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.border, paddingHorizontal: 4 }}>
      {steps.map((s, i) => {
        const on = s.key === current;
        const done = i < index;
        return (
          <Pressable
            key={s.key}
            onPress={() => onPick(s.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`Step ${i + 1} of ${steps.length}: ${s.label}${s.count ? `, ${s.count} added` : ''}${s.problem ? ', needs attention' : ''}`}
            style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 6, paddingTop: 10, paddingBottom: 9, opacity: pressed ? 0.6 : 1, backgroundColor: on ? (s.problem ? colors.redSoft : colors.brandSoft) : 'transparent', borderTopLeftRadius: 10, borderTopRightRadius: 10, borderBottomWidth: 3, borderBottomColor: on ? (s.problem ? colors.red : colors.brand) : 'transparent' })}
          >
            {/* The line joining the steps: coloured up to the current one. */}
            {i > 0 && <View style={{ position: 'absolute', top: 24, left: 0, right: '50%', height: 2, backgroundColor: i <= index ? colors.brand : colors.border }} />}
            {i < steps.length - 1 && <View style={{ position: 'absolute', top: 24, left: '50%', right: 0, height: 2, backgroundColor: i < index ? colors.brand : colors.border }} />}
            <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: s.problem ? colors.red : on || done ? colors.brand : colors.inputBorder, backgroundColor: s.problem ? colors.redSoft : on || done ? colors.brand : colors.card }}>
              {s.problem ? (
                <Icon name="alert" size={15} color={colors.red} />
              ) : done ? (
                <Icon name="checkmark" size={15} color={colors.onBrand} />
              ) : (
                <Text style={{ fontSize: 14, fontWeight: '700', color: on ? colors.onBrand : colors.textSoft }}>{i + 1}</Text>
              )}
              {!!s.count && (
                <View style={{ position: 'absolute', top: -7, right: -13, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green, borderWidth: 1.5, borderColor: colors.card }}>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: colors.onBrand }}>{s.count}</Text>
                </View>
              )}
            </View>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: 12, fontWeight: on ? '700' : '600', color: s.problem ? colors.red : on ? colors.brand : colors.textSoft }}>
              {s.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
