import { BAND_NAME_MAX, PLAYERS_MAX, cleanBandName, displayTitle, hasPlayerText, songsUsingBand } from '@verses-and-vinyl/domain';
import type { Band, ID, Player } from '@verses-and-vinyl/domain';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, PlayerRow } from '../editor/BandCard';
import { soundStyles } from '../editor/soundStyles';
import { deleteQuestion, usedLabel } from '../library/bandList';
import type { SongEntry } from '../store';
import type { OnBandAction } from '../store/actions';
import { TextField } from '../ui/TextField';
import { color, line, radius } from '../ui/theme';

interface Props {
  band: Band;
  entries: SongEntry[];
  openId?: ID | null;
  /** The width of the pane, so a narrow one stacks the player fields. */
  width: number;
  onOpenSong: (id: ID) => void;
  onBandAction: OnBandAction;
  onDelete: () => Promise<boolean>;
  /** "Ask for players": set only while the helper is on. */
  onAsk?: () => void;
}

/** One saved band (#215): its name, its players and the songs that use it. Edits have no Undo. */
export function BandScreen({ band, entries, openId, width, onOpenSong, onBandAction, onDelete, onAsk }: Props) {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState(band.name);
  // A rename from outside (the helper, its Undo) shows here, so leaving never writes the old name back.
  const [seenName, setSeenName] = useState(band.name);
  if (seenName !== band.name) {
    setSeenName(band.name);
    setName(band.name);
  }
  // The player whose removal is being asked about, held by object so it cannot move to another row.
  const [asking, setAsking] = useState<Player | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);
  // While the delete runs, the screen is read-only, so no save can write over the tombstone.
  const [busy, setBusy] = useState(false);
  const songs = songsUsingBand(entries, band.id).sort((a, b) => b.updatedAt - a.updatedAt);

  // Set once a delete starts, so a late blur or unmount does not rename a band that is gone.
  const gone = useRef(false);
  const commitName = () => {
    if (gone.current) return;
    const clean = cleanBandName(name);
    if (clean && clean !== band.name) onBandAction('renameBand', { bandId: band.id, name: clean });
    setName(clean || band.name);
  };
  // Leaving with the keyboard up gives no blur on a device: save the name on the way out too.
  const latestCommit = useRef(commitName);
  useEffect(() => {
    latestCommit.current = commitName;
  });
  useEffect(() => () => latestCommit.current(), []);

  const setPlayers = (players: Player[]) => {
    if (!gone.current) onBandAction('setBandPlayers', { bandId: band.id, players });
  };
  const editRow = (row: number, patch: Partial<Player>) => setPlayers(band.players.map((p, i) => (i === row ? { ...p, ...patch } : p)));
  const removeRow = (row: number) => setPlayers(band.players.filter((_, i) => i !== row));

  const remove = async () => {
    gone.current = true;
    setBusy(true);
    setFailed(false);
    if (await onDelete()) return;
    gone.current = false;
    setBusy(false);
    setFailed(true);
    setDeleting(false);
  };

  return (
    <KeyboardAwareScrollView
      testID="band-screen"
      style={styles.scroll}
      contentContainerStyle={[styles.column, { paddingBottom: 28 + insets.bottom }]}
      keyboardShouldPersistTaps="handled"
      bottomOffset={24}
    >
      <TextField
        testID="band-rename"
        editable={!busy}
        style={styles.name}
        value={name}
        onChangeText={setName}
        onBlur={commitName}
        onSubmitEditing={commitName}
        returnKeyType="done"
        maxLength={BAND_NAME_MAX}
        placeholder="Band name"
        accessibilityLabel="Band name"
      />

      <View style={soundStyles.card}>
        {band.players.map((player, row) => (
          <PlayerRow
            key={row}
            row={row}
            player={player}
            editable={!busy}
            fitWidth={width}
            asking={asking === player}
            onEdit={editRow}
            onTrash={() => (hasPlayerText(player) ? setAsking(player) : removeRow(row))}
            onRemove={() => removeRow(row)}
            onKeep={() => setAsking(null)}
          />
        ))}
        <View style={styles.row}>
          {band.players.length < PLAYERS_MAX ? (
            <Button label="Add player" testID="instrument-add" plus onPress={() => setPlayers([...band.players, { instrument: '' }])} disabled={busy} />
          ) : null}
          {onAsk ? (
            <Button label="Ask for players" testID="band-ask" onPress={() => { commitName(); onAsk(); }} disabled={busy} />
          ) : null}
        </View>
        <Text style={soundStyles.hint}>A change here changes the band in every song that uses it.</Text>
      </View>

      <View style={soundStyles.card}>
        <Text style={styles.label} testID="band-songs-label">
          {usedLabel(songs.length)}
        </Text>
        {songs.map((song) => (
          <Pressable
            key={song.id}
            testID="band-song"
            style={({ pressed }) => [styles.song, song.id === openId && styles.songOn, pressed && soundStyles.pressed]}
            onPress={() => onOpenSong(song.id)}
            accessibilityRole="button"
            accessibilityLabel={`Open song ${displayTitle(song)}`}
          >
            <Text style={styles.songTitle} numberOfLines={2}>
              {displayTitle(song)}
            </Text>
          </Pressable>
        ))}
        {songs.length === 0 ? <Text style={soundStyles.hint}>No song uses this band.</Text> : null}
      </View>

      {failed ? (
        <Text style={styles.question} accessibilityLiveRegion="polite">
          Could not delete the band.
        </Text>
      ) : null}
      {deleting ? (
        <View style={soundStyles.card} testID="band-delete-question">
          <Text style={[styles.question, styles.asked]}>{deleteQuestion(band.name, songs.length)}</Text>
          <View style={styles.row}>
            <Button label="Delete" testID="band-delete-confirm" primary onPress={() => void remove()} disabled={busy} />
            <Button label="Keep" testID="band-delete-keep" onPress={() => setDeleting(false)} disabled={busy} />
          </View>
        </View>
      ) : (
        <View style={styles.row}>
          <Button label="Delete band" testID="band-delete" onPress={() => setDeleting(true)} />
        </View>
      )}
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  column: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 10, gap: 18 },
  name: { fontSize: 22, fontWeight: '800', color: color.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: color.muted, marginBottom: 8 },
  song: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8, marginBottom: 6, borderRadius: radius.control, borderWidth: line.width, borderColor: color.border },
  songOn: { backgroundColor: color.chip },
  songTitle: { fontSize: 16, fontWeight: '800', color: color.ink },
  question: { fontSize: 15, lineHeight: 21, fontWeight: '700', color: color.ink },
  asked: { marginBottom: 10 },
});
