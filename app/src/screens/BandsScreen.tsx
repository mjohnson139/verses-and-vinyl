import { sortBands, songsUsingBand } from '@verses-and-vinyl/domain';
import type { Band, ID } from '@verses-and-vinyl/domain';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { playersLine, usedLabel } from '../library/bandList';
import type { SongEntry } from '../store';
import type { OnBandAction } from '../store/actions';
import { DotGrid } from '../ui/DotGrid';
import { BackIcon } from '../ui/icons';
import { cardShadow, color, line, radius } from '../ui/theme';
import { BandScreen } from './BandScreen';

interface Props {
  bands: Band[];
  entries: SongEntry[];
  /** The band that is open, or null for the list. */
  bandId: ID | null;
  /** The song open in the other pane (tablet), or null. */
  openId?: ID | null;
  /** Where Back goes from the list: "My Songs" or "Song". */
  backLabel: string;
  /** From a band to the list, or out of the view. */
  onBack: () => void;
  onOpenBand: (id: ID) => void;
  onOpenSong: (id: ID) => void;
  onBandAction: OnBandAction;
  /** Deletes the band and gives its songs its players. False when it could not. */
  onDeleteBand: (id: ID) => Promise<boolean>;
  /** "Ask for players" for a band: set only while the helper is on. */
  onAskPlayers?: (id: ID) => void;
}

const SIDE = 18;

/** Every saved band (#215): the list, or one band. The same view on a phone and in the tablet's list pane. */
export function BandsScreen({ bands, entries, bandId, openId, backLabel, onBack, onOpenBand, onOpenSong, onBandAction, onDeleteBand, onAskPlayers }: Props) {
  const insets = useSafeAreaInsets();
  // The pane's own width: a tablet's list pane is narrow in a wide window.
  const [width, setWidth] = useState(0);
  // A band that is gone (deleted, or replaced by a restore) shows the list.
  const band = bands.find((b) => b.id === bandId);
  const crumb = band ? 'Bands' : backLabel;
  return (
    <View style={styles.page} testID="bands-screen" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <DotGrid />
      <View style={styles.head}>
        <View style={styles.column}>
          <Pressable style={({ pressed }) => [styles.backRow, pressed && styles.pressedBack]} onPress={onBack} testID="back" accessibilityRole="button" accessibilityLabel={`Back to ${crumb}`}>
            <View style={styles.back}>
              <BackIcon color={color.ink} size={22} />
            </View>
            <Text style={styles.crumb}>{crumb}</Text>
          </Pressable>
        </View>
      </View>
      {band ? (
        width ? <BandScreen key={band.id} band={band} entries={entries} openId={openId} width={width} onOpenSong={onOpenSong} onBandAction={onBandAction} onAsk={onAskPlayers && (() => onAskPlayers(band.id))} onDelete={async () => {
          const done = await onDeleteBand(band.id);
          if (done) onBack();
          return done;
        }} /> : null
      ) : (
        <ScrollView testID="bands-list" style={styles.list} contentContainerStyle={[styles.column, styles.listInner, { paddingBottom: 28 + insets.bottom }]}>
          <Text style={styles.title} accessibilityRole="header">
            Bands
          </Text>
          {bands.length === 0 ? (
            <View style={styles.empty} testID="bands-empty">
              <Text style={styles.emptyText}>{"No bands yet. Open a song's Sound tab and tap Save as a band."}</Text>
            </View>
          ) : null}
          {sortBands(bands).map((b) => (
            <Pressable key={b.id} testID="band-row" style={({ pressed }) => [styles.card, pressed && styles.pressed]} onPress={() => onOpenBand(b.id)} accessibilityRole="button" accessibilityLabel={`Open band ${b.name}`}>
              <Text style={styles.name} numberOfLines={2}>
                {b.name}
              </Text>
              <Text style={styles.players} numberOfLines={2} testID="band-row-players">
                {playersLine(b)}
              </Text>
              <Text style={styles.used} testID="band-row-used">
                {usedLabel(songsUsingBand(entries, b.id).length)}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.page },
  head: { paddingBottom: 6, backgroundColor: color.page },
  column: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: SIDE },
  backRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingRight: 12, minHeight: 44, borderRadius: radius.control },
  back: { width: 44, height: 44, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  crumb: { fontSize: 12, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: color.muted },
  pressedBack: { backgroundColor: color.pressed },
  pressed: { opacity: 0.7 },
  list: { flex: 1 },
  listInner: { paddingTop: 10, gap: 14 },
  title: { fontSize: 34, lineHeight: 40, fontWeight: '800', letterSpacing: -0.6, color: color.ink, marginBottom: 4 },
  card: { backgroundColor: color.card, borderWidth: line.width, borderColor: line.color, borderRadius: radius.card, padding: 14, gap: 4, ...cardShadow },
  name: { fontSize: 18, lineHeight: 23, fontWeight: '800', color: color.ink },
  players: { fontSize: 14, lineHeight: 20, color: color.muted },
  used: { fontSize: 12, color: color.meta },
  empty: { alignItems: 'center', paddingVertical: 40 },
  emptyText: { fontSize: 15, lineHeight: 22, color: color.muted, textAlign: 'center' },
});
