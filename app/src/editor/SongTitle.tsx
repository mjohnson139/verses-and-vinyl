import { SONG_TITLE_MAX } from '@verses-and-vinyl/domain';
import { useRef } from 'react';
import type { ComponentRef } from 'react';
import { Platform, StyleSheet, TextInput } from 'react-native';
import type { TextStyle } from 'react-native';
import { color } from '../ui/theme';
import { useFitHeight } from './fitHeight';
import { cutToLimit } from './lineEdit';

const LINE = 38;
/** A longer title scrolls in its box, so that it never pushes the song off a small phone. */
const MAX_HEIGHT = LINE * 3;
const isWeb = Platform.OS === 'web';
const webRows = isWeb ? { rows: 1 } : {};

interface Props {
  value: string;
  onChange: (title: string) => void;
  /** Enter: on to the first line. A title has no line breaks. */
  onDone: () => void;
  onFocus: () => void;
  autoFocus: boolean;
  editable: boolean;
}

/** The song's title. It wraps, so that a long title shows all its words. */
export function SongTitle({ value, onChange, onDone, onFocus, autoFocus, editable }: Props) {
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  useFitHeight(input, value, LINE, MAX_HEIGHT);
  return (
    <TextInput
      ref={input}
      testID="song-title"
      style={styles.title}
      value={value}
      maxLength={SONG_TITLE_MAX}
      onChangeText={(typed) => onChange(cutToLimit(typed.replace(/\s*[\r\n]+\s*/g, ' '), SONG_TITLE_MAX))}
      onKeyPress={(e) => {
        const { key, isComposing } = e.nativeEvent as typeof e.nativeEvent & { isComposing?: boolean };
        if (!isWeb || key !== 'Enter' || isComposing) return;
        e.preventDefault();
        onDone();
      }}
      placeholder="Name your song"
      placeholderTextColor={color.faint}
      accessibilityLabel="Song title"
      autoComplete="off"
      autoFocus={autoFocus}
      editable={editable}
      multiline
      returnKeyType="next"
      submitBehavior="submit"
      onSubmitEditing={isWeb ? undefined : onDone}
      onFocus={onFocus}
      {...webRows}
    />
  );
}

const noOutline = (isWeb ? { outlineStyle: 'none', resize: 'none' } : {}) as TextStyle;

const styles = StyleSheet.create({
  // iOS gives a multiline field its own top padding: both are set.
  title: { ...noOutline, fontSize: 32, lineHeight: LINE, fontWeight: '800', color: color.ink, padding: 0, paddingTop: 0, paddingBottom: 0, maxHeight: MAX_HEIGHT },
});
