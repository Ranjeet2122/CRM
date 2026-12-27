import { useNavigation } from '@react-navigation/native';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { callStats } from '../../../shared/stats';
import { dayEnd, dayOf, formatDuration } from '../../../shared/time';
import { useAppDispatch, useAppSelector } from '../app/store';
import { formatWhen } from '../components/format';
import { Button, C, Card, Note, Pill, StagePill, T, useAction } from '../components/ui';
import { setDuty } from '../features/sessionSlice';
import { syncAndLoad } from '../features/sync';

export function TodayScreen() {
  const nav = useNavigation();
  const dispatch = useAppDispatch();
  const { me, tracker } = useAppSelector((s) => s.session);
  const { calls, leads, loading, loaded, error } = useAppSelector((s) => s.work);
  const { busy, run } = useAction();
  const s = callStats(calls);
  const waiting = calls.filter((c) => c.status === 'CONNECTED' && !c.disposition);
  const due = leads.filter((l) => l.nextFollowUpAt && l.nextFollowUpAt <= dayEnd(dayOf(Date.now())))
    .sort((a, b) => a.nextFollowUpAt!.localeCompare(b.nextFollowUpAt!));
  const onDuty = !!me?.onDuty;
  return (
    <ScrollView style={{ backgroundColor: C.paper }} contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => { dispatch(syncAndLoad()); }} />}>
      <View style={{ backgroundColor: C.night, borderRadius: 14, padding: 18, gap: 14 }}>
        <View>
          <T kind="big" color={C.white}>{onDuty ? "You're on duty" : 'Ready to start?'}</T>
          <T color="#c9c7e6">{onDuty ? `Since ${formatWhen(me!.dutyStartedAt!)}. Your location is being shared.` : 'Location is shared only after you start your day.'}</T>
        </View>
        <Button tone={onDuty ? 'plain' : 'sun'} busy={busy} label={onDuty ? 'End day' : 'Start day'} onPress={() => run(() => dispatch(setDuty(!onDuty)).unwrap())} />
      </View>
      {error && <Note>{error}</Note>}
      {tracker && !tracker.folder && <Note tone="warn"><T color={C.warn}>Call recordings aren't being uploaded yet.</T><Button label="Set up in Settings" onPress={() => nav.navigate('Tabs', { screen: 'Settings' } as never)} /></Note>}
      <Card style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 16 }}>
        {[['Leads reached', s.leadsReached], ['Calls', s.calls], ['Connected', s.connected], ['Talk time', formatDuration(s.talkSec)]].map(([k, v]) => (
          <View key={k} style={{ width: '50%' }}><T kind="small">{k}</T><T kind="big">{v}</T></View>
        ))}
      </Card>
      <View style={{ gap: 8 }}>
        <T kind="head">Add what happened</T>
        {waiting.map((c) => (
          <Pressable key={c.id} accessibilityRole="button" onPress={() => nav.navigate('Outcome', { leadId: c.leadId, call: c })}>
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}><T kind="head">{c.leadName}</T><T kind="small">{formatWhen(c.startedAt)}, {formatDuration(c.durationSec)}</T></View><Pill text="Add outcome" tone="brand" />
            </Card>
          </Pressable>
        ))}
        {loaded && !waiting.length && <T color={C.muted}>Every call today has an outcome.</T>}
      </View>
      <View style={{ gap: 8 }}>
        <T kind="head">Follow-ups due</T>
        {due.map((l) => (
          <Pressable key={l.id} accessibilityRole="button" onPress={() => nav.navigate('Lead', { id: l.id })}>
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}><T kind="head">{l.name}</T><T kind="small" color={Date.parse(l.nextFollowUpAt!) < Date.now() ? C.bad : C.muted}>{formatWhen(l.nextFollowUpAt!)}</T></View><StagePill stage={l.stage} />
            </Card>
          </Pressable>
        ))}
        {loaded && !due.length && <T color={C.muted}>Nothing due today.</T>}
      </View>
    </ScrollView>
  );
}
