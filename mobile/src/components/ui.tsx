import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { STAGE_LABEL, CALL_STATUS_LABEL, type CallStatus, type Stage } from '../../../shared/types';

export const C = {
  ink: '#1c1a33', muted: '#66647c', line: '#e4e3ec', paper: '#f6f6fa', night: '#1f1b4d', brand: '#4f46e5', brandSoft: '#eeedfd',
  sun: '#ffc933', good: '#006c10', goodSoft: '#e4f5e7', warn: '#8a5200', warnSoft: '#fff2d6', bad: '#b42324', badSoft: '#fdeaea', white: '#fff',
};

export function T({ children, kind = 'body', color, lines }: { children: ReactNode; kind?: 'title' | 'head' | 'body' | 'small' | 'big'; color?: string; lines?: number }) {
  return <Text numberOfLines={lines} style={[t[kind], color ? { color } : null]}>{children}</Text>;
}
const t = StyleSheet.create({
  title: { fontSize: 26, fontWeight: '700', color: C.ink, letterSpacing: -0.4 },
  big: { fontSize: 24, fontWeight: '700', color: C.ink },
  head: { fontSize: 16, fontWeight: '700', color: C.ink },
  body: { fontSize: 15, color: C.ink, lineHeight: 21 },
  small: { fontSize: 13, color: C.muted, lineHeight: 18 },
});

export function Button({ label, onPress, tone = 'plain', busy, disabled, style }: {
  label: string; onPress: () => void; tone?: 'primary' | 'plain' | 'danger' | 'sun'; busy?: boolean; disabled?: boolean; style?: ViewStyle;
}) {
  const bg = { primary: C.brand, plain: C.white, danger: C.white, sun: C.sun }[tone];
  const fg = { primary: C.white, plain: C.ink, danger: C.bad, sun: C.night }[tone];
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ busy, disabled }} disabled={busy || disabled} onPress={onPress}
      style={({ pressed }) => [s.button, { backgroundColor: bg, borderColor: tone === 'plain' || tone === 'danger' ? C.line : bg, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }, style]}>
      {busy ? <ActivityIndicator color={fg} /> : <Text style={{ color: fg, fontSize: 15, fontWeight: '600' }}>{label}</Text>}
    </Pressable>
  );
}

export const Card = ({ children, style }: { children: ReactNode; style?: ViewStyle }) => <View style={[s.card, style]}>{children}</View>;

export function Field({ label, hint, ...p }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={C.muted} {...p} style={[s.input, p.multiline && { minHeight: 88, textAlignVertical: 'top', paddingTop: 12 }]} />
      {hint && <T kind="small">{hint}</T>}
    </View>
  );
}

export function Choices<V extends string>({ label, options, value, onChange }: { label: string; options: { value: V; label: string }[]; value: V | null; onChange: (v: V) => void }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <View style={s.wrap}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onChange(o.value)}
              style={[s.choice, on && { backgroundColor: C.brand, borderColor: C.brand }]}>
              <Text style={{ fontSize: 14, fontWeight: '600', color: on ? C.white : C.ink }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Pill({ text, tone }: { text: string; tone: 'good' | 'warn' | 'bad' | 'brand' | 'plain' }) {
  const [bg, fg] = { good: [C.goodSoft, C.good], warn: [C.warnSoft, C.warn], bad: [C.badSoft, C.bad], brand: [C.brandSoft, C.brand], plain: [C.paper, C.muted] }[tone];
  return <View style={{ backgroundColor: bg, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' }}><Text style={{ color: fg, fontSize: 12, fontWeight: '600' }}>{text}</Text></View>;
}
export const StagePill = ({ stage }: { stage: Stage }) => <Pill text={STAGE_LABEL[stage]} tone={stage === 'WON' ? 'good' : stage === 'LOST' ? 'plain' : stage === 'NEW' ? 'warn' : 'brand'} />;
export const CallPill = ({ status }: { status: CallStatus }) => <Pill text={CALL_STATUS_LABEL[status]} tone={status === 'CONNECTED' ? 'good' : status === 'MISSED' ? 'bad' : 'warn'} />;

export const Note = ({ children, tone = 'bad' }: { children: ReactNode; tone?: 'bad' | 'warn' }) => (
  <View accessibilityRole="alert" style={{ backgroundColor: tone === 'bad' ? C.badSoft : C.warnSoft, borderRadius: 10, padding: 14, gap: 10 }}>
    {typeof children === 'string' ? <T color={tone === 'bad' ? C.bad : C.warn}>{children}</T> : children}
  </View>
);
export const Loading = () => <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator size="large" color={C.brand} accessibilityLabel="Loading" /></View>;
export const FormScreen = ({ children }: { children: ReactNode }) => (
  <ScrollView style={{ backgroundColor: C.white }} contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
);

/** Runs an action with a busy flag and shows a message if it fails. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const run = async <R,>(fn: () => Promise<R>): Promise<R | undefined> => {
    setBusy(true);
    try { return await fn(); } catch (e) {
      Alert.alert('That did not work', (e as Error).message || 'Please try again');
      return undefined;
    } finally { setBusy(false); }
  };
  return { busy, run };
}

const s = StyleSheet.create({
  button: { minHeight: 48, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  card: { backgroundColor: C.white, borderRadius: 12, borderWidth: 1, borderColor: C.line, padding: 16 },
  label: { fontSize: 14, fontWeight: '600', color: C.ink },
  input: { minHeight: 48, borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingHorizontal: 14, fontSize: 16, color: C.ink, backgroundColor: C.white },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { minHeight: 44, justifyContent: 'center', borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingHorizontal: 14, backgroundColor: C.white },
});
