import {
  enumMemberName,
  pascalCase,
  snakeCase,
  type DefaultValue,
  type FieldType,
  type ModelDef,
} from './schema.js';

export type GenTarget =
  | 'ts'
  | 'js'
  | 'py'
  | 'java'
  | 'cs'
  | 'go'
  | 'rs'
  | 'php'
  | 'sql'
  | 'c'
  | 'cpp';

export interface GenerateOptions {
  target: GenTarget;
  /** Optional variant: e.g. `zod` for `ts`, `dataclass` for `py`. */
  variant?: string;
}

const TARGET_ALIASES: Record<string, GenTarget> = {
  ts: 'ts',
  typescript: 'ts',
  js: 'js',
  javascript: 'js',
  py: 'py',
  python: 'py',
  java: 'java',
  cs: 'cs',
  csharp: 'cs',
  c_sharp: 'cs',
  'c#': 'cs',
  go: 'go',
  golang: 'go',
  rs: 'rs',
  rust: 'rs',
  php: 'php',
  sql: 'sql',
  postgres: 'sql',
  c: 'c',
  cpp: 'cpp',
  'c++': 'cpp',
};

export function resolveGenTarget(input: string): GenTarget | null {
  return TARGET_ALIASES[input.toLowerCase()] ?? null;
}

function enumName(model: string, field: string): string {
  return `${pascalCase(model)}${pascalCase(field)}`;
}

function formatDefaultLiteral(d: DefaultValue, lang: GenTarget): string {
  if (d.kind === 'null') {
    if (lang === 'py') return 'None';
    if (lang === 'rs') return 'None';
    if (lang === 'sql') return 'NULL';
    if (lang === 'cpp') return 'std::nullopt';
    return 'null';
  }
  if (d.kind === 'bool') {
    if (lang === 'py') return d.value ? 'True' : 'False';
    if (lang === 'sql') return d.value ? 'TRUE' : 'FALSE';
    return d.value ? 'true' : 'false';
  }
  if (d.kind === 'number') return String(d.value);
  if (d.kind === 'emptyArray') {
    if (lang === 'py') return '[]';
    if (lang === 'php') return '[]';
    return '[]';
  }
  if (lang === 'sql') return `'${d.value.replace(/'/g, "''")}'`;
  return JSON.stringify(d.value);
}

// --- TypeScript (+ optional zod variant) ---
function tsType(t: FieldType): string {
  if (t.kind === 'array') return `${tsType(t.element)}[]`;
  if (t.kind === 'enum') return t.values.map((v) => JSON.stringify(v)).join(' | ');
  if (t.kind === 'ref') return t.name;
  switch (t.name) {
    case 'int':
    case 'long':
    case 'num':
      return 'number';
    case 'bool':
      return 'boolean';
    case 'json':
      return 'unknown';
    default:
      return 'string';
  }
}

function zodType(t: FieldType): string {
  if (t.kind === 'array') return `z.array(${zodType(t.element)})`;
  if (t.kind === 'enum') return `z.enum([${t.values.map((v) => JSON.stringify(v)).join(', ')}])`;
  if (t.kind === 'ref') return `${t.name}Schema`;
  switch (t.name) {
    case 'int':
    case 'long':
      return 'z.number().int()';
    case 'num':
      return 'z.number()';
    case 'bool':
      return 'z.boolean()';
    case 'uuid':
      return 'z.string().uuid()';
    case 'json':
      return 'z.unknown()';
    default:
      return 'z.string()';
  }
}

function genTs(models: ModelDef[], variant?: string): string {
  if (variant === 'zod') {
    const blocks = models.map((m) => {
      const fields = m.fields.map((f) => {
        let z = zodType(f.type);
        if (f.defaultValue?.kind === 'null') z += '.nullable()';
        else if (f.optional) z += '.optional()';
        if (f.defaultValue && f.defaultValue.kind !== 'null') {
          z += `.default(${formatDefaultLiteral(f.defaultValue, 'ts')})`;
        }
        return `  ${f.name}: ${z},`;
      });
      return `export const ${m.name}Schema = z.object({\n${fields.join('\n')}\n});\nexport type ${m.name} = z.infer<typeof ${m.name}Schema>;`;
    });
    return `import { z } from 'zod';\n\n${blocks.join('\n\n')}`;
  }

  return models
    .map((m) => {
      const lines = m.fields.map((f) => {
        const opt = f.optional || f.defaultValue !== undefined ? '?' : '';
        const nullable = f.defaultValue?.kind === 'null' ? ' | null' : '';
        return `  ${f.name}${opt}: ${tsType(f.type)}${nullable};`;
      });
      return `export interface ${m.name} {\n${lines.join('\n')}\n}`;
    })
    .join('\n\n');
}

// --- JavaScript (JSDoc typedefs) ---
function genJs(models: ModelDef[]): string {
  return models
    .map((m) => {
      const lines = [`/**`, ` * @typedef {Object} ${m.name}`];
      for (const f of m.fields) {
        const t = tsType(f.type);
        const typeExpr = f.defaultValue?.kind === 'null' ? `${t}|null` : t;
        const prop = f.optional || f.defaultValue ? `[${f.name}]` : f.name;
        lines.push(` * @property {${typeExpr}} ${prop}`);
      }
      lines.push(` */`);
      return lines.join('\n');
    })
    .join('\n\n');
}

// --- Python (Pydantic BaseModel / dataclass) ---
function pyType(t: FieldType): string {
  if (t.kind === 'array') return `list[${pyType(t.element)}]`;
  if (t.kind === 'enum') return `Literal[${t.values.map((v) => JSON.stringify(v)).join(', ')}]`;
  if (t.kind === 'ref') return t.name;
  switch (t.name) {
    case 'int':
    case 'long':
      return 'int';
    case 'num':
      return 'float';
    case 'bool':
      return 'bool';
    case 'date':
      return 'date';
    case 'datetime':
      return 'datetime';
    case 'uuid':
      return 'UUID';
    case 'json':
      return 'Any';
    default:
      return 'str';
  }
}

function genPy(models: ModelDef[], variant?: string): string {
  const usesLiteral = models.some((m) => m.fields.some((f) => f.type.kind === 'enum' || (f.type.kind === 'array' && f.type.element.kind === 'enum')));
  const usesAny = models.some((m) => m.fields.some((f) => f.type.kind === 'primitive' && f.type.name === 'json'));
  const usesDate = models.some((m) => m.fields.some((f) => f.type.kind === 'primitive' && f.type.name === 'date'));
  const usesDatetime = models.some((m) => m.fields.some((f) => f.type.kind === 'primitive' && f.type.name === 'datetime'));
  const usesUuid = models.some((m) => m.fields.some((f) => f.type.kind === 'primitive' && f.type.name === 'uuid'));
  const usesEmptyArr = models.some((m) => m.fields.some((f) => f.defaultValue?.kind === 'emptyArray'));

  const imports: string[] = [];
  if (variant === 'dataclass') {
    imports.push(`from dataclasses import dataclass${usesEmptyArr ? ', field' : ''}`);
  } else {
    imports.push(`from pydantic import BaseModel${usesEmptyArr ? ', Field' : ''}`);
  }
  const typingParts = [usesAny ? 'Any' : '', usesLiteral ? 'Literal' : ''].filter(Boolean);
  if (typingParts.length > 0) imports.push(`from typing import ${typingParts.join(', ')}`);
  const dtParts = [usesDate ? 'date' : '', usesDatetime ? 'datetime' : ''].filter(Boolean);
  if (dtParts.length > 0) imports.push(`from datetime import ${dtParts.join(', ')}`);
  if (usesUuid) imports.push('from uuid import UUID');

  const blocks = models.map((m) => {
    const header = variant === 'dataclass' ? `@dataclass\nclass ${m.name}:` : `class ${m.name}(BaseModel):`;
    const ordered = [...m.fields].sort((a, b) => {
      const aHasDefault = a.optional || a.defaultValue !== undefined ? 1 : 0;
      const bHasDefault = b.optional || b.defaultValue !== undefined ? 1 : 0;
      return aHasDefault - bHasDefault;
    });
    const lines = ordered.map((f) => {
      const base = pyType(f.type);
      const t = f.optional ? `${base} | None` : base;
      const fname = snakeCase(f.name);
      if (f.defaultValue?.kind === 'emptyArray') {
        return variant === 'dataclass'
          ? `    ${fname}: ${t} = field(default_factory=list)`
          : `    ${fname}: ${t} = Field(default_factory=list)`;
      }
      if (f.defaultValue) {
        return `    ${fname}: ${t} = ${formatDefaultLiteral(f.defaultValue, 'py')}`;
      }
      if (f.optional) return `    ${fname}: ${t} = None`;
      return `    ${fname}: ${t}`;
    });
    return `${header}\n${lines.join('\n')}`;
  });

  return `${imports.join('\n')}\n\n${blocks.join('\n\n')}`;
}

// --- Java 21 (records + enums) ---
function javaType(t: FieldType, model: string, field: string): string {
  if (t.kind === 'array') return `List<${javaBoxedType(t.element, model, field)}>`;
  if (t.kind === 'enum') return enumName(model, field);
  if (t.kind === 'ref') return t.name;
  switch (t.name) {
    case 'int':
      return 'int';
    case 'long':
      return 'long';
    case 'num':
      return 'double';
    case 'bool':
      return 'boolean';
    case 'date':
      return 'LocalDate';
    case 'datetime':
      return 'Instant';
    case 'uuid':
      return 'UUID';
    case 'json':
      return 'Object';
    default:
      return 'String';
  }
}

function javaBoxedType(t: FieldType, model: string, field: string): string {
  const raw = javaType(t, model, field);
  if (raw === 'int') return 'Integer';
  if (raw === 'long') return 'Long';
  if (raw === 'double') return 'Double';
  if (raw === 'boolean') return 'Boolean';
  return raw;
}

function genJava(models: ModelDef[]): string {
  const parts: string[] = [];
  for (const m of models) {
    for (const f of m.fields) {
      const et = f.type.kind === 'enum' ? f.type : f.type.kind === 'array' && f.type.element.kind === 'enum' ? f.type.element : null;
      if (et) {
        const members = et.values.map((v) => enumMemberName(v).toUpperCase()).join(', ');
        parts.push(`public enum ${enumName(m.name, f.name)} { ${members} }`);
      }
    }
    const params = m.fields.map((f) => {
      const type = f.optional ? javaBoxedType(f.type, m.name, f.name) : javaType(f.type, m.name, f.name);
      return `    ${type} ${f.name}`;
    });
    parts.push(`public record ${m.name}(\n${params.join(',\n')}\n) {}`);
  }
  return parts.join('\n\n');
}

// --- C# (sealed records + enums) ---
function csType(t: FieldType, model: string, field: string): string {
  if (t.kind === 'array') return `List<${csType(t.element, model, field)}>`;
  if (t.kind === 'enum') return enumName(model, field);
  if (t.kind === 'ref') return t.name;
  switch (t.name) {
    case 'int':
      return 'int';
    case 'long':
      return 'long';
    case 'num':
      return 'decimal';
    case 'bool':
      return 'bool';
    case 'date':
      return 'DateOnly';
    case 'datetime':
      return 'DateTimeOffset';
    case 'uuid':
      return 'Guid';
    case 'json':
      return 'object';
    default:
      return 'string';
  }
}

function genCs(models: ModelDef[]): string {
  const parts: string[] = [];
  for (const m of models) {
    for (const f of m.fields) {
      const et = f.type.kind === 'enum' ? f.type : f.type.kind === 'array' && f.type.element.kind === 'enum' ? f.type.element : null;
      if (et) {
        const members = et.values.map((v) => enumMemberName(v)).join(', ');
        parts.push(`public enum ${enumName(m.name, f.name)} { ${members} }`);
      }
    }
    const params = m.fields.map((f) => {
      const base = csType(f.type, m.name, f.name);
      const t = f.optional ? `${base}?` : base;
      const pname = pascalCase(f.name);
      if (f.defaultValue && f.defaultValue.kind !== 'emptyArray') {
        const lit =
          f.type.kind === 'enum' && f.defaultValue.kind === 'string'
            ? `${enumName(m.name, f.name)}.${enumMemberName(f.defaultValue.value)}`
            : f.type.kind === 'primitive' && f.type.name === 'num' && f.defaultValue.kind === 'number'
              ? `${f.defaultValue.value}m`
              : formatDefaultLiteral(f.defaultValue, 'cs');
        return `    ${t} ${pname} = ${lit}`;
      }
      return f.optional ? `    ${t} ${pname} = null` : `    ${t} ${pname}`;
    });
    parts.push(`public sealed record ${m.name}(\n${params.join(',\n')}\n);`);
  }
  return parts.join('\n\n');
}

// --- Go (structs + json tags + typed enums) ---
function goType(t: FieldType, model: string, field: string): string {
  if (t.kind === 'array') return `[]${goType(t.element, model, field)}`;
  if (t.kind === 'enum') return enumName(model, field);
  if (t.kind === 'ref') return t.name;
  switch (t.name) {
    case 'int':
      return 'int';
    case 'long':
      return 'int64';
    case 'num':
      return 'float64';
    case 'bool':
      return 'bool';
    case 'date':
    case 'datetime':
      return 'time.Time';
    case 'json':
      return 'any';
    default:
      return 'string';
  }
}

function genGo(models: ModelDef[]): string {
  const parts: string[] = [];
  for (const m of models) {
    for (const f of m.fields) {
      const et = f.type.kind === 'enum' ? f.type : f.type.kind === 'array' && f.type.element.kind === 'enum' ? f.type.element : null;
      if (et) {
        const en = enumName(m.name, f.name);
        const consts = et.values.map((v) => `\t${en}${enumMemberName(v)} ${en} = ${JSON.stringify(v)}`);
        parts.push(`type ${en} string\n\nconst (\n${consts.join('\n')}\n)`);
      }
    }
    const lines = m.fields.map((f) => {
      const base = goType(f.type, m.name, f.name);
      const t = f.optional && f.type.kind !== 'array' ? `*${base}` : base;
      const tag = `\`json:"${f.name}${f.optional ? ',omitempty' : ''}"\``;
      return `\t${pascalCase(f.name)} ${t} ${tag}`;
    });
    parts.push(`type ${m.name} struct {\n${lines.join('\n')}\n}`);
  }
  return parts.join('\n\n');
}

// --- Rust (serde structs + enums) ---
function rsType(t: FieldType, model: string, field: string): string {
  if (t.kind === 'array') return `Vec<${rsType(t.element, model, field)}>`;
  if (t.kind === 'enum') return enumName(model, field);
  if (t.kind === 'ref') return t.name;
  switch (t.name) {
    case 'int':
      return 'i32';
    case 'long':
      return 'i64';
    case 'num':
      return 'f64';
    case 'bool':
      return 'bool';
    case 'json':
      return 'serde_json::Value';
    default:
      return 'String';
  }
}

function genRs(models: ModelDef[]): string {
  const parts: string[] = ['use serde::{Deserialize, Serialize};'];
  for (const m of models) {
    for (const f of m.fields) {
      const et = f.type.kind === 'enum' ? f.type : f.type.kind === 'array' && f.type.element.kind === 'enum' ? f.type.element : null;
      if (et) {
        const en = enumName(m.name, f.name);
        const vars = et.values.map((v) => `    #[serde(rename = ${JSON.stringify(v)})]\n    ${enumMemberName(v)},`);
        parts.push(`#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]\npub enum ${en} {\n${vars.join('\n')}\n}`);
      }
    }
    const fields = m.fields.map((f) => {
      const base = rsType(f.type, m.name, f.name);
      const t = f.optional ? `Option<${base}>` : base;
      return `    pub ${snakeCase(f.name)}: ${t},`;
    });
    parts.push(`#[derive(Debug, Clone, Serialize, Deserialize)]\npub struct ${m.name} {\n${fields.join('\n')}\n}`);
  }
  return parts.join('\n\n');
}

// --- PHP 8.2+ (readonly classes + backed enums) ---
function phpType(t: FieldType, model: string, field: string): string {
  if (t.kind === 'array') return 'array';
  if (t.kind === 'enum') return enumName(model, field);
  if (t.kind === 'ref') return t.name;
  switch (t.name) {
    case 'int':
    case 'long':
      return 'int';
    case 'num':
      return 'float';
    case 'bool':
      return 'bool';
    case 'date':
    case 'datetime':
      return '\\DateTimeImmutable';
    case 'json':
      return 'mixed';
    default:
      return 'string';
  }
}

function genPhp(models: ModelDef[]): string {
  const parts: string[] = ['<?php', 'declare(strict_types=1);'];
  for (const m of models) {
    for (const f of m.fields) {
      const et = f.type.kind === 'enum' ? f.type : f.type.kind === 'array' && f.type.element.kind === 'enum' ? f.type.element : null;
      if (et) {
        const en = enumName(m.name, f.name);
        const cases = et.values.map((v) => `    case ${enumMemberName(v)} = '${v.replace(/'/g, "\\'")}';`);
        parts.push(`enum ${en}: string\n{\n${cases.join('\n')}\n}`);
      }
    }
    const ordered = [...m.fields].sort((a, b) => {
      const aOpt = a.optional || a.defaultValue ? 1 : 0;
      const bOpt = b.optional || b.defaultValue ? 1 : 0;
      return aOpt - bOpt;
    });
    const params = ordered.map((f) => {
      const base = phpType(f.type, m.name, f.name);
      const t = f.optional && base !== 'mixed' ? `?${base}` : base;
      let def = '';
      if (f.defaultValue) {
        const lit =
          f.type.kind === 'enum' && f.defaultValue.kind === 'string'
            ? `${enumName(m.name, f.name)}::${enumMemberName(f.defaultValue.value)}`
            : formatDefaultLiteral(f.defaultValue, 'php');
        def = ` = ${lit}`;
      } else if (f.optional) {
        def = ' = null';
      }
      return `        public ${t} $${f.name}${def},`;
    });
    parts.push(`final readonly class ${m.name}\n{\n    public function __construct(\n${params.join('\n')}\n    ) {}\n}`);
  }
  return parts.join('\n\n');
}

// --- SQL (PostgreSQL DDL) ---
function sqlType(t: FieldType): string {
  if (t.kind === 'array') return `${sqlType(t.element)}[]`;
  if (t.kind === 'enum') return 'TEXT';
  if (t.kind === 'ref') return 'INTEGER';
  switch (t.name) {
    case 'int':
      return 'INTEGER';
    case 'long':
      return 'BIGINT';
    case 'num':
      return 'NUMERIC(12, 2)';
    case 'bool':
      return 'BOOLEAN';
    case 'date':
      return 'DATE';
    case 'datetime':
      return 'TIMESTAMPTZ';
    case 'uuid':
      return 'UUID';
    case 'json':
      return 'JSONB';
    default:
      return 'TEXT';
  }
}

function genSql(models: ModelDef[]): string {
  return models
    .map((m) => {
      const table = `${snakeCase(m.name)}s`;
      const cols = m.fields.map((f) => {
        const col = snakeCase(f.name);
        const parts = [`  ${col} ${sqlType(f.type)}`];
        if (col === 'id') parts.push('PRIMARY KEY');
        else if (!f.optional) parts.push('NOT NULL');
        if (f.defaultValue && f.defaultValue.kind !== 'emptyArray') {
          parts.push(`DEFAULT ${formatDefaultLiteral(f.defaultValue, 'sql')}`);
        }
        if (f.type.kind === 'enum') {
          const vals = f.type.values.map((v) => `'${v.replace(/'/g, "''")}'`).join(', ');
          parts.push(`CHECK (${col} IN (${vals}))`);
        }
        return parts.join(' ');
      });
      return `CREATE TABLE ${table} (\n${cols.join(',\n')}\n);`;
    })
    .join('\n\n');
}

// --- C (typedef struct + enum) ---
function cType(t: FieldType, model: string, field: string): { type: string; suffix: string } {
  if (t.kind === 'array') {
    const inner = cType(t.element, model, field);
    return { type: `${inner.type}*`, suffix: '' };
  }
  if (t.kind === 'enum') return { type: enumName(model, field), suffix: '' };
  if (t.kind === 'ref') return { type: t.name, suffix: '' };
  switch (t.name) {
    case 'int':
      return { type: 'int32_t', suffix: '' };
    case 'long':
      return { type: 'int64_t', suffix: '' };
    case 'num':
      return { type: 'double', suffix: '' };
    case 'bool':
      return { type: 'bool', suffix: '' };
    default:
      return { type: 'const char*', suffix: '' };
  }
}

function genC(models: ModelDef[]): string {
  const parts = ['#include <stdbool.h>', '#include <stdint.h>'];
  for (const m of models) {
    for (const f of m.fields) {
      if (f.type.kind === 'enum') {
        const en = enumName(m.name, f.name);
        const vals = f.type.values.map((v) => `  ${snakeCase(en).toUpperCase()}_${snakeCase(v).toUpperCase()}`).join(',\n');
        parts.push(`typedef enum {\n${vals}\n} ${en};`);
      }
    }
    const lines = m.fields.map((f) => {
      const ct = cType(f.type, m.name, f.name);
      return `  ${ct.type} ${snakeCase(f.name)}${ct.suffix};`;
    });
    parts.push(`typedef struct {\n${lines.join('\n')}\n} ${m.name};`);
  }
  return parts.join('\n\n');
}

// --- C++20 (struct + enum class) ---
function cppType(t: FieldType, model: string, field: string): string {
  if (t.kind === 'array') return `std::vector<${cppType(t.element, model, field)}>`;
  if (t.kind === 'enum') return enumName(model, field);
  if (t.kind === 'ref') return t.name;
  switch (t.name) {
    case 'int':
      return 'int32_t';
    case 'long':
      return 'int64_t';
    case 'num':
      return 'double';
    case 'bool':
      return 'bool';
    default:
      return 'std::string';
  }
}

function genCpp(models: ModelDef[]): string {
  const parts = ['#include <cstdint>', '#include <optional>', '#include <string>', '#include <vector>'];
  for (const m of models) {
    for (const f of m.fields) {
      const et = f.type.kind === 'enum' ? f.type : f.type.kind === 'array' && f.type.element.kind === 'enum' ? f.type.element : null;
      if (et) {
        const en = enumName(m.name, f.name);
        const vals = et.values.map((v) => enumMemberName(v)).join(', ');
        parts.push(`enum class ${en} { ${vals} };`);
      }
    }
    const lines = m.fields.map((f) => {
      const base = cppType(f.type, m.name, f.name);
      const t = f.optional ? `std::optional<${base}>` : base;
      let init = '';
      if (f.defaultValue && f.defaultValue.kind !== 'emptyArray') {
        const lit =
          f.type.kind === 'enum' && f.defaultValue.kind === 'string'
            ? `${enumName(m.name, f.name)}::${enumMemberName(f.defaultValue.value)}`
            : formatDefaultLiteral(f.defaultValue, 'cpp');
        init = ` = ${lit}`;
      } else if (f.optional) {
        init = ' = std::nullopt';
      }
      return `  ${t} ${snakeCase(f.name)}${init};`;
    });
    parts.push(`struct ${m.name} {\n${lines.join('\n')}\n};`);
  }
  return parts.join('\n\n');
}

export function generateModels(models: ModelDef[], options: GenerateOptions): string {
  switch (options.target) {
    case 'ts':
      return genTs(models, options.variant);
    case 'js':
      return genJs(models);
    case 'py':
      return genPy(models, options.variant);
    case 'java':
      return genJava(models);
    case 'cs':
      return genCs(models);
    case 'go':
      return genGo(models);
    case 'rs':
      return genRs(models);
    case 'php':
      return genPhp(models);
    case 'sql':
      return genSql(models);
    case 'c':
      return genC(models);
    case 'cpp':
      return genCpp(models);
  }
}
