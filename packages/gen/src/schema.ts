export type FieldType =
  | { kind: 'primitive'; name: 'int' | 'long' | 'num' | 'str' | 'bool' | 'date' | 'datetime' | 'uuid' | 'json' }
  | { kind: 'enum'; values: string[] }
  | { kind: 'ref'; name: string }
  | { kind: 'array'; element: FieldType };

export type DefaultValue =
  | { kind: 'null' }
  | { kind: 'bool'; value: boolean }
  | { kind: 'number'; value: number }
  | { kind: 'string'; value: string }
  | { kind: 'emptyArray' };

export interface ModelField {
  name: string;
  type: FieldType;
  optional: boolean;
  defaultValue?: DefaultValue;
}

export interface ModelDef {
  name: string;
  fields: ModelField[];
}

const PRIMITIVE_MAP: Record<string, Extract<FieldType, { kind: 'primitive' }>['name']> = {
  int: 'int',
  integer: 'int',
  long: 'long',
  int64: 'long',
  num: 'num',
  number: 'num',
  float: 'num',
  double: 'num',
  decimal: 'num',
  str: 'str',
  string: 'str',
  bool: 'bool',
  boolean: 'bool',
  date: 'date',
  datetime: 'datetime',
  timestamp: 'datetime',
  uuid: 'uuid',
  json: 'json',
  any: 'json',
};

function parseFieldType(raw: string): FieldType {
  let s = raw.trim();
  if (!s) throw new Error('Empty field type in TKX model spec');

  if (s.endsWith('[]')) {
    return { kind: 'array', element: parseFieldType(s.slice(0, -2)) };
  }

  // String literal union: "Paid"|"Pending" or 'Paid'|'Pending'
  if (s.includes('|')) {
    const parts = s.split('|').map((p) => p.trim());
    const values = parts.map((p) => {
      if ((p.startsWith('"') && p.endsWith('"')) || (p.startsWith("'") && p.endsWith("'"))) {
        return p.slice(1, -1);
      }
      throw new Error(`Enum values must be quoted strings (got "${p}")`);
    });
    if (values.length === 0) throw new Error(`Empty enum union "${s}"`);
    return { kind: 'enum', values };
  }

  const lower = s.toLowerCase();
  if (PRIMITIVE_MAP[lower]) {
    return { kind: 'primitive', name: PRIMITIVE_MAP[lower] };
  }

  if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(s)) {
    return { kind: 'ref', name: s };
  }

  throw new Error(`Invalid TKX field type: "${s}"`);
}

function parseDefault(raw: string): DefaultValue {
  const s = raw.trim();
  if (s === 'null') return { kind: 'null' };
  if (s === 'true') return { kind: 'bool', value: true };
  if (s === 'false') return { kind: 'bool', value: false };
  if (s === '[]') return { kind: 'emptyArray' };
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(s)) {
    return { kind: 'number', value: Number(s) };
  }
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return { kind: 'string', value: s.slice(1, -1) };
  }
  throw new Error(`Invalid TKX default value: "${s}"`);
}

/** Splits a string on top-level separator chars, respecting quotes and braces. */
function splitTopLevel(input: string, sep: string): string[] {
  const out: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let escape = false;
  let depth = 0;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      current += ch;
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '{' || ch === '[') depth++;
    else if (ch === '}' || ch === ']') depth = Math.max(0, depth - 1);

    if (depth === 0 && ch === sep) {
      if (current.trim()) out.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim()) out.push(current.trim());
  return out;
}

/**
 * Parses one or more compact TKX model specs, e.g.:
 * `Order{id:int!,client:str!,amt:num!,status:"Paid"|"Pending"="Pending",note:str?}`
 */
export function parseModelSpec(input: string): ModelDef[] {
  const cleaned = input
    .split(/\r?\n/)
    .map((line) => line.replace(/\/\/.*$/, '').trim())
    .filter(Boolean)
    .join('\n');

  const models: ModelDef[] = [];
  const modelRe = /([A-Za-z_][A-Za-z0-9_]*)\s*\{([^}]*)\}/g;
  let match: RegExpExecArray | null;
  let foundAny = false;

  while ((match = modelRe.exec(cleaned)) !== null) {
    foundAny = true;
    const name = match[1];
    const body = match[2].trim();
    const rawFields = body ? splitTopLevel(body, ',') : [];
    const fields: ModelField[] = rawFields.map((raw) => {
      const colon = raw.indexOf(':');
      if (colon === -1) {
        throw new Error(`Invalid field "${raw}" in model ${name} (expected name:type)`);
      }
      const fieldName = raw.slice(0, colon).trim();
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(fieldName)) {
        throw new Error(`Invalid field name "${fieldName}" in model ${name}`);
      }
      let rhs = raw.slice(colon + 1).trim();

      // Extract optional `=default` outside quotes.
      let defaultValue: DefaultValue | undefined;
      let eqIdx = -1;
      let quote: '"' | "'" | null = null;
      for (let i = 0; i < rhs.length; i++) {
        const ch = rhs[i];
        if (quote) {
          if (ch === quote && rhs[i - 1] !== '\\') quote = null;
          continue;
        }
        if (ch === '"' || ch === "'") quote = ch;
        else if (ch === '=') {
          eqIdx = i;
          break;
        }
      }
      if (eqIdx !== -1) {
        defaultValue = parseDefault(rhs.slice(eqIdx + 1));
        rhs = rhs.slice(0, eqIdx).trim();
      }

      let optional = false;
      if (rhs.endsWith('?')) {
        optional = true;
        rhs = rhs.slice(0, -1).trim();
      } else if (rhs.endsWith('!')) {
        optional = false;
        rhs = rhs.slice(0, -1).trim();
      }

      if (defaultValue?.kind === 'null') optional = true;

      return {
        name: fieldName,
        type: parseFieldType(rhs),
        optional,
        defaultValue,
      };
    });

    models.push({ name, fields });
  }

  if (!foundAny) {
    throw new Error('No model definition found. Example: Order{id:int!,client:str!,amt:num!}');
  }

  return models;
}

export function pascalCase(s: string): string {
  return s
    .replace(/[^A-Za-z0-9]+(.)/g, (_, c: string) => c.toUpperCase())
    .replace(/^[a-z]/, (c) => c.toUpperCase());
}

export function camelCase(s: string): string {
  const p = pascalCase(s);
  return p.charAt(0).toLowerCase() + p.slice(1);
}

export function snakeCase(s: string): string {
  return s
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .toLowerCase();
}

export function enumMemberName(val: string): string {
  const cleaned = val.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  if (!cleaned) return 'Value';
  return /^[0-9]/.test(cleaned) ? `_${cleaned}` : pascalCase(cleaned.toLowerCase());
}
