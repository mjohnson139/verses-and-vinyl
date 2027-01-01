import { CATALOG, actionByName, catalogTools, checkSchema } from '..';

/** Epic #137 R2: the tool list covers the catalog, and every example passes its own schema. */
describe('catalog', () => {
  it('makes one tool for each action', () => {
    expect(catalogTools()).toHaveLength(CATALOG.length);
    expect(CATALOG).toHaveLength(38);
  });

  it('has unique names that the model API accepts', () => {
    const names = CATALOG.map((a) => a.name);
    expect(new Set(names).size).toBe(names.length);
    for (const n of names) expect(n).toMatch(/^[a-zA-Z0-9_-]{1,64}$/);
  });

  it.each(CATALOG.map((a) => [a.name, a] as const))('%s: schema, description and examples', (_name, a) => {
    expect(a.input.type).toBe('object');
    expect(a.input.additionalProperties).toBe(false);
    expect(a.description.length).toBeGreaterThan(0);
    expect(a.description.length).toBeLessThanOrEqual(200);
    expect(a.examples.length).toBeGreaterThanOrEqual(1);
    expect(a.examples.length).toBeLessThanOrEqual(3);
    for (const ex of a.examples) expect(checkSchema(a.input, ex)).toBeNull();
  });

  it('gives the same name, description and schema in the tool list', () => {
    for (const t of catalogTools()) {
      const a = actionByName(t.name)!;
      expect(t).toEqual({ name: a.name, description: a.description, input_schema: a.input });
    }
  });

  it('covers every domain edit the app calls', () => {
    const covered: Record<string, string> = {
      createSong: 'newSong', readSongText: 'importSong', setSongInfo: 'setSongInfo', setSectionChart: 'setBars', setStartTime: 'setStartTime', editLineText: 'setLineText', splitLineAt: 'splitLine', joinWithPrevious: 'joinLine', moveOccurrence: 'moveSection',
      deleteOccurrence: 'removeSection', makeUnique: 'unlinkSection', addSection: 'addSection', repeatChorus: 'repeatChorus', setKey: 'setKey',
      typeBpm: 'setTempo', setBpm: 'setTempo', setSound: 'setSound', setInstrumental: 'setInstrumental', placeChord: 'placeChord',
      changeChordSymbol: 'changeChord', removeChord: 'removeChord', nudgeChord: 'nudgeChord', createAlbum: 'createAlbum', renameAlbum: 'renameAlbum',
      setAlbumColor: 'setAlbumColor', addToAlbum: 'addToAlbum', addAllToAlbum: 'addToAlbum', removeFromAlbum: 'removeFromAlbum', moveTrack: 'moveTrack',
      deleteAlbum: 'deleteAlbum', createBand: 'createBand', renameBand: 'renameBand', setBandPlayers: 'setBandPlayers', deleteBand: 'deleteBand',
    };
    for (const [fn, action] of Object.entries(covered)) expect(actionByName(action), `${fn} -> ${action}`).toBeDefined();
  });

  it('marks the delete actions as destructive', () => {
    expect(CATALOG.filter((a) => a.destructive).map((a) => a.name)).toEqual(['deleteSong', 'removeSection', 'deleteAlbum', 'deleteBand']);
  });
});
