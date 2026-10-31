import { Platform } from 'react-native';

import { createSilentVoice, createWebVoice, speakKey } from '../audio-i18n';
import type { Voice } from '../audio-i18n';
import type { CopyKey, Lang } from '../content';

// One voice for the whole app. Web: the browser's own synthesizer; native: silent until expo-speech lands (D-031).
export const voice: Voice = Platform.OS === 'web' ? createWebVoice() : createSilentVoice();

export function say(lang: Lang, key: CopyKey, params: Readonly<Record<string, string | number>> = {}, interrupt = true): void {
  speakKey(voice, key, lang, params, { interrupt });
}

// Warm the voice in the first touch of a visit (Phase 25b, 25a review risk 2):
// Music Island's sung names are the first speech that starts from a timer
// (Amber's listen-first), not from a tap, and iOS Safari may silently drop a
// page's first speech outside a gesture. sound.ts calls this from the first
// touch that counts as one; it speaks one silent blank, once per visit.
// false: no warm-up (the first sung name may then be lost on iOS).
export const WARM_SPEECH = true;
let warmed = false;

export function warmVoice(): void {
  if (!WARM_SPEECH || warmed) {
    return;
  }
  warmed = true;
  voice.warm();
}
