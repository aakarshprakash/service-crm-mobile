import { useEffect, useRef } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text } from '@/components/Text';
import { Icon } from '@/components/ui';
import { colors } from '@/components/theme';

export type Step = 'call' | 'photos' | 'parts' | 'work' | 'bill' | 'sign';

export interface StepItem { key: Step; label: string; count?: number; problem?: boolean }

/** The visit's pages in order, scrolled so the current one is in view. Any page can be opened at any time. */
export function StepStrip({ steps, current, onPick }: { steps: StepItem[]; current: Step; onPick: (s: Step) => void }) {
  const scroll = useRef<ScrollView>(null);
  const at = useRef<Partial<Record<Step, number>>>({});
  const index = steps.findIndex((s) => s.key === current);
  useEffect(() => {
    const t = setTimeout(() => scroll.current?.scrollTo({ x: Math.max(0, (at.current[current] ?? 0) - 60), animated: true }), 50);
    return () => clearTimeout(t);
  }, [current]);
  return (
    <View style={{ backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 10, gap: 6, alignItems: 'center' }} keyboardShouldPersistTaps="handled">
        {steps.map((s, i) => {
          const on = s.key === current;
          const done = i < index;
          const tone = s.problem ? colors.red : on || done ? colors.brand : colors.muted;
          return (
            <Pressable
              key={s.key}
              onLayout={(e) => { at.current[s.key] = e.nativeEvent.layout.x; }}
              onPress={() => onPick(s.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`Step ${i + 1} of ${steps.length}: ${s.label}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 10, borderRadius: 999, backgroundColor: on ? colors.brandSoft : 'transparent' }}
            >
              <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: s.problem ? colors.redSoft : on || done ? colors.brand : colors.chip }}>
                {s.problem ? (
                  <Icon name="alert" size={13} color={colors.red} />
                ) : done ? (
                  <Icon name="checkmark" size={13} color={colors.onBrand} />
                ) : (
                  <Text style={{ fontSize: 12, fontWeight: '700', color: on ? colors.onBrand : colors.muted }}>{i + 1}</Text>
                )}
              </View>
              <Text style={{ fontSize: 14, fontWeight: on ? '700' : '600', color: on ? tone : s.problem ? colors.red : colors.textSoft }}>
                {s.label}
                {s.count ? ` (${s.count})` : ''}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
