import { useSyncExternalStore } from 'react';

import { KEY_LABEL } from '../blocks-ui';
import type { KeyLabel } from '../blocks-ui';
import { SAY_SYLLABLE } from './melody-hints';
import type { SaySyllable } from './melody-hints';

// Music Island's parents' area switches (Phase 25b, PRD §10.3): what the keys
// say, and when Amber says the sung names. Like the sound switch (sound.ts
// SFX_MUTED_KEY) and the piano's volume (PIANO_GAIN_KEY, kept in sound.ts
// with the player it turns down), each lives in localStorage on this device,
// never in the progress archive: a per-device convenience, nothing to save,
// migrate or reset. Until a parent picks one, the defaults are the code's
// constants (KEY_LABEL, SAY_SYLLABLE), Ted's to change in a line.
export const KEY_LABEL_KEY = 'amber-blocks/piano-labels';
export const SAY_SYLLABLE_KEY = 'amber-blocks/piano-syllables';

export const KEY_LABELS: ReadonlyArray<KeyLabel> = ['jianpu', 'both', 'none'];
// The two the parents' area offers (PRD §10.3: "as Amber plays first" /
// "only when help is asked for"). A stored 'always' or 'never' is honoured.
export type SyllableChoice = 'listen' | 'help';
export const SYLLABLE_CHOICES: ReadonlyArray<SyllableChoice> = ['listen', 'help'];
const SAY_SYLLABLES: ReadonlyArray<SaySyllable> = ['never', 'help', 'listen', 'always'];

// Which of the two the parents' area lights for a stored rule (25b review
// S5): the nearest. 'always' says the names when Amber plays first and more,
// so "as Amber plays first"; 'never' says them even less than help does, so
// "only when help is asked for". The rule itself stays as stored until a
// parent picks one.
export function syllableChoiceOf(rule: SaySyllable): SyllableChoice {
  return rule === 'listen' || rule === 'always' ? 'listen' : 'help';
}

export interface MusicSettings {
  readonly label: KeyLabel;
  readonly syllables: SaySyllable;
}

function read<T extends string>(key: string, allowed: ReadonlyArray<T>, fallback: T): T {
  try {
    const v = globalThis.localStorage?.getItem(key);
    return allowed.find((a) => a === v) ?? fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: string): void {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    // Private mode: the switch still holds for this visit.
  }
}

function load(): MusicSettings {
  return { label: read(KEY_LABEL_KEY, KEY_LABELS, KEY_LABEL), syllables: read(SAY_SYLLABLE_KEY, SAY_SYLLABLES, SAY_SYLLABLE) };
}

let current: MusicSettings = load();
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function musicSettings(): MusicSettings {
  return current;
}

function update(next: MusicSettings): void {
  current = next;
  listeners.forEach((l) => l());
}

export function setKeyLabel(label: KeyLabel): void {
  write(KEY_LABEL_KEY, label);
  update({ ...current, label });
}

export function setSaySyllable(syllables: SaySyllable): void {
  write(SAY_SYLLABLE_KEY, syllables);
  update({ ...current, syllables });
}

// Reads localStorage again (tests; a parent's change in another tab is not
// followed: one device, one child).
export function reloadMusicSettings(): void {
  update(load());
}

// The switches as they are now; a page under the parents' area sees a change
// as soon as it is made.
export function useMusicSettings(): MusicSettings {
  return useSyncExternalStore(subscribe, musicSettings, musicSettings);
}
