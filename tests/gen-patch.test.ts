import { describe, it, expect } from 'vitest';
import { genFromSpec, parseModelSpec, type GenTarget } from '@tkx/gen';
import { patchSymbol } from '@tkx/ast';
import { countTokens } from '@tkx/core';

const ORDER_SPEC =
  'Order{id:int!,client:str!,amt:num!,status:"Paid"|"Pending"|"Refunded"="Pending",tags:str[]=[],note:str?=null}';

describe('tkx gen model across 11 languages', () => {
  it('parses fields, enums, arrays, optionality, and defaults', () => {
    const models = parseModelSpec(`
      // Comment line
      ${ORDER_SPEC}
      OrderItem{sku:str!,qty:int!,order:Order}
    `);
    expect(models).toHaveLength(2);
    expect(models[0].name).toBe('Order');
    expect(models[0].fields).toHaveLength(6);
    expect(models[0].fields[3].type).toEqual({
      kind: 'enum',
      values: ['Paid', 'Pending', 'Refunded'],
    });
    expect(models[0].fields[3].defaultValue).toEqual({ kind: 'string', value: 'Pending' });
    expect(models[0].fields[5].optional).toBe(true);
    expect(models[1].fields[2].type).toEqual({ kind: 'ref', name: 'Order' });
  });

  const EXPECTATIONS: Array<{ target: GenTarget; variant?: string; contains: string[] }> = [
    { target: 'ts', contains: ['export interface Order', '"Paid" | "Pending" | "Refunded"', 'note?: string | null;'] },
    { target: 'ts', variant: 'zod', contains: ['OrderSchema = z.object', 'z.enum(["Paid", "Pending", "Refunded"])', '.default("Pending")'] },
    { target: 'js', contains: ['@typedef {Object} Order', '@property {string|null} [note]'] },
    { target: 'py', contains: ['class Order(BaseModel):', 'Literal["Paid", "Pending", "Refunded"]', 'Field(default_factory=list)'] },
    { target: 'py', variant: 'dataclass', contains: ['@dataclass', 'field(default_factory=list)'] },
    { target: 'java', contains: ['public enum OrderStatus', 'public record Order(', 'String note'] },
    { target: 'cs', contains: ['public enum OrderStatus', 'public sealed record Order(', 'OrderStatus.Pending'] },
    { target: 'go', contains: ['type OrderStatus string', 'type Order struct', '`json:"note,omitempty"`'] },
    { target: 'rs', contains: ['pub enum OrderStatus', 'pub struct Order', 'pub note: Option<String>,'] },
    { target: 'php', contains: ['enum OrderStatus: string', 'final readonly class Order', 'OrderStatus::Pending'] },
    { target: 'sql', contains: ['CREATE TABLE orders (', 'id INTEGER PRIMARY KEY', "CHECK (status IN ('Paid', 'Pending', 'Refunded'))"] },
    { target: 'c', contains: ['typedef enum {', 'typedef struct {', 'int32_t id;'] },
    { target: 'cpp', contains: ['enum class OrderStatus', 'std::optional<std::string> note = std::nullopt;'] },
  ];

  for (const e of EXPECTATIONS) {
    it(`generates idiomatic ${e.target}${e.variant ? ` (${e.variant})` : ''} and saves BPE tokens`, () => {
      const res = genFromSpec(ORDER_SPEC, e.target, e.variant);
      for (const snippet of e.contains) {
        expect(res.code).toContain(snippet);
      }
      expect(countTokens(ORDER_SPEC)).toBeLessThan(countTokens(res.code));
    });
  }

  it('throws clear errors on invalid target or malformed field', () => {
    expect(() => genFromSpec(ORDER_SPEC, 'cobol')).toThrow(/Unsupported target/);
    expect(() => parseModelSpec('Bad{oops}')).toThrow(/expected name:type/);
  });
});

describe('tkx AST patchSymbol', () => {
  const SAMPLE_TS = `export function first(): number {\n  return 1;\n}\n\nexport function second(): number {\n  return 2;\n}\n`;

  it('replaces a single symbol while preserving surrounding code', async () => {
    const res = await patchSymbol(SAMPLE_TS, 'second', 'typescript', {
      action: 'replace',
      content: 'export function second(): number {\n  return 42;\n}',
      file: 'sample.ts',
    });
    expect(res.found).toBe(true);
    expect(res.changed).toBe(true);
    expect(res.output).toContain('return 1;');
    expect(res.output).toContain('return 42;');
    expect(res.output).not.toContain('return 2;');
    expect(res.output.endsWith('\n')).toBe(true);
  });

  it('inserts before, inserts after, and deletes a symbol cleanly', async () => {
    const before = await patchSymbol(SAMPLE_TS, 'first', 'typescript', {
      action: 'before',
      content: '// top comment',
    });
    expect(before.output.startsWith('// top comment\nexport function first()')).toBe(true);

    const after = await patchSymbol(SAMPLE_TS, 'first', 'typescript', {
      action: 'after',
      content: 'export const mid = 10;',
    });
    expect(after.output).toContain('}\nexport const mid = 10;\n');

    const del = await patchSymbol(SAMPLE_TS, 'first', 'typescript', { action: 'delete' });
    expect(del.output).not.toContain('function first');
    expect(del.output).toContain('function second');
  });

  it('works on Python class methods', async () => {
    const py = `class Calc:\n    def add(self, a, b):\n        return a + b\n\n    def sub(self, a, b):\n        return a - b\n`;
    const res = await patchSymbol(py, 'Calc.add', 'python', {
      action: 'replace',
      content: '    def add(self, a, b):\n        return int(a) + int(b)',
    });
    expect(res.found).toBe(true);
    expect(res.output).toContain('return int(a) + int(b)');
    expect(res.output).toContain('def sub(self, a, b):');
  });
});
