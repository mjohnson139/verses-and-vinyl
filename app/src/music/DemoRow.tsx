import { demoSoundLine } from '@verses-and-vinyl/domain';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PauseIcon, PlayIcon, ShareIcon, TrashIcon } from '../ui/icons';
import { color } from '../ui/theme';
import type { DemoInfo } from './demoStore';
import { lyriaModel } from './lyria';
import { clockText, progress, seekAt, stepSeek } from './playerMath';
import type { DemoPlayerControls } from './playerMath';

export const sizeText = (bytes: number) => (bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`);
export const whenText = (at: number) =>
  new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

interface Props {
  demo: DemoInfo;
  player: DemoPlayerControls;
  uri: string;
  onShare: () => void;
  onDelete: () => void;
}

/** One demo: Play or Pause, when it was made, Share and Delete, and the seek bar while it is loaded (#176, #185). */
export function DemoRow({ demo: d, player, uri, onShare, onDelete }: Props) {
  const { playback } = player;
  // Delete asks first (owner, 2026-12-16): a demo costs money, and a deleted demo does not come back.
  const [asking, setAsking] = useState(false);
  const on = playback.current === d.id;
  const playing = on && playback.playing;
  const when = whenText(d.at);
  const sound = demoSoundLine(d.sound);
  return (
    <View style={styles.item} testID="demo-row">
      <View style={styles.row}>
        <Pressable
          testID="demo-play"
          style={({ pressed }) => [styles.play, pressed && styles.pressed]}
          onPress={() => player.toggle(d.id, uri)}
          accessibilityRole="button"
          accessibilityLabel={`${playing ? 'Pause' : 'Play'} the demo from ${when}`}
          hitSlop={2}
        >
          {playing ? <PauseIcon color="#FFFFFF" /> : <PlayIcon color="#FFFFFF" />}
        </Pressable>
        <View style={styles.rowText}>
          <Text style={styles.rowTitle} numberOfLines={2}>
            {when}
          </Text>
          {sound ? (
            <Text style={styles.rowSound} numberOfLines={2} testID="demo-sound">
              {sound}
            </Text>
          ) : null}
          <Text style={styles.rowMeta} numberOfLines={2}>{`${lyriaModel(d.model).name} · ${sizeText(d.bytes)}`}</Text>
        </View>
        <Pressable testID="demo-open" style={({ pressed }) => [styles.bin, pressed && styles.pressed]} onPress={onShare} accessibilityRole="button" accessibilityLabel={`Share the demo from ${when}`}>
          <ShareIcon color={color.ink} />
        </Pressable>
        <Pressable testID="demo-delete" style={({ pressed }) => [styles.bin, styles.binGap, pressed && styles.pressed]} onPress={() => setAsking(true)} accessibilityRole="button" accessibilityLabel={`Delete the demo from ${when}`} hitSlop={4}>
          <TrashIcon color={color.muted} size={18} />
        </Pressable>
      </View>
      {asking ? (
        <View style={styles.ask} testID="demo-delete-ask" accessibilityLiveRegion="polite">
          <Text style={styles.askText}>Delete this demo? You cannot get it back.</Text>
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
