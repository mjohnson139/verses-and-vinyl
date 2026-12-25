/** The look shared by the cards of the Sound tab. */
import { StyleSheet } from 'react-native';
import { cardShadow, color, line, radius } from '../ui/theme';

export const soundStyles = StyleSheet.create({
  sec: { marginBottom: 24 },
  sechd: { flexDirection: 'row', gap: 8, marginBottom: 8, marginLeft: 2, minHeight: 36, alignItems: 'center' },
  // The grey-violet tag of the prototype's Sound page (`.stag.sound`).
  stag: {
    fontSize: 14,
    fontWeight: '800',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radius.tag,
    overflow: 'hidden',
    transform: [{ rotate: '-2deg' }],
    backgroundColor: color.otherBg,
    color: color.ink,
  },
  card: {
    backgroundColor: color.card,
    borderWidth: line.width,
    borderColor: line.color,
    borderRadius: radius.card,
    padding: 14,
    ...cardShadow,
  },
  hint: { fontSize: 14, lineHeight: 20, color: color.muted },
  pressed: { opacity: 0.7 },
});
