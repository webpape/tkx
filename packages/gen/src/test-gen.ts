import { camelCase, pascalCase, snakeCase } from './schema.js';

export type TestGenTarget = 'ts' | 'js' | 'py' | 'go' | 'java' | 'cs' | 'rs' | 'php' | 'c' | 'cpp';

export interface TestParam {
  name: string;
  type: string;
}

export interface TestCase {
  label?: string;
  args: unknown[];
  expected: unknown;
}

export interface TestSuiteDef {
  fnName: string;
  params: TestParam[];
  returnType: string;
  cases: TestCase[];
}

function parseValueToken(raw: string): unknown {
  const s = raw.trim();
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === 'null' || s === 'None' || s === 'nil') return null;
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(s)) return Number(s);
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith('[') && s.endsWith(']')) || (s.startsWith('{') && s.endsWith('}'))) {
    try {
      return JSON.parse(s);
    } catch {
      return s.slice(1, -1);
    }
  }
  if (s.startsWith("'") && s.endsWith("'")) {
    return s.slice(1, -1);
  }
  return s;
}

function splitArgs(raw: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quote: '"' | "'" | null = null;
  let escape = false;
  let depth = 0;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (quote) {
      cur += ch;
      if (escape) escape = false;
      else if (ch === '\\') escape = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === '[' || ch === '{' || ch === '(') depth++;
    else if (ch === ']' || ch === '}' || ch === ')') depth = Math.max(0, depth - 1);

    if (depth === 0 && ch === ',') {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/**
 * Parses a compact TKX test spec:
 * ```
 * add(a:int, b:int)->int
 * 1, 2 => 3
 * neg | -5, 5 => 0
 * ```
 */
export function parseTestSpec(input: string): TestSuiteDef[] {
  const lines = input.split(/\r?\n/);
  const suites: TestSuiteDef[] = [];
  let current: TestSuiteDef | null = null;
  const headerRe = /^([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)\s*(?:->|:)\s*([A-Za-z0-9_[\]|?<>]+)\s*$/;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('//') || line.startsWith('#')) continue;

    const hm = headerRe.exec(line);
    if (hm) {
      const fnName = hm[1];
      const rawParams = hm[2].trim();
      const params: TestParam[] = rawParams
        ? splitArgs(rawParams).map((p, idx) => {
            const c = p.indexOf(':');
            if (c === -1) return { name: p.trim() || `arg${idx}`, type: 'any' };
            return { name: p.slice(0, c).trim(), type: p.slice(c + 1).trim() };
          })
        : [];
      current = { fnName, params, returnType: hm[3].trim(), cases: [] };
      suites.push(current);
      continue;
    }

    const arrow = line.indexOf('=>');
    if (arrow === -1) {
      throw new Error(`Invalid TKX test line "${line}" (expected "args => expected" or header "fn(a:int)->int")`);
    }
    if (!current) {
      throw new Error(`Test case "${line}" appeared before a header like "add(a:int,b:int)->int"`);
    }

    let lhs = line.slice(0, arrow).trim();
    const rhs = line.slice(arrow + 2).trim();
    let label: string | undefined;

    // Optional label prefix: `label | arg1, arg2 => expected`
    const pipeIdx = lhs.indexOf('|');
    if (pipeIdx !== -1 && !lhs.slice(0, pipeIdx).includes('"')) {
      label = lhs.slice(0, pipeIdx).trim();
      lhs = lhs.slice(pipeIdx + 1).trim();
    }

    const args = lhs ? splitArgs(lhs).map(parseValueToken) : [];
    current.cases.push({ label, args, expected: parseValueToken(rhs) });
  }

  if (suites.length === 0) {
    throw new Error('No test suite header found. Example:\nadd(a:int, b:int)->int\n1, 2 => 3');
  }
  return suites;
}

function litJs(v: unknown): string {
  return JSON.stringify(v);
}

function litPy(v: unknown): string {
  if (v === null) return 'None';
  if (typeof v === 'boolean') return v ? 'True' : 'False';
  if (Array.isArray(v)) return `[${v.map(litPy).join(', ')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.entries(v).map(([k, val]) => `${JSON.stringify(k)}: ${litPy(val)}`).join(', ')}}`;
  }
  return JSON.stringify(v);
}

function litGo(v: unknown): string {
  if (v === null) return 'nil';
  if (typeof v === 'boolean' || typeof v === 'number' || typeof v === 'string') return JSON.stringify(v);
  return JSON.stringify(v);
}

function goTypeName(t: string): string {
  switch (t.toLowerCase()) {
    case 'int':
      return 'int';
    case 'long':
      return 'int64';
    case 'num':
    case 'float':
      return 'float64';
    case 'bool':
      return 'bool';
    case 'str':
    case 'string':
      return 'string';
    default:
      return 'any';
  }
}

function javaTypeName(t: string): string {
  switch (t.toLowerCase()) {
    case 'int':
      return 'int';
    case 'long':
      return 'long';
    case 'num':
    case 'float':
      return 'double';
    case 'bool':
      return 'boolean';
    case 'str':
    case 'string':
      return 'String';
    default:
      return 'Object';
  }
}

function csTypeName(t: string): string {
  switch (t.toLowerCase()) {
    case 'int':
      return 'int';
    case 'long':
      return 'long';
    case 'num':
    case 'float':
      return 'double';
    case 'bool':
      return 'bool';
    case 'str':
    case 'string':
      return 'string';
    default:
      return 'object';
  }
}

function cTypeName(t: string): string {
  switch (t.toLowerCase()) {
    case 'int':
      return 'int';
    case 'long':
      return 'long long';
    case 'num':
    case 'float':
      return 'double';
    case 'bool':
      return 'bool';
    case 'str':
    case 'string':
      return 'const char*';
    default:
      return 'void*';
  }
}

function generateSuite(suite: TestSuiteDef, target: TestGenTarget): string {
  const paramNames = suite.params.map((p) => p.name);
  const callArgs = paramNames.join(', ');

  if (target === 'ts' || target === 'js') {
    const rows = suite.cases.map((c, idx) => {
      const label = c.label ?? `case ${idx + 1}`;
      return `  [${JSON.stringify(label)}, ${c.args.map(litJs).join(', ')}, ${litJs(c.expected)}],`;
    });
    return `import { describe, it, expect } from 'vitest';

describe('${suite.fnName}', () => {
  it.each([
${rows.join('\n')}
  ])('%s', (_name, ${callArgs}, expected) => {
    expect(${suite.fnName}(${callArgs})).toEqual(expected);
  });
});`;
  }

  if (target === 'py') {
    const fn = snakeCase(suite.fnName);
    const argNames = [...paramNames.map(snakeCase), 'expected'].join(', ');
    const rows = suite.cases.map(
      (c) => `    (${[...c.args, c.expected].map(litPy).join(', ')}),`
    );
    return `import pytest

@pytest.mark.parametrize("${argNames}", [
${rows.join('\n')}
])
def test_${fn}(${argNames}):
    assert ${fn}(${paramNames.map(snakeCase).join(', ')}) == expected`;
  }

  if (target === 'go') {
    const fn = pascalCase(suite.fnName);
    const fields = [
      '\t\tname string',
      ...suite.params.map((p) => `\t\t${camelCase(p.name)} ${goTypeName(p.type)}`),
      `\t\twant ${goTypeName(suite.returnType)}`,
    ];
    const rows = suite.cases.map((c, idx) => {
      const name = c.label ?? `case_${idx + 1}`;
      const pairs = [
        `name: ${JSON.stringify(name)}`,
        ...suite.params.map((p, i) => `${camelCase(p.name)}: ${litGo(c.args[i])}`),
        `want: ${litGo(c.expected)}`,
      ];
      return `\t\t{${pairs.join(', ')}},`;
    });
    const call = suite.params.map((p) => `tc.${camelCase(p.name)}`).join(', ');
    return `func Test${fn}(t *testing.T) {
\ttests := []struct {
${fields.join('\n')}
\t}{
${rows.join('\n')}
\t}
\tfor _, tc := range tests {
\t\tt.Run(tc.name, func(t *testing.T) {
\t\t\tgot := ${suite.fnName}(${call})
\t\t\tif got != tc.want {
\t\t\t\tt.Fatalf("got %v, want %v", got, tc.want)
\t\t\t}
\t\t})
\t}
}`;
  }

  if (target === 'php') {
    const fn = pascalCase(suite.fnName);
    const params = suite.params.map((p) => `$${p.name}`).join(', ');
    const rows = suite.cases.map((c, idx) => {
      const key = JSON.stringify(c.label ?? `case_${idx + 1}`);
      return `            ${key} => [${[...c.args, c.expected].map(litJs).join(', ')}],`;
    });
    return `public static function ${camelCase(suite.fnName)}Provider(): array
{
    return [
${rows.join('\n')}
    ];
}

#[DataProvider('${camelCase(suite.fnName)}Provider')]
public function test${fn}(${params}, $expected): void
{
    $this->assertSame($expected, ${suite.fnName}(${params}));
}`;
  }

  if (target === 'java') {
    const fn = pascalCase(suite.fnName);
    const params = [...suite.params.map((p) => `${javaTypeName(p.type)} ${p.name}`), `${javaTypeName(suite.returnType)} expected`].join(', ');
    const rows = suite.cases.map(
      (c) => `        Arguments.of(${[...c.args, c.expected].map(litJs).join(', ')})`
    );
    return `@ParameterizedTest
@MethodSource("${camelCase(suite.fnName)}Cases")
void test${fn}(${params}) {
    assertEquals(expected, ${suite.fnName}(${callArgs}));
}

static Stream<Arguments> ${camelCase(suite.fnName)}Cases() {
    return Stream.of(
${rows.join(',\n')}
    );
}`;
  }

  if (target === 'cs') {
    const fn = pascalCase(suite.fnName);
    const params = [...suite.params.map((p) => `${csTypeName(p.type)} ${p.name}`), `${csTypeName(suite.returnType)} expected`].join(', ');
    const attrs = suite.cases.map(
      (c) => `[InlineData(${[...c.args, c.expected].map(litJs).join(', ')})]`
    );
    return `[Theory]
${attrs.join('\n')}
public void ${fn}_ReturnsExpected(${params})
{
    Assert.Equal(expected, ${suite.fnName}(${callArgs}));
}`;
  }

  if (target === 'rs') {
    const fn = snakeCase(suite.fnName);
    const rows = suite.cases.map((c) => `        (${[...c.args, c.expected].map(litJs).join(', ')}),`);
    return `#[test]
fn test_${fn}() {
    let cases = [
${rows.join('\n')}
    ];
    for (${paramNames.map(snakeCase).join(', ')}, expected) in cases {
        assert_eq!(${fn}(${paramNames.map(snakeCase).join(', ')}), expected);
    }
}`;
  }

  if (target === 'c' || target === 'cpp') {
    const asserts = suite.cases.map((c) => {
      const isStr = typeof c.expected === 'string' && target === 'c';
      const args = c.args.map(litJs).join(', ');
      return isStr
        ? `  assert(strcmp(${suite.fnName}(${args}), ${litJs(c.expected)}) == 0);`
        : `  assert(${suite.fnName}(${args}) == ${litJs(c.expected)});`;
    });
    const note = suite.params.map((p) => `${cTypeName(p.type)} ${p.name}`).join(', ');
    return `// ${suite.fnName}(${note})
void test_${snakeCase(suite.fnName)}(void) {
${asserts.join('\n')}
}`;
  }

  throw new Error(`Unsupported test target: ${target}`);
}

export function genTestsFromSpec(spec: string, target: TestGenTarget): { suites: TestSuiteDef[]; code: string } {
  const suites = parseTestSpec(spec);
  const code = suites.map((s) => generateSuite(s, target)).join('\n\n');
  return { suites, code };
}
