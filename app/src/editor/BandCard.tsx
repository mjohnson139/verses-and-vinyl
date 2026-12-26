import { BAND_NAME_MAX, INSTRUMENT_MAX, PLAYERS_MAX, PLAYER_NAME_MAX, QUALITIES_MAX, cleanBandName, hasPlayerText, newId, songsUsingBand, sortBands } from '@verses-and-vinyl/domain';
import type { Band, Player, Song } from '@verses-and-vinyl/domain';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { runSongAction } from '../store/actions';
import type { OnBandAction } from '../store/actions';
import type { SongEntry } from '../store';
import { CheckIcon, PlusIcon, TrashIcon } from '../ui/icons';
import { Sheet, SheetScrollView } from '../ui/Sheet';
import { TextField } from '../ui/TextField';
import { color, line, radius } from '../ui/theme';
import { stepKey } from './history';
import { soundStyles } from './soundStyles';

/** From this window width, a player's qualities and name sit side by side. */
const SIDE_BY_SIDE = 600;
/** Below this window width, the full instrument example would be cut off, so a shorter one shows. */
const SHORT_EXAMPLE = 360;

interface Props {
  song: Song;
  bands: Band[];
  /** Every other song's row, for "Used in N songs". */
  otherSongs: readonly Pick<SongEntry, 'bandId'>[];
  onChange: (edit: (latest: Song) => Song, key: string) => void;
  onBandAction: OnBandAction;
  editable: boolean;
  /** "Edit band": opens the Bands view on this band. */
  onEditBand?: (bandId: string) => void;
  /** "Ask for players": set only while the helper is on. */
  onAsk?: () => void;
}

/**
 * The Band card of the Sound tab (#214): a saved band's players, or this song's own. Edits to a saved band change
 * every song that uses it, and have no Undo; edits to the song's own players and the pick of a band do.
 */
export function BandCard({ song, bands, otherSongs, onChange, onBandAction, editable, onEditBand, onAsk }: Props) {
  // A band that is missing (deleted elsewhere) leaves the song with its own players.
  const band = bands.find((b) => b.id === song.bandId);
  const players = band ? band.players : (song.players ?? []);
  const [picking, setPicking] = useState(false);
  // The name being typed for "Save as a band"; null while that row is closed.
  const [name, setName] = useState<string | null>(null);
  // Each add or remove is an Undo step of its own; typing in a field joins only the typing in that field.
  // The player of a saved band whose removal is being asked about. Held by object, so it cannot move to another row.
  const [asking, setAsking] = useState<Player | null>(null);
  const rowStep = useRef(0);
  const rowsKey = () => `${stepKey.instrumentRows}:${++rowStep.current}`;

  const setRows = (edit: (rows: Player[]) => Player[], key: string) => {
    if (band) onBandAction('setBandPlayers', { bandId: band.id, players: edit([...band.players]) });
    else onChange((latest) => runSongAction(latest, 'setPlayers', { players: edit([...(latest.players ?? [])]) }), key);
  };
  const editRow = (row: number, patch: Partial<Player>, key: string) => setRows((rows) => rows.map((p, i) => (i === row ? { ...p, ...patch } : p)), key);
  const removeRow = (row: number) => setRows((rows) => rows.filter((_, i) => i !== row), rowsKey());
  // A saved band has no Undo, so a player with words is removed only after a second tap.
  const askRemove = (row: number, player: Player) => (band && hasPlayerText(player) ? setAsking(player) : removeRow(row));
  const pickBand = (bandId: string | null, known: Band[]) =>
    onChange((latest) => runSongAction(latest, 'setBand', { bandId }, undefined, known), `${stepKey.band}:${newId()}`);
  const save = () => {
    if (name === null || !cleanBandName(name)) return;
    const next = onBandAction('createBand', { name, players: (song.players ?? []).filter(hasPlayerText) });
    const made = next?.[next.length - 1];
    if (!next || !made) return;
    pickBand(made.id, next);
    setName(null);
  };

  const used = band ? songsUsingBand(otherSongs, band.id).length + 1 : 0;
  return (
    <View style={soundStyles.sec}>
      <View style={soundStyles.sechd}>
        <Text style={soundStyles.stag}>Band</Text>
      </View>
      <View style={soundStyles.card} testID="band-card">
        {band ? (
          <View style={styles.head}>
            <View style={styles.headText}>
              <Text style={styles.bandName} testID="band-name" numberOfLines={2}>
                {band.name}
              </Text>
              <Text style={soundStyles.hint} testID="band-used">{`Used in ${used} ${used === 1 ? 'song' : 'songs'}`}</Text>
            </View>
            <View style={styles.headButtons}>
              {onEditBand ? <Button label="Edit band" testID="band-edit" onPress={() => onEditBand(band.id)} disabled={!editable} /> : null}
              <Button label="Change band" testID="band-change" onPress={() => setPicking(true)} disabled={!editable} />
            </View>
          </View>
        ) : null}
        {players.map((player, row) => (
          <PlayerRow
            key={row}
            row={row}
            player={player}
            editable={editable}
            asking={!!band && asking === player}
            onEdit={editRow}
            onTrash={() => askRemove(row, player)}
            onRemove={() => removeRow(row)}
            onKeep={() => setAsking(null)}
          />
        ))}
        <View style={styles.actions}>
          {players.length < PLAYERS_MAX ? (
            <Button label="Add player" testID="instrument-add" plus onPress={() => setRows((rows) => [...rows, { instrument: '' }], rowsKey())} disabled={!editable} />
          ) : null}
          {!band && bands.length > 0 ? <Button label="Choose a band" testID="band-choose" onPress={() => setPicking(true)} disabled={!editable} /> : null}
          {!band && name === null ? <Button label="Save as a band" testID="band-save-as" onPress={() => setName('')} disabled={!editable} /> : null}
          {onAsk ? <Button label="Ask for players" testID="band-ask" onPress={onAsk} disabled={!editable} /> : null}
        </View>
        {!band && name !== null ? (
          <View style={styles.naming}>
            <TextField
              testID="band-name-input"
              boxStyle={styles.nameBox}
              value={name}
              onChangeText={setName}
              placeholder="Band name"
              accessibilityLabel="Band name"
              maxLength={BAND_NAME_MAX}
              autoFocus
              editable={editable}
              returnKeyType="done"
              onSubmitEditing={save}
            />
            <Button label="Save" testID="band-save" primary onPress={save} disabled={!editable || !cleanBandName(name)} />
            <Button label="Cancel" testID="band-cancel" onPress={() => setName(null)} />
          </View>
        ) : null}
        <Text style={soundStyles.hint}>
          {band
            ? 'A change here changes the band in every song that uses it.'
            : 'Each player is a short prompt. The prompt below uses them, in this order.'}
          {' Qualities are how a player plays, such as a little behind the beat.'}
        </Text>
      </View>
      <BandPicker
        visible={picking}
        bands={bands}
        current={band?.id ?? null}
        onPick={(bandId) => {
          setPicking(false);
          setName(null);
          pickBand(bandId, bands);
        }}
        onClose={() => setPicking(false)}
      />
    </View>
  );
}

interface RowProps {
  row: number;
  player: Player;
  editable: boolean;
  /** The row shows the question "Remove from the band?" in place of its fields. */
  asking: boolean;
  onEdit: (row: number, patch: Partial<Player>, key: string) => void;
  onTrash: () => void;
  onRemove: () => void;
  onKeep: () => void;
  /** The width the row has to fit, when it is not the window's (the Bands pane). */
  fitWidth?: number;
}

export function PlayerRow({ row, player, editable, asking, onEdit, onTrash, onRemove, onKeep, fitWidth }: RowProps) {
  const window = useWindowDimensions().width;
  const width = fitWidth ?? window;
  const wide = width >= SIDE_BY_SIDE;
  const n = row + 1;
  if (asking) {
    return (
      <View style={[styles.player, row > 0 && styles.divided]} testID="player-row">
        <Text style={styles.question}>{`Remove from the band? This changes every song that uses it.`}</Text>
        <View style={styles.line}>
          <Button label="Remove" testID="player-remove-confirm" primary onPress={onRemove} disabled={!editable} />
          <Button label="Keep" testID="player-remove-keep" onPress={onKeep} />
        </View>
      </View>
    );
  }
  return (
    <View style={[styles.player, row > 0 && styles.divided]} testID="player-row">
      <View style={styles.line}>
        <TextField
          testID="instrument-input"
          boxStyle={styles.fill}
          style={width < SHORT_EXAMPLE ? styles.small : undefined}
          value={player.instrument}
          onChangeText={(instrument) => onEdit(row, { instrument }, stepKey.instrument(row))}
          placeholder={width < SHORT_EXAMPLE ? 'e.g. nylon guitar' : 'e.g. fingerpicked nylon guitar'}
          maxLength={INSTRUMENT_MAX}
          editable={editable}
          accessibilityLabel={`Instrument ${n}`}
        />
        <Pressable
          testID="instrument-remove"
          style={({ pressed }) => [styles.remove, pressed && soundStyles.pressed]}
          onPress={onTrash}
          disabled={!editable}
          accessibilityRole="button"
          accessibilityLabel={`Remove player ${n}`}
          hitSlop={4}
        >
          <TrashIcon color={color.muted} size={18} />
        </Pressable>
      </View>
      <View style={wide ? styles.line : styles.stack}>
        <TextField
          testID="player-qualities"
          boxStyle={wide ? styles.fill : undefined}
          style={styles.small}
          value={player.qualities ?? ''}
          onChangeText={(qualities) => onEdit(row, { qualities }, stepKey.qualities(row))}
          placeholder="Qualities, e.g. warm"
          maxLength={QUALITIES_MAX}
          editable={editable}
          accessibilityLabel={`Qualities of player ${n}`}
        />
        <TextField
          testID="player-name"
          boxStyle={wide ? styles.fill : undefined}
          style={styles.small}
          value={player.name ?? ''}
          onChangeText={(name) => onEdit(row, { name }, stepKey.playerName(row))}
          placeholder="Name (only for you)"
          maxLength={PLAYER_NAME_MAX}
          editable={editable}
          accessibilityLabel={`Name of player ${n}`}
        />
      </View>
    </View>
  );
}

interface ButtonProps {
  label: string;
  testID: string;
  onPress: () => void;
  disabled?: boolean;
  plus?: boolean;
  primary?: boolean;
}

export function Button({ label, testID, onPress, disabled, plus, primary }: ButtonProps) {
  return (
    <Pressable
      testID={testID}
      style={({ pressed }) => [styles.button, primary && styles.primary, disabled && styles.off, pressed && soundStyles.pressed]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
    >
      {plus ? <PlusIcon color={color.ink} size={16} /> : null}
      <Text style={[styles.buttonText, primary && styles.primaryText]}>{label}</Text>
    </Pressable>
  );
}

interface PickerProps {
  visible: boolean;
  bands: Band[];
  current: string | null;
  onPick: (bandId: string | null) => void;
  onClose: () => void;
}

/** Every saved band, and a last row that goes back to this song's own players. */
function BandPicker({ visible, bands, current, onPick, onClose }: PickerProps) {
  const insets = useSafeAreaInsets();
  const row = (id: string | null, title: string, sub: string | null) => (
    <Pressable
      key={id ?? ''}
      testID={id ? 'band-option' : 'band-own'}
      style={({ pressed }) => [styles.option, pressed && soundStyles.pressed]}
      onPress={() => onPick(id)}
      accessibilityRole="radio"
      accessibilityState={{ checked: current === id }}
      // react-native-web doesn't turn accessibilityState into aria-checked.
      aria-checked={current === id}
    >
      <View style={styles.headText}>
        <Text style={styles.bandName} numberOfLines={2}>
          {title}
        </Text>
        {sub ? <Text style={soundStyles.hint}>{sub}</Text> : null}
      </View>
      <View style={styles.tick}>{current === id ? <CheckIcon color={color.pink} size={22} /> : null}</View>
    </Pressable>
  );
  return (
    <Sheet visible={visible} onClose={onClose} maxHeight={0.8} closeLabel="Close" scrimTestID="band-picker-backdrop" style={styles.sheet}>
      <View style={[styles.sheetInner, { paddingBottom: 20 + insets.bottom }]} testID="band-picker">
        <View style={styles.grab} />
        <Text style={styles.sheetTitle} accessibilityRole="header">
          Choose a band
        </Text>
        <SheetScrollView contentContainerStyle={styles.options}>
          {sortBands(bands).map((b) => row(b.id, b.name, `${b.players.length} ${b.players.length === 1 ? 'player' : 'players'}`))}
          {row(null, "This song's own players", null)}
        </SheetScrollView>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12 },
  headText: { flex: 1, minWidth: 120 },
  headButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bandName: { fontSize: 17, fontWeight: '800', color: color.ink },
  player: { gap: 8, marginBottom: 12 },
  divided: { borderTopWidth: line.width, borderTopColor: line.color, paddingTop: 12 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stack: { gap: 8 },
  fill: { flex: 1 },
  // The second line's fields are smaller than the instrument, which leads.
  small: { fontSize: 14, paddingHorizontal: 10 },
  question: { fontSize: 15, lineHeight: 21, fontWeight: '700', color: color.ink },
  remove: { width: 44, height: 44, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  naming: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 10 },
  // The name field has its own line, so Save and Cancel stay together under it.
  nameBox: { flexBasis: '100%' },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: radius.control,
    borderWidth: line.width,
    borderColor: color.border,
  },
  buttonText: { fontSize: 14, fontWeight: '800', color: color.ink },
  primary: { backgroundColor: color.ink, borderColor: color.ink },
  primaryText: { color: color.onAccent },
  off: { opacity: 0.35 },
  sheet: { backgroundColor: color.card, borderTopLeftRadius: radius.hero, borderTopRightRadius: radius.hero },
  sheetInner: { paddingTop: 8, paddingHorizontal: 18, flexShrink: 1 },
  grab: { width: 44, height: 5, borderRadius: 3, backgroundColor: color.grab, alignSelf: 'center', marginBottom: 8 },
  sheetTitle: { fontSize: 20, fontWeight: '800', color: color.ink, marginBottom: 10, minHeight: 28 },
  options: { gap: 6 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radius.control,
    borderWidth: line.width,
    borderColor: color.border,
  },
  tick: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
});
