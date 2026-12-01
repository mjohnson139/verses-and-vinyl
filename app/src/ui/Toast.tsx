import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color } from './theme';

export interface ToastAction {
  label: string;
  onPress: () => void;
  testID?: string;
}

/**
 * The dark pill at the bottom of the library (prototype `paintToast`), with an
 * optional action (Undo after a delete, Update for a new version) and an
 * optional ✕ to dismiss it.
 */
export function Toast({ text, action, onDismiss }: { text: string; action?: ToastAction; onDismiss?: () => void }) {
  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <View style={[styles.pill, onDismiss ? styles.withDismiss : null]} testID="toast" accessibilityRole="alert">
        <Text style={styles.text}>{text}</Text>
        {action ? (
          <Pressable style={styles.action} onPress={action.onPress} testID={action.testID ?? 'toast-action'} accessibilityRole="button">
            <Text style={styles.actionText}>{action.label}</Text>
          </Pressable>
        ) : null}
        {onDismiss ? (
          <Pressable style={styles.dismiss} onPress={onDismiss} testID="toast-dismiss" accessibilityRole="button" accessibilityLabel="Dismiss">
            <Text style={styles.dismissText}>✕</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, bottom: 28, alignItems: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 42,
    backgroundColor: color.ink,
    paddingVertical: 4,
    paddingLeft: 16,
    paddingRight: 4,
    borderRadius: 999,
    shadowColor: color.ink,
    shadowOpacity: 0.25,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  withDismiss: { gap: 8 },
  text: { color: '#fff', fontWeight: '700', fontSize: 14 },
  action: { height: 34, paddingHorizontal: 14, borderRadius: 999, backgroundColor: color.undo, justifyContent: 'center' },
  actionText: { color: color.ink, fontWeight: '800', fontSize: 13 },
  dismiss: { width: 34, height: 34, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  dismissText: { color: '#fff', fontWeight: '800', fontSize: 14, opacity: 0.8 },
});
