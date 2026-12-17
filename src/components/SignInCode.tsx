import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { Button, Field, Input, Muted } from '@/components/ui';
import { colors } from '@/components/theme';
import type { CodeNeeded } from '@/lib/auth';

const WAIT = 30;

/** Second step of signing in: the 6-digit code from the person's email or authenticator app. */
export function SignInCode({ needed, error, busy, onSubmit, onResend, onBack }: {
  needed: CodeNeeded; error?: string; busy: boolean;
  /** Resolves to true when the code was refused: the box is emptied for the next one. */
  onSubmit: (code: string) => Promise<boolean>; onResend: () => Promise<unknown>; onBack: () => void;
}) {
  const [code, setCode] = useState('');
  const [wait, setWait] = useState(WAIT);
  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);
  const byEmail = needed.method === 'email';
  const submit = async () => {
    if (code.length === 6 && (await onSubmit(code))) setCode('');
  };

  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 4 }}>
        <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text }}>Enter your code</Text>
        <Muted style={{ fontSize: 14 }}>{byEmail ? `We emailed a 6-digit code to ${needed.sent_to}. It works for 5 minutes.` : 'Open your authenticator app and enter the 6-digit code for Servon.'}</Muted>
      </View>
      <Field label="6-digit code" error={error}>
        <Input
          value={code}
          onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          autoFocus
          maxLength={6}
          onSubmitEditing={submit}
          style={{ fontSize: 22, letterSpacing: 8, textAlign: 'center' }}
        />
      </Field>
      <Button title="Sign in" size="lg" loading={busy} disabled={code.length !== 6} onPress={submit} />
      {byEmail && (
        <Button
          title={wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
          variant="ghost"
          size="sm"
          disabled={wait > 0 || busy}
          onPress={() => { setCode(''); setWait(WAIT); onResend(); }}
        />
      )}
      <Button title="Use a different account" variant="ghost" size="sm" disabled={busy} onPress={onBack} />
    </View>
  );
}
