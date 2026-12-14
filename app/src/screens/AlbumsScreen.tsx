import { albumTracks, sortAlbums } from '@verses-and-vinyl/domain';
import type { Album, ID } from '@verses-and-vinyl/domain';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlbumCover } from '../library/AlbumCover';
import { trackCountLabel } from '../library/library';
import type { SongEntry } from '../store';
import { DotGrid } from '../ui/DotGrid';
import { BackIcon } from '../ui/icons';
import { columnFor, layoutFor } from '../ui/layout';
import { color } from '../ui/theme';

interface Props {
  albums: Album[];
  entries: SongEntry[];
  onBack: () => void;
  onOpenAlbum: (id: ID) => void;
}

const SIDE = 18;
const GAP = 14;
/** The least width of a cover (pt): the column count follows from it. */
const MIN_CELL = 140;
const MAX_COVER = 180;

/** Every album in a grid, in the order of the My Songs row. A tap opens the album. */
export function AlbumsScreen({ albums, entries, onBack, onOpenAlbum }: Props) {
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const items = useMemo(() => sortAlbums(albums).map((album) => ({ album, count: albumTracks(album, entries).length })), [albums, entries]);
  // The pane's own width, so a tablet's narrow list pane gets two columns and a wide window gets more.
  const inner = Math.max(0, Math.min(width, columnFor(layoutFor(width))) - SIDE * 2);
  const columns = Math.max(2, Math.floor((inner + GAP) / (MIN_CELL + GAP)));
  const cell = Math.max(0, Math.min(MAX_COVER, (inner - GAP * (columns - 1)) / columns));
  return (
    <View style={styles.page} testID="albums-screen" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <DotGrid />
      <View style={styles.head}>
        <View style={styles.column}>
          <Pressable style={({ pressed }) => [styles.backRow, pressed && styles.pressed]} onPress={onBack} testID="back" accessibilityRole="button" accessibilityLabel="Back to My Songs">
            <View style={styles.back}>
              <BackIcon color={color.ink} size={22} />
            </View>
            <Text style={styles.crumb}>My Songs</Text>
          </Pressable>
        </View>
      </View>
      {width ? (
        <FlatList
          key={columns}
          testID="albums-list"
          style={styles.list}
          numColumns={columns}
          data={items}
          keyExtractor={(i) => i.album.id}
          contentContainerStyle={[styles.column, styles.listInner, { paddingBottom: 28 + insets.bottom }]}
          columnWrapperStyle={columns > 1 ? styles.row : undefined}
          ListHeaderComponent={
            <Text style={styles.title} accessibilityRole="header">
              Albums
            </Text>
          }
          renderItem={({ item: { album, count } }) => (
            <Pressable style={{ width: cell }} onPress={() => onOpenAlbum(album.id)} testID="albums-cell" accessibilityRole="button" accessibilityLabel={`Open album ${album.name}`} accessibilityHint={trackCountLabel(count)}>
              <AlbumCover albumColor={album.color} name={album.name} size={cell} showName />
              <Text style={styles.count}>{trackCountLabel(count)}</Text>
            </Pressable>
          )}
        />
      ) : null}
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
  pressed: { backgroundColor: color.pressed },
  list: { flex: 1 },
  listInner: { paddingTop: 10 },
  title: { fontSize: 34, lineHeight: 40, fontWeight: '800', letterSpacing: -0.6, color: color.ink, marginBottom: 18 },
  row: { gap: GAP, marginBottom: 20 },
  count: { marginTop: 6, fontSize: 12, color: color.meta },
});
