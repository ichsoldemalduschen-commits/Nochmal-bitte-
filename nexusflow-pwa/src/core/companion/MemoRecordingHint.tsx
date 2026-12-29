import React from 'react';
import { Headphones, WifiOff } from 'lucide-react';
import { OFFLINE_AUDIO_MAX_DURATION_SEC } from '../../services/offlineAudioQueue';

/** Im Funkloch oder über Kopfhörer läuft statt der Spracherkennung eine Aufnahme. Bedient wird sie mit demselben Knopf. */
export const MemoRecordingHint: React.FC<{ seconds: number | null }> = ({ seconds }) => {
  const offline = navigator.onLine === false;
  return seconds === null ? null : (
    <div
      role="status"
      data-testid="memo-recording-hint"
      className="px-3 py-2 rounded-xl bg-[#E5A93C]/10 border border-[#E5A93C]/30 text-[#E5A93C] text-xs leading-snug flex items-center gap-2"
    >
      {offline ? (
        <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
      ) : (
        <Headphones className="w-4 h-4 shrink-0" aria-hidden="true" />
      )}
      <span className="flex-1 min-w-0">
        {offline
          ? 'Kein Netz. Ich nehme dich auf, zum Beenden aufs Sechseck tippen.'
          : 'Ich nehme dich auf. Mach eine Pause oder tipp aufs Sechseck, dann geht es los.'}
      </span>
      <span className="tabular-nums font-bold shrink-0">
        {seconds} / {OFFLINE_AUDIO_MAX_DURATION_SEC} s
      </span>
    </div>
  );
};
