/**
 * Free play on the piano (Phase 25-0) with the real progress provider in
 * jsdom. The keyboard is wrapped only to hand its props to the test, so a key
 * going down is exactly what the gesture would report.
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { KeyboardProps } from '../blocks-ui';
import { STORAGE_KEY, createInitialState, memoryStorage, serialize } from '../progress';
import type { ProgressStorage } from '../progress';
import { PIANO_HELLO, PianoScreen } from './PianoScreen';
import { KEY_LABEL_KEY, reloadMusicSettings, setKeyLabel } from './music-settings';
import { ProgressProvider } from './progress-store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockRouter = { replace: jest.fn(), push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
// Whether the page is on top (false: another one pushed over it).
const mockFocus = { focused: true };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({}), useIsFocused: () => mockFocus.focused }));
const mockStrikes: string[] = [];
// The parents' area setting, and what the players are on now.
const mockSound = { setting: false, muted: false, kept: 0 };
jest.mock('./sound', () => ({
  play: () => undefined,
  strike: (key: number, gain?: number) => mockStrikes.push(gain === undefined ? String(key) : `${key}@${gain}`),
  setSoundMuted: (m: boolean) => {
    mockSound.kept += 1;
    mockSound.setting = m;
    mockSound.muted = m;
  },
  muteForNow: (m: boolean | null) => {
    mockSound.muted = m ?? mockSound.setting;
  },
  sfx: { isMuted: () => mockSound.muted },
  piano: { isMuted: () => mockSound.muted },
}));
const mockOrientation = { locks: 0, releases: 0 };
jest.mock('../web-shell/orientation', () => ({
  ...jest.requireActual('../web-shell/orientation'),
  tryLockLandscape: async () => {
    mockOrientation.locks += 1;
    return false;
  },
  release: async () => {
    mockOrientation.releases += 1;
  },
}));
const mockKeyboard: { current: KeyboardProps | null; mounts: number } = { current: null, mounts: 0 };
jest.mock('../blocks-ui', () => {
  const actual = jest.requireActual('../blocks-ui');
  const { createElement, useEffect } = jest.requireActual('react');
  return {
    ...actual,
    Keyboard: (props: KeyboardProps) => {
      mockKeyboard.current = props;
      useEffect(() => {
        mockKeyboard.mounts += 1;
      }, []);
      return createElement(actual.Keyboard, props);
    },
  };
});

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  mockStrikes.length = 0;
  Object.assign(mockSound, { setting: false, muted: false, kept: 0 });
  mockFocus.focused = true;
  mockOrientation.locks = 0;
  mockOrientation.releases = 0;
  mockKeyboard.current = null;
  mockKeyboard.mounts = 0;
  mockRouter.dismissTo.mockClear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

// The window react-native-web reports (no visualViewport in jsdom: it reads the root element).
function setWindow(width: number, height: number) {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: height });
  window.dispatchEvent(new Event('resize'));
}

async function settle() {
  for (let i = 0; i < 3; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

async function open(width: number, height: number, language: 'zh' | 'en' = 'zh', storage: ProgressStorage = memoryStorage({ [STORAGE_KEY]: serialize({ ...createInitialState(5), language }) })) {
  act(() => setWindow(width, height));
  await act(async () => {
    root.render(
      <GestureHandlerRootView>
        <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width, height }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
          <ProgressProvider storage={storage}>
            <PianoScreen />
          </ProgressProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>,
    );
  });
  await settle();
  return storage;
}

const q = (id: string) => container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const shown = (el: HTMLElement | null) => el !== null && getComputedStyle(el).display !== 'none';

describe('PianoScreen (Phase 25-0, PRD §6.5)', () => {
  test('landscape: the piano, Amber, the menu; no card. Coming in, one soft middle C', async () => {
    await open(667, 331);
    expect(shown(q('piano-page'))).toBe(true);
    expect(q('turn-card')).toBeNull();
    expect(q('amber-guide')).not.toBeNull();
    expect(q('piano-menu')).not.toBeNull();
    expect(mockKeyboard.current).not.toBeNull();
    expect(mockKeyboard.current!.label).toBe('jianpu');
    expect(mockKeyboard.current!.glow).toBeNull();
    expect(mockStrikes).toEqual([`${PIANO_HELLO.key}@${PIANO_HELLO.gain}`]);
  });

  test('a key going down is its note at once; lifting does nothing; nothing is written to progress', async () => {
    const storage = await open(874, 370);
    const saved = await storage.getItem(STORAGE_KEY);
    act(() => mockKeyboard.current!.onDown(64));
    act(() => mockKeyboard.current!.onDown(66));
    act(() => mockKeyboard.current!.onUp(64));
    expect(mockStrikes.slice(1)).toEqual(['64', '66']);
    await settle();
    expect(await storage.getItem(STORAGE_KEY)).toBe(saved);
  });

  test('upright: the turn-the-phone card over the piano, which stays mounted; turning back shows it again', async () => {
    await open(375, 812);
    expect(q('turn-card')).not.toBeNull();
    expect(q('turn-card')!.textContent).toContain('把手机横过来');
    expect(q('turn-card')!.textContent).toContain('横着弹琴');
    expect(shown(q('piano-page'))).toBe(false);
    expect(mockKeyboard.mounts).toBe(1);
    // A touch on the card asks for the landscape lock (Android).
    act(() => q('turn-card-touch')!.click());
    expect(mockOrientation.locks).toBe(1);
    await act(async () => setWindow(812, 375));
    await settle();
    expect(q('turn-card')).toBeNull();
    expect(shown(q('piano-page'))).toBe(true);
    expect(mockKeyboard.mounts).toBe(1);
  });

  test('back to the map from the card and from the menu; leaving gives the orientation back', async () => {
    await open(390, 844, 'en');
    expect(q('turn-card')!.textContent).toContain('Turn your phone');
    act(() => q('turn-map')!.click());
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
    mockRouter.dismissTo.mockClear();
    await act(async () => setWindow(844, 390));
    await settle();
    act(() => q('piano-menu')!.click());
    expect(q('piano-menu-card')).not.toBeNull();
    act(() => q('piano-menu-map')!.click());
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
    expect(mockOrientation.releases).toBe(0);
    act(() => root.unmount());
    expect(mockOrientation.releases).toBe(1);
    root = createRoot(container);
  });

  test('the menu: sound off and on again (for now only, never kept: Phase 28), and closing it', async () => {
    await open(667, 331);
    act(() => q('piano-menu')!.click());
    expect(q('piano-menu-sound')!.textContent).toBe('静音');
    act(() => q('piano-menu-sound')!.click());
    expect(mockSound).toEqual({ setting: false, muted: true, kept: 0 });
    expect(q('piano-menu-sound')!.textContent).toBe('打开声音');
    act(() => q('piano-menu-sound')!.click());
    expect(mockSound).toEqual({ setting: false, muted: false, kept: 0 });
    act(() => q('piano-menu-close')!.click());
    expect(q('piano-menu-card')).toBeNull();
    act(() => q('piano-menu')!.click());
    act(() => q('piano-menu-backdrop')!.click());
    expect(q('piano-menu-card')).toBeNull();
  });

  // Phase 28 (review audio-5, D-145 revised): the child's switch is for this visit.
  const flip = (hidden: boolean) =>
    act(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
      document.dispatchEvent(new Event('visibilitychange'));
    });
  const soundButton = () => {
    if (q('piano-menu-card') === null) {
      act(() => q('piano-menu')!.click());
    }
    return q('piano-menu-sound')!;
  };

  test.each([
    { setting: false, first: '静音', then: '打开声音' },
    { setting: true, first: '打开声音', then: '静音' },
  ])('Phase 28: with the parents\' switch at muted = $setting the child\'s holds on this page only, and leaving gives theirs back', async ({ setting, first, then }) => {
    Object.assign(mockSound, { setting, muted: setting });
    try {
      await open(667, 331);
      const flipSound = () => {
        expect(soundButton().textContent).toBe(first);
        act(() => soundButton().click());
        expect(mockSound).toEqual({ setting, muted: !setting, kept: 0 });
        expect(soundButton().textContent).toBe(then);
      };
      // Another app, a locked phone, and back: theirs, and the menu says so.
      flipSound();
      flip(true);
      expect(mockSound.muted).toBe(setting);
      flip(false);
      expect(mockSound.muted).toBe(setting);
      // Turning the phone is not leaving.
      flipSound();
      await act(async () => setWindow(375, 812));
      await settle();
      await act(async () => setWindow(667, 331));
      await settle();
      expect(mockSound.muted).toBe(!setting);
      // Another page over this one, and back.
      mockFocus.focused = false;
      await open(667, 331);
      expect(mockSound.muted).toBe(setting);
      mockFocus.focused = true;
      await open(667, 331);
      // Gone for good (the map, the browser's back).
      flipSound();
      act(() => root.unmount());
      expect(mockSound).toEqual({ setting, muted: setting, kept: 0 });
      root = createRoot(container);
    } finally {
      Reflect.deleteProperty(document, 'visibilityState');
    }
  });

  test('Phase 25b: the keys say what the parents\' area chose (digits, digits and names, nothing)', async () => {
    await open(667, 331);
    expect(mockKeyboard.current!.label).toBe('jianpu');
    expect(mockKeyboard.current!.syllables).toBeUndefined();
    act(() => setKeyLabel('both'));
    expect(mockKeyboard.current!.label).toBe('both');
    expect(mockKeyboard.current!.syllables).toEqual(['哆', '来', '咪', '发', '唆', '拉', '西', '高音哆']);
    act(() => setKeyLabel('none'));
    expect(mockKeyboard.current!.label).toBe('none');
    localStorage.removeItem(KEY_LABEL_KEY);
    act(() => reloadMusicSettings());
  });
});
