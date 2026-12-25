import { useRouter } from 'expo-router';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FONT, THEME } from '../blocks-ui';
import { CHAPTERS, copyKey, format } from '../content';
import type { Lang, NodeId } from '../content';
import { chapterOf, defaultCurrent, mapOrder, readBackup, serialize } from '../progress';
import type { Loaded, ProgressState } from '../progress';
import { backupName, handOver, pickFile } from '../web-shell/backup-file';
import type { PickedFile } from '../web-shell/backup-file';
import { isFullscreen, isFullscreenSupported, isIOS, isStandalone, onFullscreenChange, toggleFullscreen } from '../web-shell/fullscreen';
import { swallowStrayClick } from '../web-shell/stray-click';
import { labelOf } from './MapScreen';
import { KEY_LABELS, SYLLABLE_CHOICES, setKeyLabel, setSaySyllable, syllableChoiceOf, useMusicSettings } from './music-settings';
import { useProgress } from './progress-store';
import { PIANO_GAINS, pianoGain, setPianoGain, setSoundMuted, sfx } from './sound';
import { COLORS, PillButton } from './ui';
import { voice } from './voice';

const TEXT = {
  zh: {
    title: '家长区',
    language: '语言',
    zh: '中文',
    en: 'English',
    fullscreen: '全屏',
    exitFullscreen: '退出全屏',
    homeTip: 'iPhone 上：点 Safari 的分享按钮，选"添加到主屏幕"，就能像 App 一样全屏打开。最好一开始就加：主屏幕上的游戏有自己的一份进度，和 Safari 里的是分开的。已经玩了一阵的，先在下面"存档"里存一份备份，再到主屏幕上的游戏里恢复。',
    reset: '重置进度',
    confirm: '确定要清空所有进度？作品册也会一起清空。',
    yes: '清空',
    no: '取消',
    undoReset: '撤销清空',
    cleared: '进度已清空。离开家长区之前，还可以撤销。',
    back: '返回',
    startAt: '从哪里开始',
    startAtTip: '只改变"开始"按钮和地图标记的位置，不会把前面的站算作完成；地图上的其他站照常一站一站打开。',
    island: '从{chapter}开始',
    chosen: '现在从 {stop} 开始',
    sounds: '音效',
    soundOn: '音效：开',
    soundOff: '音效：关',
    map: '回地图',
    about: '每一站只做一件事：拼出数量、拼出造型，或把两个伙伴合起来。没有倒计时、没有扣分。',
    storage: '存档',
    saving: '进度会自动保存在这台设备的这个浏览器里，只有这一份。',
    savingHome: '进度会自动保存在主屏幕上的这个游戏里，只有这一份，和 Safari 里的是分开的。之前在 Safari 里玩过的，先在那边存一份备份，再在这里恢复。',
    safariTip: '如果用了七天 Safari，一次都没打开这个游戏，Safari 可能会把进度清掉。加到主屏幕就不会这样。',
    'read-failed': '读取存档失败（可能是隐私模式或浏览器限制）。本次进度只在这次打开期间有效，不会写入存档。',
    'read-timeout': '读取存档超时。本次进度只在这次打开期间有效，不会写入存档。',
    corrupt: '原来的存档读不出来，已经重新开始（原内容另留了一份）。如果存过备份，可以在下面恢复。',
    repaired: '有几站的存档和当前题库对不上，已重置这些站；其他进度和语言保留。',
    upgraded: '题库更新过，存档已自动升级，完成记录和语言都保留。',
    upgradedStops: '这些站更新过，之前摆的作品放不下了，已收起（完成记录还在），下次进去从头摆：',
    stop: '{chapter} 第 {n} 站',
    'write-failed': '最近一次保存没有成功（可能是隐私模式或存储已满）。游戏可以继续，下一步会再试。',
    'reset-failed': '清空存档时写入失败，请稍后再试。',
    retry: '重新读取存档（会替换本次未保存的进度）',
    backupTip: '备份是一个文件，里面有做完的站、作品册和自由玩的积木。换手机，或者进度没了，都用它恢复。隔一阵存一份新的。',
    backupTipIOS: 'iPhone 上：存的时候选"存储到\'文件\'"，恢复的时候选"选取文件"。',
    backup: '存一份备份',
    restore: '从备份恢复',
    backupSaved: '已存成文件：{file}（做完 {stops} 站，作品册 {pictures} 张）。请去看一眼，确认它在。',
    backupFailed: '备份没有存成，请再试一次。',
    previewBackup: '备份里：做完 {stops} 站，作品册 {pictures} 张。',
    previewNow: '现在：做完 {stops} 站，作品册 {pictures} 张。',
    previewAsk: '恢复后，现在的进度会整个换成备份里的。',
    restoreYes: '恢复',
    restored: '已经恢复。离开家长区之前，还可以撤销。',
    undoRestore: '撤销恢复',
    unreadable: '这个文件读不了。它可能不是这个游戏的备份，或者已经损坏。现在的进度没有变。',
    newer: '这份备份是更新的版本存的，这里打不开。请把游戏页面关掉，重新打开，再试一次。现在的进度没有变。',
    restoreFailed: '没有恢复成，可能是存储已满。现在的进度没有变。',
    music: '音乐岛',
    musicGuide: [
      '怎么坐：手机横放在桌上或拿在您手里，孩子用一根食指按。不教指法，也不纠正用哪根手指。',
      '怎么说：念唱名（哆、来、咪），不念"一二三"。按对了可以说"对，这是咪"；按错了什么都不用说，琴会把要按的键亮给她看。夸过程（"你自己找到了"），不夸聪明。',
      '多久：一站 2–3 分钟，一次 10–15 分钟。过关卡出现就是自然的停点，不用催"再来一站"。',
      '回放时跟着唱歌词（面包歌、玛丽的小羊、一闪一闪亮晶晶、哆来咪），孩子靠歌词认歌。',
      '乱按、滑着弹、按黑键都没关系，琴照样响；歌弹到一半按了别的键，只是不往前走。',
      '第一次玩先确认声音：手机的静音键和音量。出现"把手机横过来"时，把手机横过来就行。',
    ],
    keyLabel: '琴键上写什么',
    'label-jianpu': '小数字',
    'label-both': '数字和唱名',
    'label-none': '不写',
    pianoGain: '琴的音量',
    'gain-0.5': '小',
    'gain-0.75': '中',
    'gain-1': '大',
    syllables: '唱名（哆来咪）什么时候说',
    'say-listen': 'Amber 先弹时就说',
    'say-help': '只在求助时说',
  },
  en: {
    title: 'Parents',
    language: 'Language',
    zh: '中文',
    en: 'English',
    fullscreen: 'Full screen',
    exitFullscreen: 'Exit full screen',
    homeTip: 'On iPhone: tap the Safari share button and choose "Add to Home Screen" to open it full screen like an app. Best done at the start: the game on the home screen keeps its own progress, separate from Safari. If your child has already played for a while, save a backup under "Saved progress" below, then restore it in the game on the home screen.',
    reset: 'Reset progress',
    confirm: 'Clear all progress? The album is cleared too.',
    yes: 'Clear',
    no: 'Cancel',
    undoReset: 'Undo clear',
    cleared: 'Progress was cleared. You can still undo it until you leave the parents\' area.',
    back: 'Back',
    startAt: 'Where to start',
    startAtTip: 'Moves only the Play button and the map marker. No stop counts as finished, and the other stops still open one after another.',
    island: 'Start at {chapter}',
    chosen: 'Play now starts at {stop}',
    sounds: 'Sounds',
    soundOn: 'Sounds: on',
    soundOff: 'Sounds: off',
    map: 'Back to map',
    about: 'Each stop does one thing: make a number, build a shape, or join two partners. No timers, no penalties.',
    storage: 'Saved progress',
    saving: 'Progress is saved automatically in this browser on this device. It is the only copy.',
    savingHome: 'Progress is saved automatically in this game on the home screen. It is the only copy, separate from Safari. If your child has played in Safari before, save a backup there first, then restore it here.',
    safariTip: 'If you use Safari for seven days without opening this game once, Safari may clear the progress. The game on the home screen is not cleared this way.',
    'read-failed': 'Saved progress could not be read (private mode or a browser limit). This session plays in memory and will not be saved.',
    'read-timeout': 'Reading saved progress took too long. This session plays in memory and will not be saved.',
    corrupt: 'The old save could not be read, so play starts fresh (its contents were set aside). If you have a backup, you can restore it below.',
    repaired: 'A few stops did not match the current puzzles and were reset. Other progress and the language are kept.',
    upgraded: 'The puzzles were updated and saved progress was upgraded. Finished stops and the language are kept.',
    upgradedStops: 'These stops were updated and the blocks left there no longer fit, so they were put away (finished stops stay finished); they start fresh: ',
    stop: '{chapter} stop {n}',
    'write-failed': 'The last save did not go through (private mode or full storage). Play continues; the next move tries again.',
    'reset-failed': 'Clearing saved progress failed. Please try again later.',
    retry: 'Read saved progress again (replaces unsaved progress from this session)',
    backupTip: 'A backup is a file with the finished stops, the album and the free-play blocks. Use it on a new phone, or if progress is ever lost. Save a new one now and then.',
    backupTipIOS: 'On iPhone: choose "Save to Files" when saving, and "Choose File" when restoring.',
    backup: 'Save a backup',
    restore: 'Restore from a backup',
    backupSaved: 'Saved as a file: {file} (finished stops {stops}, album pictures {pictures}). Please check that it is there.',
    backupFailed: 'The backup was not saved. Please try again.',
    previewBackup: 'In the backup: finished stops {stops}, album pictures {pictures}.',
    previewNow: 'Now: finished stops {stops}, album pictures {pictures}.',
    previewAsk: 'Restoring replaces all progress here with the backup.',
    restoreYes: 'Restore',
    restored: 'Restored. You can still undo it until you leave the parents\' area.',
    undoRestore: 'Undo restore',
    unreadable: 'This file could not be read. It may not be a backup of this game, or it may be damaged. Progress here has not changed.',
    newer: 'This backup was saved by a newer version of the game and cannot be opened here. Close the game\'s page, open it again and try once more. Progress here has not changed.',
    restoreFailed: 'Restoring did not work; storage may be full. Progress here has not changed.',
    music: 'Music Island',
    musicGuide: [
      'How to sit: the phone flat on a table or in your hands; your child presses with one finger. No fingering to teach, no correcting which finger.',
      'What to say: the sung names (do, re, mi), never "one, two, three". A right key: "Yes, that\'s mi". A wrong one: nothing at all, the piano lights the key to press. Praise the doing ("you found it yourself"), not being clever.',
      'How long: 2–3 minutes a stop, 10–15 minutes a sitting. The well-done card is a natural place to stop; no need for "one more".',
      'Sing the words along with the playback (Hot Cross Buns, Mary Had a Little Lamb, Twinkle Twinkle, Doe a Deer): young children know a song by its words.',
      'Pressing anything, sliding along the keys, black keys: all fine, the piano always plays. In the middle of a song another key just does not move it on.',
      'The first time, check the sound: the phone\'s silent switch and volume. When "Turn your phone" shows, turn it on its side.',
    ],
    keyLabel: 'On the keys',
    'label-jianpu': 'Small numbers',
    'label-both': 'Numbers and names',
    'label-none': 'Nothing',
    pianoGain: 'Piano volume',
    'gain-0.5': 'Soft',
    'gain-0.75': 'Medium',
    'gain-1': 'Loud',
    syllables: 'When the sung names (do re mi) are said',
    'say-listen': 'As Amber plays first',
    'say-help': 'Only when help is asked for',
  },
} as const;

// "Number Island stop 10": how a parent finds a stop on the map.
function stopNames(ids: ReadonlyArray<NodeId>, lang: Lang): string {
  const order = mapOrder().map((e) => e.nodeId);
  return [...ids]
    .sort((a, b) => order.indexOf(a) - order.indexOf(b))
    .map((id) => {
      const chapter = chapterOf(id);
      const n = chapter.nodes.findIndex((node) => node.id === id) + 1;
      return TEXT[lang].stop.replace('{chapter}', format(chapter.title, lang)).replace('{n}', String(n));
    })
    .join(lang === 'zh' ? '、' : ', ');
}

// The credit line for a sampled piano (PRD §8, §11 #1): 'salamander' once
// PIANO_VOICE plays the Salamander Grand samples (CC-BY 3.0 asks for it);
// 'none' while the piano is synthesized (Phase 25b: only the copy key is kept).
export const PIANO_CREDIT: 'none' | 'salamander' = 'none';

// Between the "reset" button and the "clear" button that takes its place, at least this many px.
const CONFIRM_GAP = 60;
// The "reset" pill's height as drawn (13px padding twice, a 26px line, a 2px border twice).
const RESET_HEIGHT = 56;

// "Undo restore" comes up near where "restore" was: a second tap within this
// long is still the same press and takes nothing back.
export const UNDO_AFTER_MS = 600;

// How saving or restoring a backup went. The kind, not the words: a restore can
// change the language.
type Note = { readonly kind: 'backupSaved'; readonly file: string; readonly of: ProgressState } | { readonly kind: 'backupFailed' | 'unreadable' | 'newer' | 'restoreFailed' };
const NOTE_ID = { backupSaved: 'backup-saved', backupFailed: 'backup-problem', unreadable: 'restore-problem', newer: 'restore-problem', restoreFailed: 'restore-problem' } as const;

export function ParentScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { state, dispatch, reset, undoReset, restore, undoRestore, health, retryLoad } = useProgress();
  const [confirming, setConfirming] = useState(false);
  // Cleared or restored during this visit: the way back from the last of the
  // two stays here until the parent leaves.
  const [undoable, setUndoable] = useState<'reset' | 'restore' | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  // The backup chosen, shown before it is asked for.
  const [picked, setPicked] = useState<{ readonly file: string; readonly loaded: Loaded } | null>(null);
  const restoring = useRef(false);
  const restoredAt = useRef(Number.NEGATIVE_INFINITY);
  const [full, setFull] = useState(isFullscreen);
  const [muted, setMuted] = useState(() => sfx.isMuted());
  const [gain, setGain] = useState(pianoGain);
  const music = useMusicSettings();
  useEffect(() => onFullscreenChange(() => setFull(isFullscreen())), []);
  // Before the first paint: the finger on the gear may lift at any moment.
  useLayoutEffect(() => swallowStrayClick(), []);
  if (state === null) {
    return <View style={[styles.root, { paddingTop: insets.top }]} />;
  }
  const text = TEXT[state.language];
  const web = Platform.OS === 'web';
  // Only there is it a copy of its own: on Android the game on the home screen shares Chrome's.
  const iPhoneHome = web && isIOS() && isStandalone();
  const start = defaultCurrent(state);
  const onBackup = () => {
    const file = backupName();
    // The first thing in the tap: the share sheet opens only there.
    void handOver(file, serialize(state)).then((how) => {
      if (how !== 'left') {
        // `of`, what went into the file: a parent may have saved an empty one.
        setNote(how === 'saved' ? { kind: 'backupSaved', file, of: state } : { kind: 'backupFailed' });
      }
    });
  };
  const onPicked = ({ name, text: content }: PickedFile) => {
    const read = content === null ? ({ ok: false, reason: 'unreadable' } as const) : readBackup(content);
    setPicked(read.ok ? { file: name, loaded: read.loaded } : null);
    setNote(read.ok ? null : { kind: read.reason });
  };
  const onRestore = (backup: Loaded) => {
    if (restoring.current) {
      return;
    }
    restoring.current = true;
    void restore(backup).then((ok) => {
      restoring.current = false;
      setPicked(null);
      if (ok) {
        restoredAt.current = Date.now();
        setUndoable('restore');
      } else {
        setNote({ kind: 'restoreFailed' });
      }
    });
  };
  const counts = (line: string, of: ProgressState) => line.replace('{stops}', String(of.completedNodeIds.size)).replace('{pictures}', String(of.album.size));
  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 }]}>
        <Text style={styles.title}>{text.title}</Text>
        <Text style={styles.about}>{text.about}</Text>

        <Text style={styles.section}>{text.language}</Text>
        <View style={styles.row}>
          <PillButton title={text.zh} tone={state.language === 'zh' ? 'accent' : 'plain'} testID="lang-zh" onPress={() => { voice.stop(); dispatch({ type: 'setLanguage', language: 'zh' }); }} />
          <PillButton title={text.en} tone={state.language === 'en' ? 'accent' : 'plain'} testID="lang-en" onPress={() => { voice.stop(); dispatch({ type: 'setLanguage', language: 'en' }); }} />
        </View>

        {web && isFullscreenSupported() ? (
          <>
            <Text style={styles.section}>{text.fullscreen}</Text>
            <View style={styles.row}>
              <PillButton title={full ? text.exitFullscreen : text.fullscreen} testID="fullscreen" onPress={() => { void toggleFullscreen(); }} />
            </View>
          </>
        ) : null}
        {web && isIOS() && !isStandalone() ? <Text style={styles.tip} testID="home-tip">{text.homeTip}</Text> : null}

        {/* Before the 94 stops (D-211): it is the one copy of all she has done. */}
        <Text style={styles.section}>{text.storage}</Text>
        <Text style={styles.tip} testID="storage-status">
          {health.issue === null ? (health.mode === 'memory' ? text['read-failed'] : iPhoneHome ? text.savingHome : text.saving) : text[health.issue]}
        </Text>
        {web && isIOS() && !isStandalone() ? <Text style={styles.tip} testID="safari-tip">{text.safariTip}</Text> : null}
        {health.upgraded !== undefined && health.upgraded.length > 0 ? (
          <Text style={styles.tip} testID="storage-upgraded">
            {text.upgradedStops}
            {stopNames(health.upgraded, state.language)}
          </Text>
        ) : null}
        {health.mode === 'memory' ? (
          <View style={[styles.row, { marginTop: 10 }]}>
            <PillButton title={text.retry} testID="storage-retry" onPress={() => { void retryLoad().then((ok) => { if (ok) { setUndoable(null); } }); }} />
          </View>
        ) : null}
        {/* A backup file (Phase 29, D-209): web only, a page's own way out and in. */}
        {web ? (
          <>
            <Text style={styles.tip} testID="backup-tip">
              {isIOS() ? `${text.backupTip}${state.language === 'zh' ? '' : ' '}${text.backupTipIOS}` : text.backupTip}
            </Text>
            {picked === null ? (
              <View style={[styles.row, styles.backupRow]}>
                <PillButton title={text.backup} testID="backup-save" onPress={onBackup} />
                {/* In memory there is no saved progress to put it in place of; "read again" is above. */}
                {health.mode === 'memory' ? null : <PillButton title={text.restore} testID="backup-restore" onPress={() => pickFile(onPicked)} />}
              </View>
            ) : (
              <View style={styles.restoreConfirm} testID="restore-confirm">
                <View testID="restore-preview">
                  <Text style={[styles.confirm, styles.fileName]}>{picked.file}</Text>
                  <Text style={styles.confirm}>{counts(text.previewBackup, picked.loaded.state)}</Text>
                  <Text style={styles.confirm}>{counts(text.previewNow, state)}</Text>
                </View>
                <Text style={[styles.confirm, styles.restoreAsk]}>{text.previewAsk}</Text>
                <View style={[styles.row, styles.backupRow]}>
                  <PillButton title={text.no} tone="accent" testID="restore-no" onPress={() => { if (!restoring.current) { setPicked(null); } }} />
                  <PillButton title={text.restoreYes} testID="restore-yes" onPress={() => onRestore(picked.loaded)} />
                </View>
              </View>
            )}
            {note === null ? null : (
              <Text style={styles.tip} testID={NOTE_ID[note.kind]}>
                {note.kind === 'backupSaved' ? counts(text.backupSaved, note.of).replace('{file}', () => note.file) : text[note.kind]}
              </Text>
            )}
            {undoable === 'restore' && picked === null ? (
              <>
                <Text style={styles.tip} testID="restore-done">{text.restored}</Text>
                <View style={[styles.row, styles.backupRow]}>
                  <PillButton title={text.undoRestore} testID="restore-undo" onPress={() => { if (Date.now() - restoredAt.current >= UNDO_AFTER_MS && undoRestore()) { setUndoable(null); } }} />
                </View>
              </>
            ) : null}
          </>
        ) : null}

        {/* Where play starts (2026-10-15 review M): a whole island or one stop. Only
            the current stop moves; nothing is marked finished. */}
        <Text style={styles.section}>{text.startAt}</Text>
        <Text style={styles.tip}>{text.startAtTip}</Text>
        {CHAPTERS.map((chapter) => (
          <View key={chapter.id} style={styles.chapterBlock}>
            <View style={styles.row}>
              <PillButton title={text.island.replace('{chapter}', format(chapter.title, state.language))} testID={`start-${chapter.id}`} onPress={() => dispatch({ type: 'startAt', nodeId: chapter.nodes[0]!.id })} />
            </View>
            <View style={styles.chips}>
              {chapter.nodes.map((node) => {
                const on = node.id === start;
                return (
                  <Pressable
                    key={node.id}
                    accessibilityRole="button"
                    aria-selected={on}
                    accessibilityLabel={stopNames([node.id], state.language)}
                    testID={`start-${node.id}`}
                    onPress={() => dispatch({ type: 'startAt', nodeId: node.id })}
                    style={[styles.chip, on ? styles.chipOn : null]}>
                    <Text style={[styles.chipText, on ? styles.chipTextOn : null]}>{labelOf(node).label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
        <Text style={styles.tip} testID="start-chosen">
          {text.chosen.replace('{stop}', stopNames([start], state.language))}
        </Text>

        {/* Moved here from the child's menu (2026-10-15 review K). */}
        <Text style={styles.section}>{text.sounds}</Text>
        <View style={styles.row}>
          <PillButton title={muted ? text.soundOff : text.soundOn} testID="sound" onPress={() => { setSoundMuted(!muted); setMuted(!muted); }} />
        </View>

        {/* Music Island (Phase 25b, PRD §7.1, §10.3): the play guide, and its
            switches, kept on this device (not in the saved progress). */}
        <Text style={styles.section} testID="music-guide">{text.music}</Text>
        {text.musicGuide.map((line, i) => (
          <Text key={i} style={styles.guide}>{`• ${line}`}</Text>
        ))}
        <Text style={styles.subsection}>{text.keyLabel}</Text>
        <View style={styles.row}>
          {KEY_LABELS.map((l) => (
            <PillButton key={l} title={text[`label-${l}`]} tone={music.label === l ? 'accent' : 'plain'} compact testID={`music-label-${l}`} onPress={() => setKeyLabel(l)} />
          ))}
        </View>
        <Text style={styles.subsection}>{text.pianoGain}</Text>
        <View style={styles.row}>
          {PIANO_GAINS.map((g) => (
            <PillButton key={g} title={text[`gain-${g}`]} tone={gain === g ? 'accent' : 'plain'} compact testID={`piano-gain-${g}`} onPress={() => { setPianoGain(g); setGain(g); }} />
          ))}
        </View>
        <Text style={styles.subsection}>{text.syllables}</Text>
        <View style={styles.row}>
          {SYLLABLE_CHOICES.map((c) => (
            <PillButton key={c} title={text[`say-${c}`]} tone={syllableChoiceOf(music.syllables) === c ? 'accent' : 'plain'} compact testID={`music-say-${c}`} onPress={() => setSaySyllable(c)} />
          ))}
        </View>
        {PIANO_CREDIT === 'salamander' ? (
          <Text style={styles.tip} testID="piano-credit">
            {format(copyKey('credit.salamander'), state.language)}
          </Text>
        ) : null}

        <Text style={styles.section}>{text.reset}</Text>
        {/* Phase 20 Q10: clearing is the plain button and "cancel" the bright one,
            and both sit under the question, CONFIRM_GAP below where "reset" was,
            so a second tap on "reset" lands on the words, not on "clear". */}
        {confirming ? (
          <View testID="reset-confirm">
            <Text style={styles.confirm}>{text.confirm}</Text>
            <View style={[styles.row, styles.confirmRow]}>
              <PillButton title={text.no} tone="accent" testID="reset-no" onPress={() => setConfirming(false)} />
              <PillButton title={text.yes} testID="reset-yes" onPress={() => { setConfirming(false); setUndoable('reset'); void reset(); }} />
            </View>
          </View>
        ) : (
          <View style={styles.row}>
            <PillButton title={text.reset} testID="reset" onPress={() => setConfirming(true)} />
            {undoable === 'reset' ? <PillButton title={text.undoReset} testID="reset-undo" onPress={() => { if (undoReset()) { setUndoable(null); } }} /> : null}
          </View>
        )}
        {undoable === 'reset' && !confirming ? <Text style={styles.tip} testID="reset-cleared">{text.cleared}</Text> : null}

        <View style={[styles.row, { marginTop: 32 }]}>
          <PillButton title={text.back} tone="accent" testID="back" onPress={() => router.back()} />
          <PillButton title={text.map} testID="to-map" onPress={() => { voice.stop(); router.dismissTo('/'); }} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.sky },
  scroll: { paddingHorizontal: 20, paddingTop: 12 },
  title: { fontSize: 30, fontFamily: FONT.display, fontWeight: '800', color: COLORS.ink },
  about: { fontSize: 16, fontFamily: FONT.body, color: COLORS.inkSoft, marginTop: 8, lineHeight: 22 },
  section: { fontSize: 18, fontFamily: FONT.display, fontWeight: '800', color: COLORS.ink, marginTop: 24, marginBottom: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center' },
  tip: { fontSize: 15, fontFamily: FONT.body, color: COLORS.inkSoft, marginTop: 12, lineHeight: 21 },
  guide: { fontSize: 15, fontFamily: FONT.body, color: COLORS.inkSoft, marginTop: 6, lineHeight: 21 },
  subsection: { fontSize: 16, fontFamily: FONT.display, fontWeight: '700', color: COLORS.ink, marginTop: 16, marginBottom: 8 },
  // One line of words (22px) where the "reset" button was, then the buttons
  // CONFIRM_GAP below that button's bottom edge.
  confirm: { fontSize: 16, lineHeight: 22, fontFamily: FONT.body, color: COLORS.ink, width: '100%' },
  confirmRow: { marginTop: RESET_HEIGHT - 22 + CONFIRM_GAP },
  backupRow: { marginTop: 14 },
  restoreConfirm: { marginTop: 14 },
  fileName: { fontWeight: '700' },
  restoreAsk: { marginTop: 8 },
  chapterBlock: { marginTop: 12, gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minWidth: 48, height: 40, paddingHorizontal: 10, borderRadius: 12, borderWidth: 2, borderColor: THEME.sandDeep, backgroundColor: THEME.white, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: THEME.amber, borderColor: THEME.amberDeep },
  chipText: { fontSize: 16, fontFamily: FONT.display, color: THEME.ink },
  chipTextOn: { color: THEME.ink },
});
