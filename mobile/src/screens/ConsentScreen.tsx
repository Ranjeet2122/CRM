import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LOCATION_INTERVAL_MINUTES, LOCATION_RETENTION_DAYS } from '../../../shared/config';
import { useAppDispatch } from '../app/store';
import { Button, C, FormScreen, T, useAction } from '../components/ui';
import { connectPhone, signOut } from '../features/sessionSlice';
import { requestPermissions } from '../native/permissions';

const ITEMS = [
  ['Calls with CRM leads', 'The time, length and result of calls to and from leads assigned to you. Calls with anyone else are never sent.'],
  ['Recordings of those calls', "If your phone records calls, recordings of CRM calls are uploaded from the folder you choose. Your managers can listen to them."],
  ['Location while on duty', `About every ${LOCATION_INTERVAL_MINUTES} minutes between Start day and End day, with a notification showing. Kept for ${LOCATION_RETENTION_DAYS} days.`],
  ['Voice notes you record', 'The microphone is used only while you are recording a note.'],
];

export function ConsentScreen() {
  const dispatch = useAppDispatch();
  const top = useSafeAreaInsets().top;
  const { busy, run } = useAction();
  const [agreed, setAgreed] = useState(false);
  return (
    <View style={{ flex: 1, backgroundColor: C.white, paddingTop: top }}>
      <FormScreen>
        <T kind="title">What this app shares</T>
        <T color={C.muted}>Your managers will see this work information from your phone.</T>
        {ITEMS.map(([title, text]) => <View key={title} style={{ gap: 2 }}><T kind="head">{title}</T><T color={C.muted}>{text}</T></View>)}
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agreed }} onPress={() => setAgreed(!agreed)} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 48 }}>
          <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: agreed ? C.brand : C.muted, backgroundColor: agreed ? C.brand : C.white, alignItems: 'center', justifyContent: 'center' }}>
            {agreed && <T kind="small" color={C.white}>✓</T>}
          </View>
          <View style={{ flex: 1 }}><T>I understand and agree to share this for work.</T></View>
        </Pressable>
        <Button tone="primary" label="Agree and connect phone" disabled={!agreed} busy={busy}
          onPress={() => run(async () => { await requestPermissions(); await dispatch(connectPhone()).unwrap(); })} />
        <Button label="Sign out" onPress={() => run(() => dispatch(signOut()).unwrap())} />
      </FormScreen>
    </View>
  );
}
