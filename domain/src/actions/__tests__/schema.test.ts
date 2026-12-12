import { checkSchema, type JsonSchema } from '../schema';

const ok = (s: JsonSchema, v: unknown) => expect(checkSchema(s, v)).toBeNull();
const bad = (s: JsonSchema, v: unknown, re?: RegExp) => {
  const r = checkSchema(s, v);
  expect(r).not.toBeNull();
  if (re) expect(r).toMatch(re);
};

describe('checkSchema', () => {
  it('type: each type, and a list of types', () => {
    ok({ type: 'string' }, 'a');
    bad({ type: 'string' }, 1);
    ok({ type: 'number' }, 1.5);
    bad({ type: 'number' }, NaN);
    bad({ type: 'number' }, Infinity);
    ok({ type: 'integer' }, 3);
    bad({ type: 'integer' }, 3.5);
    ok({ type: 'boolean' }, false);
    bad({ type: 'boolean' }, 0);
    ok({ type: 'null' }, null);
    bad({ type: 'null' }, undefined);
    ok({ type: 'object' }, {});
    bad({ type: 'object' }, []);
    bad({ type: 'object' }, null);
    ok({ type: 'array' }, []);
    bad({ type: 'array' }, {});
    ok({ type: ['integer', 'null'] }, null);
    ok({ type: ['integer', 'null'] }, 4);
    bad({ type: ['integer', 'null'] }, 'x');
  });

  it('names the path in the reason', () => {
    const s: JsonSchema = { type: 'object', properties: { songId: { type: 'string' }, list: { type: 'array', items: { type: 'integer' } } } };
    expect(checkSchema(s, { songId: 3 })).toBe('songId: must be a string.');
    expect(checkSchema(s, { list: [1, 'x'] })).toBe('list[1]: must be an integer.');
    expect(checkSchema(s, 'x')).toBe('input: must be an object.');
  });

  it('properties and required', () => {
    const s: JsonSchema = { type: 'object', properties: { a: { type: 'string' } }, required: ['a'] };
    ok(s, { a: 'x' });
    bad(s, {}, /a: is required/);
    bad(s, { a: 1 });
    ok({ type: 'object', properties: { a: { type: 'string' } } }, { b: 1 });
  });

  it('additionalProperties: false, including a __proto__ key', () => {
    const s: JsonSchema = { type: 'object', properties: { a: { type: 'string' } }, additionalProperties: false };
    ok(s, { a: 'x' });
    bad(s, { a: 'x', b: 1 }, /b: is not a known field/);
    bad(s, JSON.parse('{"__proto__": {"a": "x"}}'));
    bad({ type: 'object', required: ['a'] }, JSON.parse('{"__proto__": 1}'), /required/);
  });

  it('enum', () => {
    const s: JsonSchema = { enum: ['a', 1, null] };
    ok(s, 'a');
    ok(s, 1);
    ok(s, null);
    bad(s, 'b', /one of/);
    bad(s, [], /one of/);
  });

  it('minimum and maximum', () => {
    const s: JsonSchema = { type: 'integer', minimum: 2, maximum: 4 };
    ok(s, 2);
    ok(s, 4);
    bad(s, 1, /at least 2/);
    bad(s, 5, /at most 4/);
  });

  it('minLength and maxLength count code points', () => {
    const s: JsonSchema = { type: 'string', minLength: 2, maxLength: 3 };
    ok(s, 'ab');
    ok(s, '🎵🎵🎵');
    bad(s, 'a');
    bad(s, '🎵🎵🎵🎵');
    bad(s, 'x'.repeat(100000));
  });

  it('items, minItems and maxItems', () => {
    const s: JsonSchema = { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 2 };
    ok(s, ['a']);
    bad(s, []);
    bad(s, ['a', 'b', 'c']);
    bad(s, [1]);
  });

  it('description changes nothing', () => {
    ok({ type: 'string', description: 'x' }, 'a');
  });

  it('never throws on odd values', () => {
    const s: JsonSchema = { type: 'object', properties: { a: { type: 'array', items: { type: 'object', additionalProperties: false } } }, additionalProperties: false };
    for (const v of [undefined, null, 1, 'x', [], [[]], { a: [null] }, { a: [{ x: {} }] }, Object.create(null), () => 1, Symbol('s')]) {
      expect(() => checkSchema(s, v)).not.toThrow();
    }
  });
});
