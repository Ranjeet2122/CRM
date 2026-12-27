import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Linking, ScrollView, View } from 'react-native';
import { useAppDispatch, useAppSelector } from '../app/store';
import { formatWhen } from '../components/format';
import { Button, C, Card, Note, Pill, T, useAction } from '../components/ui';
import { refreshTracker, signOut } from '../features/sessionSlice';
import { syncAndLoad } from '../features/sync';
import Tracker from '../native/NativeTracker';
import { checkPermissions, requestPermissions } from '../native/permissions';

export function SettingsScreen() {
  const dispatch = useAppDispatch();
  const { me, tracker } = useAppSelector((s) => s.session);
  const { busy, run } = useAction();
  const [perms, setPerms] = useState<Awaited<ReturnType<typeof checkPermissions>>>([]);
  const refresh = useCallback(() => { checkPermissions().then(setPerms); dispatch(refreshTracker()); }, [dispatch]);
  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refresh(); });
    return () => sub.remove();
  }, [refresh]);
  const missing = perms.some((p) => !p.granted);
  return (
    <ScrollView style={{ backgroundColor: C.paper }} contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 40 }}>
      <Card style={{ gap: 12 }}>
        <T kind="head">Call recordings</T>
        <T color={C.muted}>First turn on automatic call recording in your phone's own Phone app. Then choose the folder where it saves recordings, often Recordings/Call or MIUI/sound_recorder/call_rec.</T>
        {tracker?.folder && <T>Folder: {tracker.folder}</T>}
        <Button tone={tracker?.folder ? 'plain' : 'primary'} label={tracker?.folder ? 'Change folder' : 'Choose recordings folder'} onPress={() => run(async () => { await Tracker.chooseFolder(); refresh(); })} />
      </Card>
      <Card style={{ gap: 12 }}>
        <T kind="head">Permissions</T>
        {perms.map((p) => <View key={p.id} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T>{p.label}</T><Pill text={p.granted ? 'Allowed' : 'Not allowed'} tone={p.granted ? 'good' : 'bad'} /></View>)}
        {missing && <><Button tone="primary" label="Allow" onPress={() => run(async () => { await requestPermissions(); refresh(); })} /><Button label="Open Android settings" onPress={() => Linking.openSettings()} /></>}
      </Card>
      <Card style={{ gap: 12 }}>
        <T kind="head">Sync</T>
        <T color={C.muted}>{tracker?.lastSyncAt ? `Last sync ${formatWhen(new Date(tracker.lastSyncAt).toISOString())}` : 'Not synced yet'}{tracker?.pending ? `, ${tracker.pending} items waiting` : ''}</T>
        {tracker?.lastError && <Note>{tracker.lastError}</Note>}
        <Button label="Sync now" busy={busy} onPress={() => run(() => dispatch(syncAndLoad()).unwrap())} />
      </Card>
      <Card style={{ gap: 12 }}>
        <T kind="head">{me?.name}</T><T color={C.muted}>{me?.email}</T>
        <Button tone="danger" label="Sign out" onPress={() => Alert.alert('Sign out?', 'Tracking stops, and anything not yet uploaded from this phone is removed.', [
          { text: 'Cancel', style: 'cancel' }, { text: 'Sign out', style: 'destructive', onPress: () => run(() => dispatch(signOut()).unwrap()) },
        ])} />
      </Card>
    </ScrollView>
  );
}
