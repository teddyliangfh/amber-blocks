import type { CancelStrike } from '../audio-i18n';
import type { MelodyNote } from '../music-core';
import type { Song, SongNote } from './garland-hints';
import { SCHEDULE_AHEAD_MS } from './melody-hints';
import { audioNow, ring } from './sound';

// Many lights in a row, quieter than one by itself.
export const SONG_GAIN = 0.55;

// Lights singing, `lead` ms from now: each note is handed to the bells a little
// ahead with its exact time on the audio clock, so a late timer does not make
// the string limp; what shows runs on timers beside it (`note`, on the beat; an
// empty socket's comes too, in silence). `end` once the last one's beat is
// over. The return stops it all, the notes already handed over included.
export function singLights(song: Song, lead: number, on: { readonly note: (note: SongNote, index: number) => void; readonly end?: () => void }): CancelStrike {
  const timers: ReturnType<typeof setTimeout>[] = [];
  const notes: CancelStrike[] = [];
  const clock = audioNow();
  song.notes.forEach((note, index) => {
    const ms = lead + note.at;
    const n = note.n as MelodyNote | null;
    if (n !== null && clock !== null) {
      timers.push(setTimeout(() => notes.push(ring(n, SONG_GAIN, clock + ms / 1000)), Math.max(0, ms - SCHEDULE_AHEAD_MS)));
    }
    timers.push(
      setTimeout(() => {
        // No clock yet (nothing touched), or a phone without one: now.
        if (n !== null && clock === null) {
          notes.push(ring(n, SONG_GAIN));
        }
        on.note(note, index);
      }, ms),
    );
  });
  timers.push(setTimeout(() => on.end?.(), lead + song.length));
  return () => {
    timers.forEach(clearTimeout);
    notes.forEach((cancel) => cancel());
  };
}
