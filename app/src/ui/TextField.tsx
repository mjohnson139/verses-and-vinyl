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
 *
 * `lineBreakModeIOS="tail"` is the root-cause fix for the low placeholder (owner, 2026-12-10): React Native 0.88
 * reuses native text input views, and a reused view keeps the line height of the last input that had one (the
 * editor's title and lines). The placeholder then draws at the bottom of that tall line and is cut off. With this
 * prop, React Native gives the placeholder its own paragraph style with no line height. React Native issue #59132,
 * fixed upstream in PR #59195; remove the prop when the app is on a React Native release that has that fix.
 */
export function TextField({ boxStyle, style, ...props }: Props) {
  return (
    <View style={boxStyle}>
      <TextInput placeholderTextColor={color.faint} lineBreakModeIOS="tail" {...props} style={[styles.input, style]} />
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
