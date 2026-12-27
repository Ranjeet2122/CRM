import { useEffect, useRef, useState } from 'react';
import { PermissionsAndroid, View } from 'react-native';
import { formatDuration } from '../../../shared/time';
import { DISPOSITION_LABEL, DISPOSITIONS, STAGE_LABEL, STAGES, type Disposition, type Stage } from '../../../shared/types';
import type { ScreenProps } from '../app/navigation';
import { useAppDispatch, useAppSelector } from '../app/store';
import { atHour, formatWhen } from '../components/format';
import { Button, C, Choices, Field, FormScreen, Note, T, useAction } from '../components/ui';
import { logOutcome } from '../features/workSlice';
import Tracker from '../native/NativeTracker';

const FOLLOW_UPS = [
  { value: 'none', label: 'None' }, { value: '0-18', label: 'Today, 6 pm' }, { value: '1-11', label: 'Tomorrow, 11 am' },
  { value: '1-17', label: 'Tomorrow, 5 pm' }, { value: '3-11', label: 'In 3 days' }, { value: '7-11', label: 'In a week' },
];

export function OutcomeScreen({ route, navigation }: ScreenProps<'Outcome'>) {
  const { leadId, call } = route.params;
  const dispatch = useAppDispatch();
  const lead = useAppSelector((s) => s.work.leads.find((l) => l.id === leadId));
  const { busy, run } = useAction();
  const [disposition, setDisposition] = useState<Disposition | null>(call?.disposition ?? null);
  const [note, setNote] = useState(call?.note ?? '');
  const [stage, setStage] = useState<Stage | null>(lead?.stage ?? null);
  const [follow, setFollow] = useState<string | null>(null); // null keeps the date already set
  const [voice, setVoice] = useState<'idle' | 'recording' | 'saved'>('idle');
  const recording = useRef(false);
  // Leaving the screen always switches the microphone off.
  useEffect(() => () => { if (recording.current) Tracker.stopNote(null).catch(() => {}); }, []);

  const toggleVoice = () => run(async () => {
    if (voice === 'recording') {
      recording.current = false;
      setVoice('idle');
      await Tracker.stopNote(call!.id);
      setVoice('saved');
      return;
    }
    const ok = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
    if (ok !== 'granted') throw new Error('Allow the microphone to record a voice note');
    await Tracker.startNote();
    recording.current = true;
    setVoice('recording');
  });
  const save = () => run(async () => {
    const [days, hour] = (follow ?? '').split('-').map(Number);
    await dispatch(logOutcome({
      leadId, callId: call?.id, disposition, note, stage,
      nextFollowUpAt: follow === null ? undefined : follow === 'none' ? null : atHour(days!, hour!),
    })).unwrap();
    navigation.goBack();
  });

  if (!lead) return <FormScreen><Note>This lead is no longer assigned to you.</Note></FormScreen>;
  return (
    <FormScreen>
      <View><T kind="big">{lead.name}</T>{call && <T color={C.muted}>{formatWhen(call.startedAt)}, {call.durationSec ? formatDuration(call.durationSec) : 'not connected'}</T>}</View>
      <Choices label="What happened?" value={disposition} onChange={setDisposition} options={DISPOSITIONS.map((d) => ({ value: d, label: DISPOSITION_LABEL[d] }))} />
      <Field label="Note" multiline value={note} onChangeText={setNote} maxLength={4000} />
      {call && (
        <View style={{ gap: 6 }}>
          <Button tone={voice === 'recording' ? 'danger' : 'plain'} disabled={busy} onPress={toggleVoice}
            label={voice === 'recording' ? 'Stop recording' : voice === 'saved' || call.voiceNoteKey ? 'Replace voice note' : 'Record a voice note'} />
          <T kind="small">{voice === 'recording' ? 'Microphone is on. Notes can be up to 5 minutes.' : voice === 'saved' ? 'Voice note saved. It uploads by itself.' : 'Speak instead of typing.'}</T>
        </View>
      )}
      <Choices label="Stage" value={stage} onChange={setStage} options={STAGES.map((s) => ({ value: s, label: STAGE_LABEL[s] }))} />
      <Choices label={lead.nextFollowUpAt ? `Next follow-up (now ${formatWhen(lead.nextFollowUpAt)})` : 'Next follow-up'} value={follow} onChange={setFollow}
        options={FOLLOW_UPS.filter((f) => f.value !== '0-18' || Date.parse(atHour(0, 18)) > Date.now())} />
      <Button tone="primary" label="Save" busy={busy} disabled={voice === 'recording'} onPress={save} />
    </FormScreen>
  );
}
