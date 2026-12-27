import { useNavigation } from '@react-navigation/native';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { formatPhone } from '../../../shared/phone';
import { useAppDispatch, useAppSelector } from '../app/store';
import { Button, C, Card, Field, StagePill, T, useAction } from '../components/ui';
import { syncAndLoad } from '../features/sync';
import Tracker from '../native/NativeTracker';

export function LeadsScreen() {
  const nav = useNavigation();
  const dispatch = useAppDispatch();
  const { leads, loading, loaded } = useAppSelector((s) => s.work);
  const { run } = useAction();
  const [q, setQ] = useState('');
  const rows = useMemo(() => {
    const text = q.trim().toLowerCase();
    const digits = text.replace(/\D/g, '');
    return leads.filter((l) => !text || `${l.name} ${l.city ?? ''}`.toLowerCase().includes(text) || (digits.length > 2 && l.phone.replace(/\D/g, '').includes(digits)));
  }, [leads, q]);
  return (
    <FlatList style={{ backgroundColor: C.paper }} contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }} data={rows} keyExtractor={(l) => l.id}
      refreshing={loading} onRefresh={() => { dispatch(syncAndLoad()); }} keyboardShouldPersistTaps="handled"
      ListHeaderComponent={<View style={{ gap: 12, marginBottom: 6 }}><Field label="Search" placeholder="Name, phone or area" value={q} onChangeText={setQ} /><Button label="Add lead" onPress={() => nav.navigate('LeadForm', {})} /></View>}
      ListEmptyComponent={loaded ? <T color={C.muted}>{leads.length ? 'No leads match.' : 'No leads assigned to you yet.'}</T> : undefined}
      renderItem={({ item: l }) => (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Pressable accessibilityRole="button" style={{ flex: 1, gap: 4 }} onPress={() => nav.navigate('Lead', { id: l.id })}>
            <T kind="head">{l.name}</T><T kind="small">{formatPhone(l.phone)}</T><StagePill stage={l.stage} />
          </Pressable>
          <Button tone="primary" label="Call" onPress={() => run(() => Tracker.call(l.phone))} />
        </Card>
      )} />
  );
}
