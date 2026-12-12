import { Image, StyleSheet } from 'react-native';
import DOTS from '../../assets/ui/dots.png';

/**
 * The dot grid behind the song and My Songs (prototype `.doc`: a 1.2 px dot every 18 px, colour `dot`). One small
 * tile, repeated: the app has no SVG library, and thousands of dot views would be slow. It stays still while the
 * page scrolls over it, as the prototype's background does. Put it first in the page, behind everything.
 */
export function DotGrid() {
  return <Image source={DOTS} resizeMode="repeat" style={styles.fill} pointerEvents="none" accessible={false} testID="dot-grid" />;
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100%' },
});
