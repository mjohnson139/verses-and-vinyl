import { useLayoutEffect, useRef } from 'react';
import type { ElementRef } from 'react';
import type { NativeSyntheticEvent, TextInputKeyPressEvent, TextInputSelectionChangeEvent, TextStyle } from 'react-native';
import { Platform, StyleSheet, TextInput } from 'react-native';
import { color } from '../ui/theme';
import { LYRIC_NATIVE_ID } from './keyboardLayout';
import type { Selection } from './lineEdit';
import { LYRIC_BREAK_STRATEGY, LYRIC_MIN_HEIGHT, lyricText } from './lyricText';

export interface LineFieldHandle {
  /** Focus the field and put the caret at `at`. */
  focusAt(at: number): void;
}

interface Props {
  text: string;
  /** Registered by the screen so it can move focus here. */
  handleRef: (h: LineFieldHandle | null) => void;
  onChangeText: (text: string) => void;
  /** Enter was caught; no newline was typed. */
  onEnter: (at: number) => void;
  /** True when a join happened and the key press is used up. */
  onBackspace: (selection: Selection) => boolean;
  /** The field got focus; the screen folds its header while a lyric line has the keyboard. */
  onFocus?: () => void;
}

const MIN_HEIGHT = LYRIC_MIN_HEIGHT;
const isWeb = Platform.OS === 'web';
/** A web textarea defaults to two rows, which fitLyric can't shrink below. Not on Android: there `rows` caps the lines. */
const webRows = isWeb ? { rows: 1 } : {};

/** On web the TextInput ref is the textarea itself. */
type WebArea = HTMLTextAreaElement;

/** One lyric line: a wrapping text field that reports Enter and Backspace-at-start. */
export function LineField({ text, handleRef, onChangeText, onEnter, onBackspace, onFocus }: Props) {
  const input = useRef<ElementRef<typeof TextInput>>(null);
  const caret = useRef<Selection>({ start: text.length, end: text.length });

  const place = (at: number) => {
    caret.current = { start: at, end: at };
    if (isWeb) (input.current as unknown as WebArea | null)?.setSelectionRange(at, at);
    else input.current?.setSelection(at, at);
  };

  const handle = useRef<LineFieldHandle>({
    focusAt(at) {
      input.current?.focus();
      place(at);
      // The native text update can land after the first call, so place it once
      // more, unless the caret moved meanwhile (a fast key). Not on web: the
      // textarea is already updated, and a late call would undo fast typing.
      if (!isWeb)
        requestAnimationFrame(() => {
          if (caret.current.start === at && caret.current.end === at) place(at);
        });
    },
  });
  useLayoutEffect(() => {
    handleRef(handle.current);
    return () => handleRef(null);
  }, [handleRef]);

  // Port of the prototype's fitLyric: the web textarea does not grow by itself.
  useLayoutEffect(() => {
    if (!isWeb) return;
    const fit = () => {
      const area = input.current as unknown as WebArea | null;
      if (!area) return;
      area.style.height = 'auto';
      area.style.height = `${Math.max(MIN_HEIGHT, area.scrollHeight)}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [text]);

  // On web a collapsed caret fires no select event, so read it from the textarea.
  const currentSelection = (e: NativeSyntheticEvent<unknown>): Selection => {
    if (!isWeb) return caret.current;
    const area = e.target as unknown as WebArea;
    return { start: area.selectionStart, end: area.selectionEnd };
  };

  const onKeyPress = (e: TextInputKeyPressEvent) => {
    const { key, shiftKey, isComposing } = e.nativeEvent as typeof e.nativeEvent & { shiftKey?: boolean; isComposing?: boolean };
    if (isWeb && key === 'Enter' && !shiftKey && !isComposing) {
      e.preventDefault();
      onEnter(currentSelection(e).start);
    } else if (key === 'Backspace') {
      if (onBackspace(currentSelection(e)) && isWeb) e.preventDefault();
    }
  };

  const onSelectionChange = (e: TextInputSelectionChangeEvent) => {
    caret.current = e.nativeEvent.selection;
  };

  return (
    <TextInput
      ref={input}
      testID="lyric-line"
      nativeID={LYRIC_NATIVE_ID}
      accessibilityLabel="Lyric line"
      style={styles.line}
      value={text}
      onChangeText={onChangeText}
      onKeyPress={onKeyPress}
      onSelectionChange={onSelectionChange}
      onFocus={onFocus}
      onSubmitEditing={() => onEnter(caret.current.start)}
      submitBehavior="submit"
      placeholder="write a line…"
      placeholderTextColor={color.faint}
      multiline
      scrollEnabled={false}
      autoCapitalize="sentences"
      autoComplete="off"
      textAlignVertical="top"
      textBreakStrategy={LYRIC_BREAK_STRATEGY}
      {...webRows}
    />
  );
}

/** The web build (tests only) would draw the browser's focus ring around the fields. */
const noOutline = (isWeb ? { outlineStyle: 'none' } : {}) as TextStyle;

const styles = StyleSheet.create({
  // The type is shared with ChordLine, which must wrap exactly like this field.
  line: { ...noOutline, ...lyricText, width: '100%', minHeight: MIN_HEIGHT, color: color.ink },
});
