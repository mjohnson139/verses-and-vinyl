import { SCHEMA_VERSION } from '@verses-and-vinyl/domain';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';

// A placeholder until the Phase 1 library lands. It imports the domain package
// so the web export proves the workspace resolves through Metro.
export default function App() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Verses & Vinyl</Text>
      <Text style={styles.sub}>Song format v{SCHEMA_VERSION}</Text>
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  title: { fontSize: 28, fontWeight: '800' },
  sub: { fontSize: 15, color: '#666' },
});
