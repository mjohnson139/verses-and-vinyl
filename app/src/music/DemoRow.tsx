import { demoSoundChanges, demoSoundParts } from '@verses-and-vinyl/domain';
import type { DemoSound } from '@verses-and-vinyl/domain';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PauseIcon, PlayIcon, ShareIcon, TrashIcon } from '../ui/icons';
import { color } from '../ui/theme';
import { isKept } from './demoStore';
import type { DemoInfo } from './demoStore';
import { SunoTakeActions } from './suno/SunoTakeActions';
import { lyriaModel } from './lyria';
import { clockText, progress, seekAt, stepSeek } from './playerMath';
import type { DemoPlayerControls } from './playerMath';

export const sizeText = (bytes: number) => (bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`);
export const whenText = (at: number) =>
  new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** The model and the size; for a Suno take, which take it is and how it is. */
export function metaText(d: DemoInfo): string {
  const name = lyriaModel(d.model).name;
  if (!d.suno) return `${name} · ${sizeText(d.bytes)}`;
  const parts = [name, `Take ${d.suno.take}`];
  if (isKept(d)) parts.push(sizeText(d.bytes));
  else if (d.suno.status === 'making') parts.push('Suno is making it');
  else if (d.suno.status === 'failed') parts.push(`Suno could not make it${d.suno.error ? `: ${d.suno.error}` : ''}`);
  else if (d.suno.status === 'playable') parts.push('Play it now, Suno is finishing it');
  else if (d.suno.duration) parts.push(clockText(d.suno.duration));
  return parts.join(' · ');
}

interface Props {
  demo: DemoInfo;
  /** The demo of the same song made just before this one, to mark what changed (#209). */
  before?: DemoInfo;
  /**
   * "Use these settings" (#210): only on the song's own Demo card, where the song can change. Null when the song
   * has these settings now; undefined where the button does not belong (the Demos library).
   */
  onUse?: (() => void) | null;
  player: DemoPlayerControls;
  onPlay: () => void;
  onShare: () => void;
  onDelete: () => void;
}

/** One demo: Play or Pause, when it was made, Share and Delete, and the seek bar while it is loaded (#176, #185). */
export function DemoRow({ demo: d, before, onUse, player, onPlay, onShare, onDelete }: Props) {
  const { playback } = player;
  // Delete asks first (owner, 2026-12-16): a demo costs money, and a deleted demo does not come back.
  const [asking, setAsking] = useState(false);
  const on = playback.current === d.id;
  const playing = on && playback.playing;
  const when = whenText(d.at);
  const parts = demoSoundParts(d.sound, before?.sound);
  const changed = demoSoundChanges(d.sound, before?.sound);
  const [open, setOpen] = useState(false);
  const kept = isKept(d);
  const playable = kept || d.suno?.status === 'playable' || d.suno?.status === 'ready';
  const meta = metaText(d);
  const spoken = parts.map((p) => (p.changed ? `${p.text}, changed` : p.text)).join(', ');
  return (
    <View style={styles.item} testID="demo-row">
      <View style={styles.row}>
        <Pressable
          testID="demo-play"
          style={({ pressed }) => [styles.play, pressed && styles.pressed, !playable && styles.off]}
          onPress={onPlay}
          disabled={!playable}
          accessibilityState={{ disabled: !playable }}
          accessibilityRole="button"
          accessibilityLabel={`${playing ? 'Pause' : 'Play'} the demo from ${when}`}
          hitSlop={2}
        >
          {playing ? <PauseIcon color="#FFFFFF" /> : <PlayIcon color="#FFFFFF" />}
        </Pressable>
        <Pressable
          testID="demo-info"
          style={({ pressed }) => [styles.rowText, pressed && d.sound && styles.pressed]}
          onPress={d.sound ? () => setOpen((o) => !o) : undefined}
          disabled={!d.sound}
          accessibilityRole={d.sound ? 'button' : undefined}
          accessibilityState={d.sound ? { expanded: open } : undefined}
          accessibilityLabel={d.sound ? `Demo from ${when}. ${spoken}. ${meta}. ${open ? 'Hide' : 'Show'} its sound settings` : undefined}
        >
          <Text style={styles.rowTitle} numberOfLines={2}>
            {when}
          </Text>
          {parts.length ? (
            <Text style={styles.rowSound} testID="demo-sound">
              {parts.map((p, i) => (
                <Text key={p.field}>
                  {i ? ' · ' : ''}
                  <Text style={p.changed ? styles.changed : undefined} testID={p.changed ? 'demo-changed' : undefined}>
                    {p.text.replace(/ /g, '\u00a0')}
                  </Text>
                </Text>
              ))}
            </Text>
          ) : null}
          <Text style={styles.rowMeta} numberOfLines={3}>{`${meta}${d.sound ? (open ? ' · Less' : ' · More') : ''}`}</Text>
        </Pressable>
        {kept ? (
          <Pressable testID="demo-open" style={({ pressed }) => [styles.bin, pressed && styles.pressed]} onPress={onShare} accessibilityRole="button" accessibilityLabel={`Share the demo from ${when}`}>
            <ShareIcon color={color.ink} />
          </Pressable>
        ) : null}
        <Pressable testID="demo-delete" style={({ pressed }) => [styles.bin, styles.binGap, pressed && styles.pressed]} onPress={() => setAsking(true)} accessibilityRole="button" accessibilityLabel={`Delete the demo from ${when}`} hitSlop={4}>
          <TrashIcon color={color.muted} size={18} />
        </Pressable>
      </View>
      {d.suno && !kept ? <SunoTakeActions demo={d} /> : null}
      {open && d.sound ? <SoundDetails sound={d.sound} changed={changed} onUse={onUse} /> : null}
      {asking ? (
        <View style={styles.ask} testID="demo-delete-ask" accessibilityLiveRegion="polite">
          <Text style={styles.askText}>{d.suno ? 'Delete this take from the app? The song stays in your Suno library.' : 'Delete this demo? You cannot get it back.'}</Text>
          <View style={styles.askButtons}>
            <Pressable
              testID="demo-delete-confirm"
              style={({ pressed }) => [styles.askBtn, styles.askDelete, pressed && styles.pressed]}
              onPress={() => {
                setAsking(false);
                onDelete();
              }}
              accessibilityRole="button"
            >
              <Text style={styles.askDeleteText}>Delete</Text>
            </Pressable>
            <Pressable testID="demo-delete-keep" style={({ pressed }) => [styles.askBtn, styles.askKeep, pressed && styles.pressed]} onPress={() => setAsking(false)} accessibilityRole="button">
              <Text style={styles.askKeepText}>Keep</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {on ? <SeekBar time={playback.time} duration={playback.duration} onSeek={player.seek} /> : null}
    </View>
  );
}

/** Every sound setting of one demo, with "changed" on each that differs from the demo before (#209). */
function SoundDetails({ sound: s, changed, onUse }: { sound: DemoSound; changed: readonly string[]; onUse?: (() => void) | null }) {
  const rows: [field: string, label: string, value: string][] = [
    ['sound', 'Sound', s.sound || 'None typed. The app made one from the song.'],
    ['instruments', 'Band', s.instruments.length ? s.instruments.join('; ') : 'None'],
    ['instrumental', 'Vocals', s.instrumental ? 'Instrumental, no vocals' : 'Sung lyrics'],
    ['key', 'Key', s.key || 'None'],
    ['bpm', 'Tempo', s.bpm ? `${s.bpm}\u00a0bpm` : 'None'],
  ];
  return (
    <View style={styles.details} testID="demo-details">
      {rows.map(([field, label, value]) => (
        <Text key={field} style={styles.detailText} testID={`demo-detail-${field}`}>
          <Text style={styles.detailLabel}>{`${label}: `}</Text>
          {value}
          {changed.includes(field) ? <Text style={styles.changedNote}>{' · changed'}</Text> : null}
        </Text>
      ))}
      {onUse ? (
        <Pressable testID="demo-use" style={({ pressed }) => [styles.useBtn, pressed && styles.pressed]} onPress={onUse} accessibilityRole="button" accessibilityHint="Puts this demo's key, tempo, sound, band and vocals into the song. Undo puts them back.">
          <Text style={styles.useBtnText}>Use these settings</Text>
        </Pressable>
      ) : onUse === null ? (
        <Text style={styles.detailText} testID="demo-use-same">
          The song has these settings now.
        </Text>
      ) : null}
    </View>
  );
}

/** The position bar and the time. Tap the bar to jump there; screen readers swipe up or down to step 10 seconds. */
function SeekBar({ time, duration, onSeek }: { time: number; duration: number; onSeek: (seconds: number) => void }) {
  const [width, setWidth] = useState(0);
  const pct = `${Math.round(progress(time, duration) * 1000) / 10}%` as const;
  const total = duration > 0 ? clockText(duration) : '–:––';
  const label = `${clockText(time)} / ${total}`;
  const knobLeft = progress(time, duration) * Math.max(0, width - 16);
  return (
    <View style={styles.seek}>
      <Pressable
        testID="demo-bar"
        style={styles.track}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onPress={(e) => onSeek(seekAt(tapX(e.nativeEvent), width, duration))}
        accessibilityRole="adjustable"
        accessibilityLabel="Position"
        accessibilityValue={{ text: duration > 0 ? `${clockText(time)} of ${total}` : 'Loading' }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => onSeek(stepSeek(time, e.nativeEvent.actionName === 'increment' ? 10 : -10, duration))}
      >
        <View style={styles.rail} pointerEvents="none">
          <View style={[styles.fill, { width: pct }]} />
        </View>
        <View style={[styles.knob, { left: knobLeft }]} pointerEvents="none" />
      </Pressable>
      <Text style={styles.time} testID="demo-time">
        {label}
      </Text>
    </View>
  );
}

/** Where on the bar the tap was. React Native gives `locationX`; the web test build gives `offsetX` on a click. */
function tapX(ev: { locationX?: number; offsetX?: number }): number {
  return Number.isFinite(ev.locationX) ? ev.locationX! : (ev.offsetX ?? 0);
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.7 },
  off: { opacity: 0.35 },
  item: { borderTopWidth: 1, borderTopColor: color.border, paddingTop: 8, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 52 },
  play: { width: 44, height: 44, borderRadius: 22, backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center' },
  seek: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  track: { flex: 1, height: 44, justifyContent: 'center' },
  rail: { height: 6, borderRadius: 3, backgroundColor: color.border, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: color.pink },
  knob: { position: 'absolute', top: 14, width: 16, height: 16, borderRadius: 8, backgroundColor: color.ink },
  time: { fontSize: 13, fontWeight: '700', color: color.muted, fontVariant: ['tabular-nums'], minWidth: 78, textAlign: 'right' },
  rowText: { flex: 1, marginLeft: 6 },
  rowTitle: { fontSize: 14, fontWeight: '800', color: color.ink },
  rowMeta: { fontSize: 13, color: color.muted },
  rowSound: { fontSize: 13, fontWeight: '700', color: color.ink },
  // A soft pink mark behind the text, not an underline: iOS breaks an underline around descenders ("g", "p"),
  // so it looked broken and touched the letters (owner's iPhone, 2026-12-24). Deep pink and bold too, so the mark
  // is never only a color.
  changed: { color: color.pinkDeep, fontWeight: '800', backgroundColor: color.pinkSoft },
  changedNote: { color: color.pinkDeep, fontWeight: '800' },
  useBtn: { minHeight: 44, paddingHorizontal: 14, borderRadius: 12, backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start', marginTop: 4 },
  useBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  details: { backgroundColor: color.pinkSoft, borderRadius: 12, padding: 12, gap: 6, marginBottom: 4 },
  detailText: { fontSize: 14, lineHeight: 20, color: color.ink },
  detailLabel: { fontWeight: '800' },
  binGap: { marginLeft: 8 },
  ask: { gap: 8, paddingBottom: 4 },
  askText: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: color.ink },
  askButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  askBtn: { minHeight: 44, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  askDelete: { backgroundColor: color.danger },
  askDeleteText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  askKeep: { backgroundColor: color.verseBg },
  askKeepText: { fontSize: 14, fontWeight: '800', color: color.verseInk },
  bin: { width: 40, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
