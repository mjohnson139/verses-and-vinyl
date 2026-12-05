import { openAfterDelete } from '../pane';

describe('openAfterDelete', () => {
  it('empties the pane when the open song is deleted', () => {
    expect(openAfterDelete('a', 'a')).toBeNull();
  });
  it('keeps the open song when another is deleted', () => {
    expect(openAfterDelete('a', 'b')).toBe('a');
  });
  it('stays empty when nothing is open', () => {
    expect(openAfterDelete(null, 'b')).toBeNull();
  });
});
