import type { SfxName } from '../audio-i18n';
import { chapterId, copyKey } from '../content';
import type { ChapterId, CopyKey } from '../content';
import { playAuld } from './auld';
import { playCarol } from './carol';

// What each holiday island brings with it, one row an island: its greeting,
// its button on the map, Amber's hat, the weather, its music. Until the second
// one all of this was written as "the holiday island"; a screen now asks for
// its own island's row, and an island without one is not a holiday island
// (holidays.test.ts holds the rows to content's HOLIDAY_ISLANDS).
export interface Holiday {
  // On its done page, said by Amber when tapped.
  readonly greeting: CopyKey;
  // The map's button to it: its name, its picture, the sound of the way there.
  readonly entry: CopyKey;
  readonly button: 'tree' | 'firework';
  readonly entrySound: SfxName;
  // Amber's Santa hat, on its stops and its done page.
  readonly hat: boolean;
  // Snow over its part of the map and its done page.
  readonly snow: boolean;
  // Its own tune on the done page instead of the fanfare, played once.
  readonly music: () => { readonly cancel: () => void };
  // The stop its guest stands beside on the map, counted from 0.
  readonly guestAt: number;
}

export const HOLIDAYS: Readonly<Partial<Record<ChapterId, Holiday>>> = {
  [chapterId('ch8')]: {
    greeting: copyKey('xmas.greeting'),
    entry: copyKey('xmas.entry'),
    button: 'tree',
    entrySound: 'sleigh',
    hat: true,
    snow: true,
    music: () => playCarol(),
    guestAt: 5,
  },
  [chapterId('ch9')]: {
    greeting: copyKey('newyear.greeting'),
    entry: copyKey('newyear.entry'),
    button: 'firework',
    entrySound: 'whoosh',
    hat: false,
    snow: false,
    music: () => playAuld(),
    guestAt: 4,
  },
};
