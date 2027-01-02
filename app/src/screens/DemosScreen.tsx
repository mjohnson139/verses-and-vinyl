import { displayTitle } from '@verses-and-vinyl/domain';
import type { ID } from '@verses-and-vinyl/domain';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { beforeOf, demoCountLabel, groupDemos } from '../music/demoLibrary';
import { DemoRow } from '../music/DemoRow';
import type { DemoInfo } from '../music/demoStore';
import { useDemoPlayer } from '../music/demoPlayer';
import { demoStore, openDemo } from '../music/deviceDemos';
import { playDemo } from '../music/suno/playTake';
import { useWatchTakes } from '../music/suno/useSuno';
import { useAllDemos } from '../music/useDemos';
import type { SongEntry } from '../store';
import { DotGrid } from '../ui/DotGrid';
import { BackIcon } from '../ui/icons';
import { cardShadow, color, line, radius } from '../ui/theme';

interface Props {
  entries: SongEntry[];
  /** The song open in the other pane (tablet), or null. */
  openId?: ID | null;
  onBack: () => void;
  onOpenSong: (id: ID) => void;
}

const SIDE = 18;

/**
 * Every demo on the device, grouped by song, newest first (#185). Play, share and delete work as on the Sound tab;
 * "Open song" opens the song. Reads only the demo files on the device: nothing goes over the network.
 */
export function DemosScreen({ entries, openId, onBack, onOpenSong }: Props) {
  const insets = useSafeAreaInsets();
  const all = useAllDemos();
  useWatchTakes(all);
  const groups = useMemo(() => groupDemos(all, entries), [all, entries]);
  const total = groups.reduce((n, g) => n + g.demos.length, 0);
  const player = useDemoPlayer();
  const [note, setNote] = useState<string | null>(null);
  // On a tablet this screen stays up when a song opens beside it: stop here, so only one demo plays at a time.
  const { stop } = player;
  useEffect(() => {
    if (openId) stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId]);

  const share = async (d: DemoInfo, title: string) => {
    try {
      await openDemo(d, title);
    } catch {
      setNote('Could not open the demo.');
    }
  };
  const remove = (d: DemoInfo) => {
    if (player.playback.current === d.id) player.stop();
    try {
      demoStore.remove(d);
    } catch {
      setNote('Could not delete the demo.');
    }
  };

  return (
    <View style={styles.page} testID="demos-screen">
      <DotGrid />
      <View style={styles.head}>
        <View style={styles.column}>
          <Pressable style={({ pressed }) => [styles.backRow, pressed && styles.backPressed]} onPress={onBack} testID="back" accessibilityRole="button" accessibilityLabel="Back to My Songs">
            <View style={styles.back}>
              <BackIcon color={color.ink} size={22} />
            </View>
            <Text style={styles.crumb}>My Songs</Text>
          </Pressable>
        </View>
      </View>
      <FlatList
        testID="demos-list"
        style={styles.list}
        data={groups}
        keyExtractor={(g) => g.song.id}
        contentContainerStyle={[styles.column, styles.listInner, { paddingBottom: 28 + insets.bottom }]}
        ListHeaderComponent={
          <View style={styles.top}>
            <Text style={styles.title} accessibilityRole="header">
              Demos
            </Text>
            {groups.length ? <Text style={styles.sub} testID="demos-sub">{`${demoCountLabel(total)} of ${groups.length === 1 ? '1 song' : `${groups.length} songs`}`}</Text> : null}
            {player.playback.error ? (
              <Text style={styles.note} testID="demo-play-error" accessibilityLiveRegion="polite">
                {player.playback.error}
              </Text>
            ) : null}
            {note ? (
              <Text style={styles.note} testID="demo-note" accessibilityLiveRegion="polite">
                {note}
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <View style={styles.empty} testID="demos-empty">
            <Text style={styles.emptyTitle}>No demos yet</Text>
            <Text style={styles.emptyText}>Open a song, go to Sound, and tap Make demo.</Text>
          </View>
        }
        ItemSeparatorComponent={() => <View style={{ height: 16 }} />}
        renderItem={({ item: g }) => {
          const title = displayTitle(g.song);
          return (
            <View style={[styles.card, g.song.id === openId && styles.cardOn]} testID="demos-group">
              <View style={styles.groupHead}>
                <View style={styles.groupText}>
                  <Text style={styles.groupTitle} numberOfLines={2} testID="demos-group-title">
                    {title}
                  </Text>
                  <Text style={styles.groupMeta}>{demoCountLabel(g.demos.length)}</Text>
                </View>
                <Pressable
                  testID="demos-open-song"
                  style={({ pressed }) => [styles.openSong, pressed && styles.pressed]}
                  onPress={() => onOpenSong(g.song.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Open song ${title}`}
                >
                  <Text style={styles.openSongText}>Open song</Text>
                </Pressable>
              </View>
              {g.demos.map((d, i) => (
                <DemoRow key={d.id} demo={d} before={beforeOf(g.demos, i)} player={player} onPlay={() => void playDemo(player, d, demoStore.pathOf(d)).then((n) => n && setNote(n))} onShare={() => void share(d, title)} onDelete={() => remove(d)} />
              ))}
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.page },
  head: { paddingBottom: 6, backgroundColor: color.page },
  column: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: SIDE },
  backRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingRight: 12, minHeight: 44, borderRadius: 14 },
  back: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  crumb: { fontSize: 12, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: color.muted },
  backPressed: { backgroundColor: color.pressed },
  pressed: { opacity: 0.7 },
  list: { flex: 1 },
  listInner: { paddingTop: 10 },
  top: { marginBottom: 18, gap: 6 },
  title: { fontSize: 34, lineHeight: 40, fontWeight: '800', letterSpacing: -0.6, color: color.ink },
  sub: { fontSize: 14, color: color.meta },
  note: { fontSize: 14, lineHeight: 20, color: color.ink, fontWeight: '700' },
  card: { backgroundColor: color.card, borderWidth: line.width, borderColor: line.color, borderRadius: radius.card, padding: 14, gap: 10, ...cardShadow },
  cardOn: { borderColor: color.pink },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  groupText: { flex: 1 },
  groupTitle: { fontSize: 18, lineHeight: 23, fontWeight: '800', color: color.ink },
  groupMeta: { fontSize: 13, color: color.meta, marginTop: 2 },
  openSong: { minHeight: 44, paddingHorizontal: 14, borderRadius: 12, backgroundColor: color.verseBg, alignItems: 'center', justifyContent: 'center' },
  openSongText: { fontSize: 14, fontWeight: '800', color: color.verseInk },
  empty: { alignItems: 'center', paddingVertical: 40, gap: 6 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: color.ink },
  emptyText: { fontSize: 15, color: color.muted, textAlign: 'center' },
});
