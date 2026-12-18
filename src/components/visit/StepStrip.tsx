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
            style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 4, paddingTop: 10, paddingBottom: 8, opacity: pressed ? 0.6 : 1, borderBottomWidth: 3, borderBottomColor: on ? (s.problem ? colors.red : colors.brand) : 'transparent' })}
          >
            <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: s.problem ? colors.redSoft : on || done ? colors.brand : colors.chip }}>
              {s.problem ? (
                <Icon name="alert" size={15} color={colors.red} />
              ) : done ? (
                <Icon name="checkmark" size={15} color={colors.onBrand} />
              ) : (
                <Text style={{ fontSize: 13, fontWeight: '700', color: on ? colors.onBrand : colors.muted }}>{i + 1}</Text>
              )}
              {!!s.count && (
                <View style={{ position: 'absolute', top: -5, right: -11, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green, borderWidth: 1.5, borderColor: colors.card }}>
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
