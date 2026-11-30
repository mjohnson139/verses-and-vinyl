import { Directory, File, Paths } from 'expo-file-system';
import { openDatabaseSync } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Button, Platform, SafeAreaView, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { runBench, toMarkdown, type Env, type Fs, type Sql } from '../shared/bench';
import { describeData, generateLibrary } from '../shared/generate';

const ITERATIONS = 20;

// Paths are file:// URIs under Paths.document/bench.
const fs: Fs = {
  readText: (p) => new File(p).textSync(),
  writeText(p, text) {
    const f = new File(p);
    try {
      f.writeSync(text);
    } catch {
      f.create({ overwrite: true });
      f.writeSync(text);
    }
  },
  // File.move does not overwrite on iOS by default; moveSync with overwrite removes `to`, then moves (not atomic).
  replace: (from, to) => new File(from).moveSync(new File(to), { overwrite: true }),
  remove(p) {
    const f = new File(p);
    if (f.exists) f.delete();
  },
  exists: (p) => new File(p).exists,
  list: (d) => new Directory(d).list().map((e) => e.name),
  mkdirp: (d) => new Directory(d).create({ intermediates: true, idempotent: true }),
};

function openSql(uri: string): Sql {
  const path = decodeURI(uri.replace(/^file:\/\//, ''));
  const slash = path.lastIndexOf('/');
  const db = openDatabaseSync(path.slice(slash + 1), undefined, path.slice(0, slash));
  db.execSync('PRAGMA journal_mode = WAL'); // the module does not turn WAL on by itself
  return {
    exec: (sql) => db.execSync(sql),
    run: (sql, ...p) => void db.runSync(sql, ...p),
    all: <T,>(sql: string, ...p: (string | number | null)[]) => db.getAllSync<T>(sql, ...p),
    first: <T,>(sql: string, ...p: (string | number | null)[]) => db.getFirstSync<T>(sql, ...p),
    transaction: (fn) => db.withTransactionSync(fn),
    close: () => db.closeSync(),
  };
}

export default function App() {
  const [progress, setProgress] = useState('Idle');
  const [table, setTable] = useState('');
  const [running, setRunning] = useState(false);

  async function run() {
    setRunning(true);
    setTable('');
    try {
      const root = new Directory(Paths.document, 'bench');
      if (root.exists) root.delete();
      root.create({ intermediates: true });
      const env: Env = { root: root.uri.replace(/\/$/, ''), fs, openSql, now: () => performance.now() };
      const results = await runBench(env, { iterations: ITERATIONS, onProgress: setProgress });
      const label = `${Platform.OS} ${Platform.Version}, ${__DEV__ ? 'dev' : 'release'} build, ${ITERATIONS} iterations`;
      setTable(`${toMarkdown(results, label)}\n\n${describeData(generateLibrary())}\n`);
      setProgress('Done');
      root.delete();
    } catch (e) {
      setProgress(`Failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setRunning(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.bar}>
        <Button title={running ? 'Running...' : 'Run benchmark'} onPress={run} disabled={running} />
        <Button title="Share results" onPress={() => Share.share({ message: table })} disabled={!table} />
      </View>
      <Text style={styles.progress}>{progress}</Text>
      <ScrollView contentContainerStyle={styles.body}>
        <Text selectable style={styles.mono}>{table}</Text>
      </ScrollView>
      <StatusBar style="auto" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingTop: 48, paddingHorizontal: 16, backgroundColor: '#fff' },
  bar: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  progress: { marginVertical: 8 },
  body: { paddingBottom: 32 },
  mono: { fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), fontSize: 11 },
});
