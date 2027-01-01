import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, radius } from '../ui/theme';
import { costText, LYRIA_MODELS } from './lyria';
import type { LyriaModel } from './lyria';

/**
 * The music model choice (#176): one row for each model, with its name, what it makes and its price. Used on the
 * demo card and in Settings, so both show the same choice. `testPrefix` keeps the two places' test ids apart.
 */
export function LyriaPicker({ models = LYRIA_MODELS, value, onPick, testPrefix }: { models?: readonly LyriaModel[]; value: string; onPick: (id: string) => void; testPrefix: string }) {
  return (
    <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel="Music model">
      {models.map((m, i) => {
        const on = m.id === value;
        return (
          <Pressable
            key={m.id}
            testID={`${testPrefix}${m.id}`}
            style={({ pressed }) => [styles.row, i > 0 && styles.divider, on && styles.rowOn, pressed && !on && styles.pressed]}
            onPress={() => onPick(m.id)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            aria-checked={on}
            accessibilityLabel={`${m.name}, ${m.note}, ${costText(m)}`}
          >
            <View style={[styles.dot, on && styles.dotOn]}>{on ? <View style={styles.dotIn} /> : null}</View>
            <View style={styles.text}>
              <Text style={styles.name}>{m.name}</Text>
              <Text style={styles.note}>{m.note}</Text>
            </View>
            <Text style={[styles.price, on && styles.priceOn]}>{costText(m)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { borderWidth: 2, borderColor: color.border, borderRadius: radius.card, overflow: 'hidden', backgroundColor: color.card },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8, paddingHorizontal: 12 },
  divider: { borderTopWidth: 1, borderTopColor: color.border },
  rowOn: { backgroundColor: color.verseBg },
  pressed: { opacity: 0.7 },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: color.muted, alignItems: 'center', justifyContent: 'center' },
  dotOn: { borderColor: color.ink },
  dotIn: { width: 10, height: 10, borderRadius: 5, backgroundColor: color.ink },
  text: { flex: 1 },
  name: { fontSize: 15, fontWeight: '800', color: color.ink },
  note: { fontSize: 13, color: color.muted },
  price: { fontSize: 15, fontWeight: '800', color: color.muted, fontVariant: ['tabular-nums'] },
  priceOn: { color: color.ink },
});
