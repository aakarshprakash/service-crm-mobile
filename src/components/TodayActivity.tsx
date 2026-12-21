import { View } from 'react-native';
import { Text } from '@/components/Text';
import type { TechDashboard } from '@/lib/punch';
import { Card, Icon, type IconName } from '@/components/ui';
import { colors } from '@/components/theme';

/** The day at a glance: finished today, still to visit, left pending, and how far along that is. */
export function TodayActivity({ activity: a }: { activity: NonNullable<TechDashboard['activity']> }) {
  const total = a.completed + a.left + a.pending;
  if (!total) return null;
  const percent = Math.round((a.completed / total) * 100);
  return (
    <Card>
      <Text style={{ fontSize: 16, fontWeight: '700', color: colors.heading }}>Today’s activity</Text>
      <View style={{ flexDirection: 'row', marginTop: 12 }}>
        <Figure icon="flag-outline" tone={colors.green} soft={colors.greenSoft} value={a.completed} label="Completed" />
        <Figure icon="location-outline" tone={colors.brand} soft={colors.brandSoft} value={a.left} label="Visits left" divided />
        <Figure icon="time-outline" tone={colors.amber} soft={colors.amberSoft} value={a.pending} label="Pending" divided />
      </View>
      <View accessibilityRole="progressbar" accessibilityLabel={`${a.completed} of ${total} jobs completed today`} accessibilityValue={{ min: 0, max: 100, now: percent }} style={{ height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: 'hidden', marginTop: 14 }}>
        <View style={{ width: `${percent}%`, height: 8, borderRadius: 4, backgroundColor: colors.accent }} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
        <Text style={{ fontSize: 12, color: colors.textSoft }}>
          {a.completed} of {total} {total === 1 ? 'job' : 'jobs'} completed
        </Text>
        <Text style={{ fontSize: 12, fontWeight: '600', color: colors.textSoft }}>{percent}%</Text>
      </View>
    </Card>
  );
}

function Figure({ icon, tone, soft, value, label, divided }: { icon: IconName; tone: string; soft: string; value: number; label: string; divided?: boolean }) {
  return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderLeftWidth: divided ? 1 : 0, borderLeftColor: colors.border }}>
      <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: soft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={17} color={tone} />
      </View>
      <View style={{ flexShrink: 1 }}>
        <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text }}>{value}</Text>
        <Text style={{ fontSize: 11, color: colors.muted, fontWeight: '600' }} numberOfLines={1}>{label}</Text>
      </View>
    </View>
  );
}
