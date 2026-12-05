import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { KeyboardEvents } from 'react-native-keyboard-controller';

/**
 * Whether the on-screen keyboard is up, from the moment it starts to rise to
 * the moment it starts to go. keyboard-controller emits the "will" events on
 * Android too. On web it stays false.
 */
export function useKeyboardShown(): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const subs = [KeyboardEvents.addListener('keyboardWillShow', () => setShown(true)), KeyboardEvents.addListener('keyboardWillHide', () => setShown(false))];
    return () => subs.forEach((s) => s.remove());
  }, []);
  return shown;
}
