import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActiveAudioRecorderSession,
  OfflineRecordingResult,
  isMediaRecorderSupported,
  processOfflineAudioMemo,
  startOfflineAudioRecording
} from '../services/offlineAudioQueue';

interface DiktatOptions {
  onText: (text: string) => void;
  /** Aufnehmen über das Mikrofon am Kopfhörer; braucht den KI-Schlüssel zum Umschreiben */
  headset?: boolean;
  apiKey?: string;
}

/** Sprechen statt tippen, für freie Textfelder. Läuft, bis man es ausschaltet oder die App verlässt. */
export function useDiktat({ onText, headset = false, apiKey = '' }: DiktatOptions) {
  const [active, setActive] = useState(false);
  const [live, setLive] = useState('');
  const [hint, setHint] = useState('');
  const activeRef = useRef(false);
  const liveRef = useRef('');
  const recognitionRef = useRef<any>(null);
  const memoRef = useRef<ActiveAudioRecorderSession | null>(null);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;

  const Recognition =
    typeof window === 'undefined' ? null : (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  const overHeadset = headset && Boolean(apiKey.trim()) && isMediaRecorderSupported();
  const supported = overHeadset || Boolean(Recognition);

  const show = (text: string) => {
    liveRef.current = text;
    setLive(text);
  };

  const finishMemo = async (res: OfflineRecordingResult) => {
    memoRef.current = null;
    activeRef.current = false;
    setActive(false);
    if (!res.ok || !res.audioDataUrl) {
      setHint(res.error || 'Die Aufnahme hat nicht geklappt.');
      return;
    }
    setHint('Ich schreibe es auf …');
    const written = await processOfflineAudioMemo(
      {
        id: 'diktat',
        projectId: '',
        createdAt: new Date().toISOString(),
        durationSec: res.durationSec,
        mimeType: res.mimeType,
        audioDataUrl: res.audioDataUrl,
        status: 'queued'
      },
      apiKey
    );
    if (written.ok && written.transcript) {
      setHint('');
      onTextRef.current(written.transcript);
    } else {
      setHint(written.error || 'Das konnte ich nicht aufschreiben. Sprich es bitte noch einmal.');
    }
  };

  const stop = useCallback(() => {
    activeRef.current = false;
    setActive(false);
    const memo = memoRef.current;
    if (memo) {
      memoRef.current = null;
      void memo.stop().then(finishMemo);
    }
    // Was noch nicht als fertig gemeldet war, geht nicht verloren
    if (liveRef.current.trim()) onTextRef.current(liveRef.current);
    show('');
    try {
      recognitionRef.current?.abort?.();
    } catch {
      // war schon aus
    }
    recognitionRef.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey]);

  const listen = () => {
    const recognition = new Recognition();
    recognition.lang = 'de-DE';
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.onresult = (event: any) => {
      if (recognitionRef.current !== recognition) return;
      const result = event.results[event.results.length - 1];
      const text = Array.from(event.results as ArrayLike<any>, (r) => r[0].transcript).join(' ');
      if (result.isFinal) {
        show('');
        onTextRef.current(text);
      } else {
        show(text);
      }
    };
    recognition.onerror = (event: any) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed' || event.error === 'network' || event.error === 'audio-capture') {
        activeRef.current = false;
        setHint(
          event.error === 'network'
            ? 'Zum Diktieren brauche ich Internet.'
            : event.error === 'audio-capture'
              ? 'Ich finde kein Mikrofon.'
              : 'Das Mikrofon ist nicht freigegeben.'
        );
      }
    };
    // Der Browser hört nach jedem Satz auf; bis zum Ausschalten geht es gleich weiter
    recognition.onend = () => {
      if (recognitionRef.current !== recognition) return;
      if (liveRef.current.trim()) onTextRef.current(liveRef.current);
      show('');
      recognitionRef.current = null;
      if (activeRef.current) window.setTimeout(() => activeRef.current && !recognitionRef.current && listen(), 200);
      else setActive(false);
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      activeRef.current = false;
      setActive(false);
    }
  };

  const start = async () => {
    if (activeRef.current || !supported) return;
    setHint('');
    activeRef.current = true;
    setActive(true);
    if (!overHeadset) {
      listen();
      return;
    }
    const started = await startOfflineAudioRecording(undefined, (res) => void finishMemo(res), {
      headset: true,
      stopAfterSilenceMs: 2500
    });
    if (!started.ok || !started.session) {
      activeRef.current = false;
      setActive(false);
      setHint(started.error || 'Das Mikrofon ist nicht freigegeben.');
      return;
    }
    if (!activeRef.current) {
      void started.session.stop();
      return;
    }
    memoRef.current = started.session;
  };

  useEffect(() => {
    const onHide = () => {
      if (document.hidden && activeRef.current) stop();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      if (activeRef.current) stop();
    };
  }, [stop]);

  return { supported, active, live, hint, toggle: () => (activeRef.current ? stop() : void start()) };
}
