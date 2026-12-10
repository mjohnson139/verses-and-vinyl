import type { StyleProp, TextInputProps, TextStyle, ViewStyle } from 'react-native';
import { Platform, StyleSheet, TextInput, View } from 'react-native';
import { color } from './theme';

const noOutline = (Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) as TextStyle;

interface Props extends Omit<TextInputProps, 'style'> {
  /** Style for the box round the input, for example `{ flex: 1 }` in a row. */
  boxStyle?: StyleProp<ViewStyle>;
  /** Extra input style, for example a different side padding. */
  style?: StyleProp<TextStyle>;
}

/**
 * A one-line text field. The input sits in its own box: on iOS a TextInput that was itself a flex child drew its
 * placeholder too low and cut it off (owner, 2026-12-09). Never make the input flex, and keep its height fixed.
 */
export function TextField({ boxStyle, style, ...props }: Props) {
  return (
    <View style={boxStyle}>
      <TextInput placeholderTextColor={color.faint} {...props} style={[styles.input, style]} />
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    ...noOutline,
    // A fixed height with no vertical padding keeps the placeholder whole on iOS (owner, 2026-12-06: it was cut off).
    // No textAlignVertical on iOS: the placeholder sat too low there (owner, 2026-12-09).
    height: 44,
    paddingVertical: 0,
    paddingHorizontal: 14,
    ...(Platform.OS === 'android' ? { textAlignVertical: 'center' as const } : {}),
    fontSize: 16,
    color: color.ink,
    backgroundColor: color.card,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: color.border,
  },
});
