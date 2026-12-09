import { LIST_WIDTH, columnFor, layoutFor } from '../layout';

describe('layoutFor', () => {
  it('uses one pane below 700', () => {
    expect(layoutFor(320)).toBe('one');
    expect(layoutFor(699)).toBe('one');
  });
  it('uses the wide column from 700 to 999', () => {
    expect(layoutFor(700)).toBe('wide');
    expect(layoutFor(999)).toBe('wide');
  });
  it('uses two panes from 1000', () => {
    expect(layoutFor(1000)).toBe('split');
    expect(layoutFor(1366)).toBe('split');
  });
});

describe('columnFor', () => {
  it('keeps 560 on a phone and grows to 680', () => {
    expect(columnFor('one')).toBe(560);
    expect(columnFor('wide')).toBe(680);
    expect(columnFor('split')).toBe(680);
  });
  it('leaves the editor pane room for the column', () => {
    expect(1000 - LIST_WIDTH).toBeGreaterThanOrEqual(columnFor('split'));
  });
});
