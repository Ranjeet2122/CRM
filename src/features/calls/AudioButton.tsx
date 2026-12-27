import { Mic, Play } from 'lucide-react';
import { useState } from 'react';
import type { Call } from '../../../shared/types';
import { call as api } from '../../api/client';
import { useAction } from '../../app/hooks';

/** Fetches a short-lived private link only when someone presses play. */
export function AudioButton({ call, kind = 'recording' }: { call: Call; kind?: 'recording' | 'voiceNote' }) {
  const [url, setUrl] = useState<string>();
  const { busy, run } = useAction();
  const name = kind === 'recording' ? 'recording' : 'voice note';
  if (!(kind === 'recording' ? call.recordingKey : call.voiceNoteKey)) return null;
  if (url) return <audio controls autoPlay src={url} className="h-10 w-56" aria-label={`${name}, ${call.leadName}`} />;
  const Icon = kind === 'recording' ? Play : Mic;
  return (
    <button className="btn min-h-9 px-3" disabled={busy} aria-label={`Play ${name}, ${call.leadName}`}
      onClick={() => run(async () => setUrl((await api('audioUrl', { callId: call.id, kind })).url))}>
      <Icon className="size-3.5" />{kind === 'recording' ? 'Play' : 'Note'}
    </button>
  );
}
