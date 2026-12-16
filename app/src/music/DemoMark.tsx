import { StyleSheet, Text, View } from 'react-native';
import { PlayIcon } from '../ui/icons';
import { color } from '../ui/theme';
import { demoCountLabel } from './demoLibrary';

/** The small mark on a song row that has demos (#185): a play sign and the count. */
export function DemoMark({ count }: { count: number }) {
  return (
    <View style={styles.mark} testID="demo-mark" accessibilityLabel={demoCountLabel(count)}>
      <PlayIcon color={color.pink} size={10} />
      <Text style={styles.text}>{count}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, height: 20, borderRadius: 10, backgroundColor: color.pinkSoft },
  text: { fontSize: 12, fontWeight: '800', color: color.pinkDeep, fontVariant: ['tabular-nums'] },
});
