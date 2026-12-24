import { LOOK_AT } from '../audio-i18n';
import { POP_ENTRANCE_RISE_MS, POP_RISE_MS } from '../blocks-ui';
import type { KeyDownSource } from '../blocks-ui';
import { copyKey, format, melodyTitleKey } from '../content';
import type { CopyKey, Lang, Puzzle } from '../content';
import type { BlackKeyRule, MelodyNote } from '../music-core';

// Music Island's knobs and lines (Phase 25a, PRD §4, §8, §11). The defaults
// below are PRD §11's; each is Ted's to change in a line (sign-hints.ts style).
// Kept out of hints.ts: a stop here builds nothing.

// When the sung name (do, re, mi…) is said (PRD §11 #9, review #1): 'listen',
// as Amber plays a phrase first (each note's name 150 ms after its note, never
// cutting the piano off), and as the child presses the right key on a stop
// that lights it ('glow'); help and a tap on the score always say it.
// 'always': also on every right key of a 'digit' stop; 'help': only help and
// taps; 'never': not even those (help's other lines still speak).
export type SaySyllable = 'never' | 'help' | 'listen' | 'always';
export const SAY_SYLLABLE: SaySyllable = 'listen';
// The name comes this long after its note (the piano first, then the voice).
// Kept for the real phone (Phase 25b, 25a review risk 3): iOS may duck or cut
// the piano while speech plays; listen there before moving it.
export const SYLLABLE_DELAY_MS = 150;

// What the synthesizer is given to say for a sung name (Phase 25b, 25a review
// risk 4). The keys and help show "do re mi" (copy `syllable.*`); an English
// voice reads "do" as "doo" and "re" as "ree", so it is handed the Sound of
// Music's own words, which every English voice says the way the song does
// (Doe, a deer; Ray, a drop of golden sun; Me, a name I call myself; Fah…;
// Sew → "so"; La; Tea…). No SSML: the Web Speech voices ignore it. Chosen
// without a real voice; Ted listens on the phone and changes a word here.
// Chinese says the copy as it is: 哆 来 咪 发 唆 拉 西 高音哆.
export const SPOKEN_SYLLABLES_EN: Readonly<Record<MelodyNote, string>> = {
  1: 'doe',
  2: 'ray',
  3: 'me',
  4: 'fah',
  5: 'so',
  6: 'la',
  7: 'tea',
  8: 'high doe',
};

// The sung name as spoken (SPOKEN_SYLLABLES_EN in English).
export function spokenSyllable(d: MelodyNote, lang: Lang): string {
  return lang === 'en' ? SPOKEN_SYLLABLES_EN[d] : format(syllableKey(d), lang);
}

// A black key sounds and goes down, and is never judged (PRD §11 #3, review
// #3): no wobble, no count towards the glow, no stop to Amber's playing.
// 'miss' counts it as a wrong key.
export const BLACK_KEY_MISS: BlackKeyRule = 'ignore';

// Wrong white keys on a note before its key lights (PRD §11 #6): 1; 0 = never.
export const GLOW_AFTER_WRONG = 1;

// Which fingers are judged (PRD §4.1 #4, §11 #13; 25a review B1, decided by
// the orchestrator for Ted). Every finger that lands on a key is judged, in
// the order they land, whatever else is held: a palm or the other hand
// resting on a key (white or black) never stops the game, and 3 3 3 played by
// changing fingers moves on three times. 'every-press': so. 'first-of-chord':
// of fingers landing within CHORD_MS of each other only the first is judged
// (PRD's "two at once, the first counts"; how wide "at once" is wants real
// hands, review risk 1).
export type MultiTouch = 'every-press' | 'first-of-chord';
export const MULTI_TOUCH: MultiTouch = 'every-press';
export const CHORD_MS = 60;
// A finger sliding onto a key (a glissando) sounds it; 'judged' would judge
// it like a finger landing there. PRD §11 #13: 'sound-only'.
export type Glissando = 'sound-only' | 'judged';
export const GLISSANDO: Glissando = 'sound-only';

// Whether a key going down is judged: by how it went down and how long after
// the last finger landed (ms; Infinity for the first).
export function judges(how: KeyDownSource, sinceLastDown: number, multiTouch: MultiTouch = MULTI_TOUCH, glissando: Glissando = GLISSANDO): boolean {
  if (how === 'slide') {
    return glissando === 'judged';
  }
  return multiTouch === 'every-press' || sinceLastDown >= CHORD_MS;
}

// Amber plays each phrase first (PRD §11 #5, pedagogy §8): 'phrase'; 'stop'
// only the first phrase as the stop opens; 'off' never.
export type ListenFirst = 'phrase' | 'stop' | 'off';
export const LISTEN_FIRST: ListenFirst = 'phrase';
// Listen first: the phrase starts this long after it comes in, then a note
// every LISTEN_STEP_MS (PRD §11 #14).
export const LISTEN_LEAD_MS = 500;
export const LISTEN_STEP_MS = 500;
// The stop's first phrase waits longer (25a review S1): the opening's `look`
// chime rings 450 – 730 ms in (sfx LOOK_AT; a boss's arrival 0 – 630 ms), so
// at 500 ms Amber's first note landed inside it. At 900 ms it comes 170 ms
// after the chime has gone. Later phrases (and a phrase heard again after the
// phone was turned) keep LISTEN_LEAD_MS.
export const OPEN_LISTEN_LEAD_MS = 900;
// How loud Amber plays (the child's own keys are 1).
export const LISTEN_GAIN = 0.75;
export const PLAYBACK_GAIN = 0.9;

// A phrase of this many notes or more is played back once it is done; shorter
// ones go straight on (PRD §11 #15, review #15: n1's single notes are not
// heard three times). The whole tune is always played back at the end.
export const PLAYBACK_MIN_NOTES = 3;
// The pause before a phrase's playback, and its pace.
export const PHRASE_PAUSE_MS = 320;
export const PLAYBACK_STEP_MS = 420;
// A short phrase goes on after this long.
export const SHORT_PHRASE_MS = 250;
// Help's third step: Amber plays the phrase slowly.
export const HELP_STEP_MS = 600;

// The help clock (PRD §4.3, review #16): it starts when Amber's playing ends
// (or is interrupted), and any touch starts it again. The island's first
// stop: the "like this" hand after DEMO_AFTER_MS, no nudge first; every other
// stop: the nudge (the key lights, the digit drops towards it) after
// NUDGE_AFTER_MS, the hand DEMO_AFTER_MS after that.
export const NUDGE_AFTER_MS = 8000;
export const DEMO_AFTER_MS = 5000;
// The hand: in, down on the key (its note) at DEMO_PRESS_MS, gone at DEMO_SHOWN_MS.
export const DEMO_PRESS_MS = 450;
export const DEMO_SHOWN_MS = 1500;

// The finished tune (PRD §4.1 #7, Phase 25a-5b): the paper at once, the tune
// played back half a second later, and the success sound (a boss's fanfare)
// only once the playback is over: PASS_SOUND_AFTER_MS after the last played-
// back note starts. The piano has its own limiter bus and the sounds do not
// (D-147), so a fanfare on top of the playback's last note could run past
// full scale; staggered, it never meets more than that note's tail.
// 'with-playback' plays it as the playback starts (louder, the old way).
// Phase 25b: the sound's own first note waits SOLVE_AFTER (0.1 s, sfx) as
// after a drop, so it starts about 700 ms after the last note's attack; that
// note is on the audio clock and this sound on a timer read against another
// reading of that clock (it moves in audio-callback blocks), so the gap is
// about 700 ms and never noticeably shorter (review S9: a block, 10 – 20 ms
// on Android, at most).
export type PassSound = 'after-playback' | 'with-playback';
export const PASS_SOUND: PassSound = 'after-playback';
export const PASS_SOUND_AFTER_MS = 600;
export const TUNE_PLAYBACK_AFTER_MS = 500;
// The pass card's buttons (hear it again, play again, the way on; 25a review
// I4, PRD §4.1 #7): 'at-once', PASS_BUTTONS_AFTER_MS after the card slides in
// (PASS_CARD_AFTER_MS into the tune's playback, Phase 25b), the playback going
// on under them; ★17's whole tune is ~24 s and nothing made the child wait
// for it. 'after-playback' (as first built): only once the playback and the
// success sound are over. Whether the success sound itself should ring as the
// tune is done (before the playback) instead of after it is D-160's open
// option, not taken here.
export type PassButtons = 'at-once' | 'after-playback';
export const PASS_BUTTONS: PassButtons = 'at-once';
export const PASS_BUTTONS_AFTER_MS = 300;

// How long a key Amber plays shows pressed (Keyboard `lit`).
export const LIT_MS = 260;

// Amber's notes on the audio clock (Phase 25b, 25a review risk 5): each note of
// a listen-first, a help step or a playback is handed to the piano this long
// before it is due, with its exact time on the AudioContext's clock, so a
// late timer (a busy low-end Android) no longer makes the tune limp. The key
// going down and the digit hopping stay on timers. Longer than any timer's
// lateness worth hiding; a note handed over and then cut off (a key pressed
// during listen-first) is taken back.
export const SCHEDULE_AHEAD_MS = 150;

// The stop's opening (Phase 25b, PRD §4.1 #2, §6.3). The score strip pops in
// (usePop's entrance: 0.6 → 1.4 in SCORE_POP_RISE_MS, then a spring) so that
// it peaks just as the `look` chime rings (sfx LOOK_AT, 0.45 s): it starts at
// SCORE_POP_AT_MS. A boss ('score', BossOpening): its ★ pops first, at
// STAR_POP_AT_MS (with boss-arrive's long high do, and its peak with the
// chime), and the strip pops once the star's own rise (STAR_RISE_MS) is
// over. Amber leans towards the strip as it pops. The rises are usePop's own
// (review S3): a change there moves these with it.
export const SCORE_POP_RISE_MS = POP_ENTRANCE_RISE_MS;
export const SCORE_POP_AT_MS = Math.round(LOOK_AT * 1000) - SCORE_POP_RISE_MS;
export const STAR_RISE_MS = POP_RISE_MS;

// The finished tune (Phase 25b, PRD §4.1 #7, §6.3): the whole tune is played
// back first (TUNE_PLAYBACK_AFTER_MS after the last key), the paper falls with
// its first note, and the pass card slides down PASS_CARD_AFTER_MS after
// that; its buttons follow PASS_BUTTONS_AFTER_MS later (PASS_BUTTONS).
export const PASS_CARD_AFTER_MS = 300;

// The pass card's two quiet buttons (hear it again, play again) are round
// icons below this window width, pills from here up. PRD §6.1 asks for icons
// on the SE (667 px); measured, the English "You played Mary Had a Little
// Lamb!" was cut short beside pills on 874 × 370 too, so every phone in
// landscape gets the icons (the pills are for a tablet).
export const PASS_PILLS_FROM = 1000;

// The sung name of a digit (PRD §8: 哆 来 咪 … 高音哆).
export function syllableKey(d: MelodyNote | number): CopyKey {
  return copyKey(`syllable.${d}`);
}

// What a stop is called on its score: its song's name, or the stop's own (n1
// "哆 来 咪", n9 "哆来咪 · 开头"…); content builds the key (review S5).
export function titleKey(puzzle: Puzzle): CopyKey {
  return melodyTitleKey(puzzle.ref.nodeId, puzzle.melody?.tune);
}

export function titleOf(puzzle: Puzzle, lang: Lang): string {
  return format(titleKey(puzzle), lang);
}

// The pass card's line (25a review S7, decided): a song is named ("You played
// Twinkle, Twinkle!"); a stop without one says only "You played it!" (its
// name stays in the score's small title).
export function passLine(puzzle: Puzzle, lang: Lang): string {
  const tune = puzzle.melody?.tune ?? null;
  return tune === null ? format(copyKey('feedback.melody.pass.plain'), lang) : format(copyKey('feedback.melody.pass'), lang, { tune: titleOf(puzzle, lang) });
}

// The small line under the score: carrying on from last time, a phrase just
// done, or what to do (the glowing key / the number on the score).
export type MelodyCaption = 'resume' | 'phrase' | 'task';
export function captionKey(puzzle: Puzzle, caption: MelodyCaption): CopyKey {
  if (caption === 'resume') {
    return copyKey('feedback.melody.resume');
  }
  if (caption === 'phrase') {
    return copyKey('feedback.melody.phrase');
  }
  return puzzle.prompt;
}

// Help, by step (PRD §4.3): 1 "press mi", 2 "like this", 3 "listen". Said,
// never shown. Step 1 names the note as the keys and the copy write it ("Press
// mi"; review S6): the spoken spellings (SPOKEN_SYLLABLES_EN) are for a name
// said on its own, where "me" or "tea" reads as the note; inside a sentence
// "Press me" is another sentence altogether.
export function helpLine(step: number, target: MelodyNote, lang: Lang): { readonly key: CopyKey; readonly params: Readonly<Record<string, string>> } {
  if (step <= 1) {
    return { key: copyKey('hint.melody.press'), params: { syllable: format(syllableKey(target), lang) } };
  }
  return { key: copyKey(step === 2 ? 'hint.melody.like' : 'hint.melody.listen'), params: {} };
}

// Whether a sung name is said on this occasion, by SAY_SYLLABLE.
export function saysSyllable(occasion: 'listen' | 'glow-hit' | 'digit-hit' | 'help' | 'tap', rule: SaySyllable = SAY_SYLLABLE): boolean {
  switch (occasion) {
    case 'listen':
    case 'glow-hit':
      return rule === 'listen' || rule === 'always';
    case 'digit-hit':
      return rule === 'always';
    case 'help':
    case 'tap':
      return rule !== 'never';
  }
}
