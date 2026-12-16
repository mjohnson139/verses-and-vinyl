import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckIcon } from '../ui/icons';
import { Sheet, SheetScrollView } from '../ui/Sheet';
import { TextField } from '../ui/TextField';
import { color } from '../ui/theme';
import { filterModels, priceLabel } from './openRouter';
import type { OrModel } from './openRouter';

/** At most this many rows show at once; the search finds the rest. */
const MAX_ROWS = 120;

/**
 * The OpenRouter model picker (epic #162 R2): every model that can use the helper's tools, with a search. The list
 * comes from Settings, loaded on the songwriter's tap.
 */
export function ModelPicker({ visible, models, loading, failed, selected, onPick, onRetry, onClose }: {
  visible: boolean;
  models: OrModel[];
  loading: boolean;
  failed: boolean;
  selected: string | null;
  onPick: (model: OrModel) => void;
  onRetry: () => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');
  // A new opening starts with an empty search.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setSearch('');
  }
  const found = useMemo(() => filterModels(models, search), [models, search]);
  const shown = found.slice(0, MAX_ROWS);

  return (
    <Sheet visible={visible} onClose={onClose} maxHeight={0.85} avoidKeyboard closeLabel="Close" scrimTestID="model-picker-backdrop" style={styles.sheet}>
      <View style={[styles.inner, { paddingBottom: 20 + insets.bottom }]} testID="model-picker">
        <View style={styles.grab} />
        <View style={styles.head}>
          <Text style={styles.title} accessibilityRole="header">
            Pick a model
          </Text>
          <Pressable style={styles.done} onPress={onClose} accessibilityRole="button" testID="model-picker-done">
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
        </View>
        <TextField
          testID="model-search"
          value={search}
          onChangeText={setSearch}
          placeholder="Search, for example claude or gpt"
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Search models"
          boxStyle={styles.searchBox}
        />
        {loading ? (
          <Text style={styles.note} testID="model-loading">
            Loading the models…
          </Text>
        ) : failed ? (
          <View style={styles.failBox}>
            <Text style={styles.note} testID="model-failed">
              Could not load the models. Check the connection.
            </Text>
            <Pressable style={styles.retry} onPress={onRetry} accessibilityRole="button" testID="model-retry">
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : (
          <SheetScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
            {shown.map((m) => {
              const on = m.id === selected;
              return (
                <Pressable
                  key={m.id}
                  style={({ pressed }) => [styles.row, on && styles.rowOn, pressed && styles.pressed]}
                  onPress={() => onPick(m)}
                  testID="model-row"
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  aria-checked={on}
                  accessibilityLabel={`${m.name}. ${priceLabel(m)}`}
                >
                  <View style={styles.rowText}>
                    <Text style={styles.name} numberOfLines={1}>
                      {m.name}
                    </Text>
                    <Text style={styles.small} numberOfLines={1}>
                      {priceLabel(m)}
                    </Text>
                  </View>
                  {on ? <CheckIcon color={color.pink} size={20} /> : null}
                </Pressable>
              );
            })}
            {found.length > shown.length ? <Text style={styles.note}>{`${found.length - shown.length} more. Type to find them.`}</Text> : null}
            {!found.length ? (
              <Text style={styles.note} testID="model-none">
                No model has that name.
              </Text>
            ) : null}
          </SheetScrollView>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: color.card, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  inner: { paddingTop: 8, paddingHorizontal: 18, flexShrink: 1 },
  grab: { width: 44, height: 5, borderRadius: 3, backgroundColor: color.grab, alignSelf: 'center', marginBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 10 },
  title: { flex: 1, fontSize: 20, fontWeight: '800', color: color.ink },
  done: { height: 44, paddingHorizontal: 18, borderRadius: 16, backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center' },
  doneText: { fontSize: 17, fontWeight: '800', color: '#FFFFFF' },
  searchBox: { marginBottom: 10 },
  list: { gap: 6, paddingBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, borderWidth: 2, borderColor: color.border },
  rowOn: { borderColor: color.pink },
  pressed: { backgroundColor: color.pressed },
  rowText: { flex: 1, gap: 2 },
  name: { fontSize: 16, fontWeight: '800', color: color.ink },
  small: { fontSize: 13, color: color.muted },
  note: { fontSize: 14, lineHeight: 20, color: color.muted, paddingVertical: 10 },
  failBox: { gap: 8 },
  retry: { alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 16, borderRadius: 14, borderWidth: 2, borderColor: color.border, justifyContent: 'center' },
  retryText: { fontSize: 15, fontWeight: '800', color: color.ink },
});
