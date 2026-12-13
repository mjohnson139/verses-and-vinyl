/**
 * The small part of JSON Schema that the action catalog uses, and a checker
 * for it. The checker never throws: any value, however odd, gets a reason or null.
 */
export type JsonType = 'string' | 'number' | 'integer' | 'boolean' | 'object' | 'array' | 'null';

export interface JsonSchema {
  type?: JsonType | JsonType[];
  description?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  additionalProperties?: false;
  enum?: (string | number | boolean | null)[];
  minimum?: number;
  maximum?: number;
  /** Counted in code points. */
  minLength?: number;
  maxLength?: number;
  items?: JsonSchema;
  minItems?: number;
  maxItems?: number;
}

const hasOwn = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

function isType(type: JsonType, v: unknown): boolean {
  switch (type) {
    case 'string': return typeof v === 'string';
    case 'number': return typeof v === 'number' && Number.isFinite(v);
    case 'integer': return typeof v === 'number' && Number.isInteger(v);
    case 'boolean': return typeof v === 'boolean';
    case 'null': return v === null;
    case 'array': return Array.isArray(v);
    case 'object': return typeof v === 'object' && v !== null && !Array.isArray(v);
  }
}

const label = (path: string) => path || 'input';
const article = (t: JsonType) => (t === 'object' || t === 'array' || t === 'integer' ? 'an' : t === 'null' ? '' : 'a');

function typeReason(path: string, types: JsonType[]): string {
  const names = types.map((t) => (t === 'null' ? 'null' : `${article(t)} ${t}`));
  return `${label(path)}: must be ${names.join(' or ')}.`;
}

/** Null when `value` fits `schema`, else a short reason that names the path (`songId: must be a string.`). */
export function checkSchema(schema: JsonSchema, value: unknown, path = ''): string | null {
  const types = schema.type === undefined ? [] : Array.isArray(schema.type) ? schema.type : [schema.type];
  if (types.length && !types.some((t) => isType(t, value))) return typeReason(path, types);
  if (schema.enum && !schema.enum.includes(value as never)) {
    return `${label(path)}: must be one of ${schema.enum.map((e) => JSON.stringify(e)).join(', ')}.`;
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) return `${label(path)}: must be at least ${schema.minimum}.`;
    if (schema.maximum !== undefined && value > schema.maximum) return `${label(path)}: must be at most ${schema.maximum}.`;
  }
  if (typeof value === 'string') return checkString(schema, value, path);
  if (Array.isArray(value)) return checkArray(schema, value, path);
  if (typeof value === 'object' && value !== null) return checkObject(schema, value as Record<string, unknown>, path);
  return null;
}

function checkString(schema: JsonSchema, value: string, path: string): string | null {
  const { minLength, maxLength } = schema;
  // Count only as far as needed, so a huge string costs little.
  const limit = maxLength === undefined ? Infinity : maxLength + 1;
  let n = 0;
  const chars = value[Symbol.iterator]();
  while (n < limit && !chars.next().done) n++;
  if (minLength !== undefined && n < minLength) return `${label(path)}: must have at least ${minLength} characters.`;
  if (maxLength !== undefined && n > maxLength) return `${label(path)}: must have at most ${maxLength} characters.`;
  return null;
}

function checkArray(schema: JsonSchema, value: unknown[], path: string): string | null {
  if (schema.minItems !== undefined && value.length < schema.minItems) return `${label(path)}: must have at least ${schema.minItems} items.`;
  if (schema.maxItems !== undefined && value.length > schema.maxItems) return `${label(path)}: must have at most ${schema.maxItems} items.`;
  if (!schema.items) return null;
  for (let i = 0; i < value.length; i++) {
    const bad = checkSchema(schema.items, value[i], `${path}[${i}]`);
    if (bad) return bad;
  }
  return null;
}

function checkObject(schema: JsonSchema, value: Record<string, unknown>, path: string): string | null {
  const sub = (k: string) => (path ? `${path}.${k}` : k);
  for (const k of schema.required ?? []) {
    if (!hasOwn(value, k)) return `${sub(k)}: is required.`;
  }
  if (schema.additionalProperties === false) {
    for (const k of Object.keys(value)) {
      if (!schema.properties || !hasOwn(schema.properties, k)) return `${sub(k)}: is not a known field.`;
    }
  }
  for (const [k, s] of Object.entries(schema.properties ?? {})) {
    if (!hasOwn(value, k)) continue;
    const bad = checkSchema(s, value[k], sub(k));
    if (bad) return bad;
  }
  return null;
}
