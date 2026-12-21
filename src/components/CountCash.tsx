import { useState } from 'react';
import { View } from 'react-native';
import { money, toMinor } from '@/lib/format';
import { Text } from '@/components/Text';
import { Button, Input, Muted, Row, Sheet } from '@/components/ui';
import { colors } from '@/components/theme';

const NOTES = [500, 200, 100, 50, 20, 10];

/** Counts the notes in hand so the amount handed over is what is really there, not what the app expects. */
export function CountCash({ open, onClose, cheques, onUse }: { open: boolean; onClose: () => void; cheques: number; onUse: (total: number) => void }) {
  const [count, setCount] = useState<Record<number, string>>({});
  const [coins, setCoins] = useState('');
  const cash = NOTES.reduce((sum, n) => sum + n * 100 * (Number(count[n]) || 0), 0) + toMinor(coins);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Count your cash"
      footer={<Button title={`Use ${money(cash + cheques)}`} style={{ flex: 1 }} disabled={cash + cheques <= 0} onPress={() => { onUse(cash + cheques); onClose(); }} />}
    >
      {NOTES.map((n) => (
        <View key={n} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ width: 56, fontWeight: '700', fontSize: 16, color: colors.text }}>₹{n}</Text>
          <Text style={{ color: colors.muted }}>×</Text>
          <Input value={count[n] ?? ''} keyboardType="number-pad" maxLength={4} placeholder="0" accessibilityLabel={`Number of ₹${n} notes`} onChangeText={(v) => setCount((c) => ({ ...c, [n]: v.replace(/\D/g, '') }))} style={{ width: 88, height: 44, textAlign: 'center' }} />
          <Text style={{ flex: 1, textAlign: 'right', fontWeight: '600', color: colors.text, fontVariant: ['tabular-nums'] }}>{money(n * 100 * (Number(count[n]) || 0))}</Text>
        </View>
      ))}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text style={{ flex: 1, fontWeight: '700', fontSize: 16, color: colors.text }}>Coins and others</Text>
        <Input value={coins} keyboardType="decimal-pad" maxLength={8} placeholder="0" accessibilityLabel="Coins and others" onChangeText={(v) => setCoins(v.replace(/[^\d.]/g, ''))} style={{ width: 110, height: 44, textAlign: 'right' }} />
      </View>
      <View style={{ height: 1, backgroundColor: colors.border }} />
      <View>
        <Row k="Cash counted" v={money(cash)} strong />
        {cheques > 0 && <Row k="Cheques collected" v={money(cheques)} />}
      </View>
      {cheques > 0 && <Muted>Hand over the cheques together with the cash.</Muted>}
    </Sheet>
  );
}
