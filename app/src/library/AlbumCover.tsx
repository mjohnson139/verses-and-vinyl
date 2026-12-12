import type { AlbumColor } from '@verses-and-vinyl/domain';
import { StyleSheet, Text, View } from 'react-native';
import { color } from '../ui/theme';
import { albumCover } from './library';

interface Props {
  albumColor: AlbumColor;
  name: string;
  size: number;
  /** The name at the bottom left. Off for the small cover and where the name is written beside it. */
  showName?: boolean;
}

/** An album sleeve in the album colour, with a dark record showing at its right edge. Everything stays inside the square. */
export function AlbumCover({ albumColor, name, size, showName = false }: Props) {
  const { bg, fg } = albumCover(albumColor);
  const disc = size * 0.83;
  const hole = size * 0.16;
  return (
    <View
      style={[styles.sleeve, { width: size, height: size, borderRadius: Math.max(8, size * 0.14), backgroundColor: bg, padding: Math.max(6, size * 0.09) }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={[styles.disc, { width: disc, height: disc, borderRadius: disc / 2, right: -size * 0.31, top: size * 0.08 }]}>
        <View style={{ width: hole, height: hole, borderRadius: hole / 2, backgroundColor: bg }} />
      </View>
      {showName ? (
        <Text style={[styles.name, { color: fg, maxWidth: size * 0.62 }]} numberOfLines={2}>
          {name}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sleeve: { overflow: 'hidden', justifyContent: 'flex-end' },
  disc: { position: 'absolute', backgroundColor: color.record, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 13, lineHeight: 16, fontWeight: '800' },
});
