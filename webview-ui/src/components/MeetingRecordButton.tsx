import { useRef, useState } from 'react';

import { Button } from './ui/Button.js';
import { PixelIcon } from './ui/PixelIcon.js';

/** One recording part. Short enough to stay far under the chat upload cap
 *  (25 MB; ~2.4 MB at 32 kbps) and to lose at most this much to a closed tab:
 *  every finished part is already on the server. */
const PART_MS = 10 * 60 * 1000;

/** Save one part on the office PC, through the chat's upload route
 *  (~/.pixel-agents/uploads/). */
async function uploadPart(blob: Blob, name: string): Promise<boolean> {
  const token = new URLSearchParams(location.search).get('token') ?? '';
  try {
    const res = await fetch(
      `/api/chat/upload?token=${encodeURIComponent(token)}&name=${encodeURIComponent(name)}`,
      { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: blob },
    );
    return res.ok;
  } catch {
    return false;
  }
}

function meetingId(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `meeting-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}`;
}

/**
 * Records a meeting from this browser (fork feature): the audio of a shared
 * tab or screen, mixed with the microphone, saved on the office PC in
 * ten-minute parts. Desktop Chromium only (phones cannot share audio).
 */
export function MeetingRecordButton() {
  const [state, setState] = useState<'idle' | 'recording' | 'failed'>('idle');
  const stopRef = useRef<(() => void) | null>(null);

  async function start() {
    let display: MediaStream;
    try {
      display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    } catch {
      return; // picker dismissed
    }
    if (display.getAudioTracks().length === 0) {
      // "Share audio" was left unticked: there is nothing to record.
      display.getTracks().forEach((t) => t.stop());
      setState('failed');
      return;
    }
    let mic: MediaStream | null = null;
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      // No microphone (or refused): the shared audio alone is still a recording.
    }
    const ctx = new AudioContext();
    // The click that started this is two prompts back; a context made this
    // late can start suspended, which records silence.
    void ctx.resume();
    const out = ctx.createMediaStreamDestination();
    ctx.createMediaStreamSource(display).connect(out);
    if (mic) ctx.createMediaStreamSource(mic).connect(out);

    const id = meetingId();
    let part = 0;
    let stopped = false;
    let rec: MediaRecorder;
    let timer: ReturnType<typeof setTimeout>;
    // ponytail: each part is its own recorder, so parts play standalone; a few
    // ms are lost at each ten-minute seam. One recorder with timeslice chunks
    // would be seamless but only the first chunk carries the header.
    const next = () => {
      const n = ++part;
      const chunks: Blob[] = [];
      rec = new MediaRecorder(out.stream, {
        mimeType: 'audio/webm;codecs=opus',
        audioBitsPerSecond: 32000,
      });
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => {
        const name = `${id}-part${String(n).padStart(2, '0')}.webm`;
        void uploadPart(new Blob(chunks, { type: 'audio/webm' }), name).then((ok) => {
          if (!ok) setState('failed');
        });
      };
      rec.start();
      timer = setTimeout(() => {
        rec.stop();
        next();
      }, PART_MS);
    };
    const stop = () => {
      if (stopped) return;
      stopped = true;
      clearTimeout(timer);
      rec.stop();
      display.getTracks().forEach((t) => t.stop());
      mic?.getTracks().forEach((t) => t.stop());
      void ctx.close();
      stopRef.current = null;
      setState((s) => (s === 'failed' ? s : 'idle'));
    };
    // The browser's own "Stop sharing" ends the recording too.
    display.getTracks().forEach((t) => t.addEventListener('ended', stop));
    stopRef.current = stop;
    next();
    setState('recording');
  }

  const recording = state === 'recording';
  return (
    <Button
      size="icon"
      variant={recording ? 'active' : 'default'}
      onClick={() => (recording ? stopRef.current?.() : void start())}
      aria-pressed={recording}
      className="ctl-btn mt-4"
      title={
        recording
          ? 'Stop recording'
          : state === 'failed'
            ? 'Recording failed: share a tab or screen with audio'
            : 'Record meeting'
      }
    >
      <span className={`flex ${recording ? 'text-danger' : ''}`}>
        <PixelIcon name={state === 'failed' ? 'warning' : 'dot'} />
      </span>
    </Button>
  );
}
