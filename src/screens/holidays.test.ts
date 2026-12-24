import { CHAPTERS, HOLIDAY_ISLANDS, chapterId, format } from '../content';
import { notesFor } from '../audio-i18n/sfx';
import { HOLIDAYS } from './holidays';

jest.mock('./sound', () => ({ audioNow: () => null, ring: () => () => undefined, ringKey: () => () => undefined }));

test('a row for every holiday island and for no other', () => {
  expect(Object.keys(HOLIDAYS).sort()).toEqual([...HOLIDAY_ISLANDS].sort());
});

test('every row can be used: its words exist, its sound sounds, its guest stands by a stop of its own, its music starts and stops', () => {
  for (const [id, holiday] of Object.entries(HOLIDAYS)) {
    for (const key of [holiday!.greeting, holiday!.entry]) {
      expect(format(key, 'zh')).not.toBe('');
      expect(format(key, 'en')).not.toBe('');
    }
    expect(notesFor(holiday!.entrySound).length).toBeGreaterThan(0);
    expect(CHAPTERS.find((c) => c.id === id)!.nodes[holiday!.guestAt]).toBeDefined();
    expect(() => holiday!.music().cancel()).not.toThrow();
  }
});

test('Christmas Island as it was: the tree button, sleigh bells, the hat, the snow, the crab by its sixth stop', () => {
  expect(HOLIDAYS[chapterId('ch8')]).toMatchObject({ greeting: 'xmas.greeting', entry: 'xmas.entry', button: 'tree', entrySound: 'sleigh', hat: true, snow: true, guestAt: 5 });
});

test('Fireworks Island: its own button and sound, no hat and no snow, the cockatoo by its fifth stop', () => {
  expect(HOLIDAYS[chapterId('ch9')]).toMatchObject({ greeting: 'newyear.greeting', entry: 'newyear.entry', button: 'firework', entrySound: 'whoosh', hat: false, snow: false, guestAt: 4 });
});
