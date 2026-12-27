import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { AppState, ScrollView, View } from 'react-native';
import { formatPhone } from '../../../shared/phone';
import { formatDuration } from '../../../shared/time';
import { DISPOSITION_LABEL, type Activity, type Call } from '../../../shared/types';
import { call as api } from '../api/client';
import type { ScreenProps } from '../app/navigation';
import { useAppSelector } from '../app/store';
import { formatWhen } from '../components/format';
import { Button, C, CallPill, Card, Note, StagePill, T, useAction } from '../components/ui';
import Tracker from '../native/NativeTracker';

export function LeadScreen({ route, navigation }: ScreenProps<'Lead'>) {
  const { id } = route.params;
  const lead = useAppSelector((s) => s.work.leads.find((l) => l.id === id));
  const { run } = useAction();
  const [detail, setDetail] = useState<{ calls: Call[]; activities: Activity[] }>();
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { setDetail(await api('getLead', { id })); setError(''); } catch (e) { setError((e as Error).message); }
  }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  // Coming back from the phone's call screen: send the call, then show it here.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') Tracker.syncNow().then(load, load); });
    return () => sub.remove();
  }, [load]);
  if (!lead) return <View style={{ padding: 20 }}><Note>This lead is no longer assigned to you.</Note></View>;
  const facts = [['Looking for', lead.requirement], ['Area', lead.city], ['Source', lead.source], ['Next follow-up', lead.nextFollowUpAt && formatWhen(lead.nextFollowUpAt)]].filter(([, v]) => v);
  return (
    <ScrollView style={{ backgroundColor: C.paper }} contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 40 }}>
      <View style={{ gap: 6 }}><T kind="title">{lead.name}</T><T color={C.muted}>{formatPhone(lead.phone)}</T><StagePill stage={lead.stage} /></View>
      <Button tone="primary" label="Call" onPress={() => run(() => Tracker.call(lead.phone))} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button style={{ flex: 1 }} label="Add update" onPress={() => navigation.navigate('Outcome', { leadId: id })} />
        <Button style={{ flex: 1 }} label="Edit" onPress={() => navigation.navigate('LeadForm', { id })} />
      </View>
      {error !== '' && <Note>{error}</Note>}
      {facts.length > 0 && <Card style={{ gap: 12 }}>{facts.map(([k, v]) => <View key={k}><T kind="small">{k}</T><T>{v}</T></View>)}</Card>}
      <T kind="head">Calls</T>
      {detail?.calls.map((c) => (
        <Card key={c.id} style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><T kind="head">{formatWhen(c.startedAt)}</T><T kind="small">{[c.direction === 'INCOMING' ? 'Received' : 'Made', c.durationSec ? formatDuration(c.durationSec) : null, c.recordingKey ? 'recorded' : null].filter(Boolean).join(', ')}</T></View>
            <CallPill status={c.status} />
          </View>
          {(c.disposition || c.note) && <T>{[c.disposition && DISPOSITION_LABEL[c.disposition], c.note].filter(Boolean).join(': ')}</T>}
          <Button label={c.disposition ? 'Edit outcome' : 'Add outcome'} onPress={() => navigation.navigate('Outcome', { leadId: id, call: c })} />
        </Card>
      ))}
      {detail && !detail.calls.length && <T color={C.muted}>No calls yet.</T>}
      <T kind="head">History</T>
      {detail?.activities.map((a) => <View key={a.id} style={{ borderLeftWidth: 2, borderLeftColor: C.line, paddingLeft: 12 }}><T>{a.text}</T><T kind="small">{a.actorName}, {formatWhen(a.at)}</T></View>)}
    </ScrollView>
  );
}
