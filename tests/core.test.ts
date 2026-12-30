import { describe, it, expect } from 'vitest';
import { pack, unpack, packJson, unpackJson, packLogs, countTokens, detectMode } from '@tkx/core';

describe('tkx tabular JSON pack/unpack', () => {
  it('round-trips homogeneous array of objects losslessly and saves BPE tokens', () => {
    const orders = Array.from({ length: 20 }, (_, i) => ({
      id: i + 1,
      client: `Client ${i + 1}`,
      email: `user${i + 1}@example.com`,
      amount: 100 + i * 15.5,
      status: i % 2 === 0 ? 'Paid' : 'Pending',
      verified: i % 3 === 0,
    }));
    const pretty = JSON.stringify(orders, null, 2);
    const packed = packJson(pretty);
    expect(packed.startsWith('@tkx:v1 table(20)[')).toBe(true);
    expect(unpackJson(packed)).toEqual(orders);
    expect(countTokens(packed)).toBeLessThan(countTokens(JSON.stringify(orders)));
    expect(countTokens(packed)).toBeLessThan(countTokens(pretty) * 0.5);
  });

  it('round-trips edge-case values, sparse keys, quotes, newlines, and nested cells', () => {
    const data = [
      {
        id: '007',
        flag: 'true',
        empty: '',
        tilde: '~',
        nil: null,
        note: 'hello, "world"\nline2',
        padded: ' spaced ',
        numStr: '42',
        meta: { tags: ['a', 'b'], ok: true },
        extra: 'present',
      },
      {
        id: '008',
        flag: 'false',
        empty: 'ok',
        tilde: 'nope',
        nil: 'null',
        note: 'plain text',
        padded: '[not json]',
        numStr: '-3.14',
        meta: [1, 2, 3],
        // `extra` intentionally omitted
      },
    ];

    const packed = packJson(data, { force: true });
    const unpacked = unpackJson(packed) as typeof data;
    expect(unpacked).toEqual(data);
    expect(Object.prototype.hasOwnProperty.call(unpacked[1], 'extra')).toBe(false);
    expect(unpacked[0].nil).toBeNull();
    expect(unpacked[1].nil).toBe('null');
  });

  it('round-trips API envelope with embedded nested @t tables', () => {
    const response = {
      ok: true,
      page: 1,
      total: 12,
      items: Array.from({ length: 12 }, (_, i) => ({
        id: i + 1,
        name: `Widget ${i + 1}`,
        price: 9.99 + i,
        stock: i * 4,
      })),
      meta: { region: 'ca-central-1' },
    };

    const packed = packJson(response);
    expect(packed.startsWith('@tkx:v1 json\n')).toBe(true);
    expect(unpackJson(packed)).toEqual(response);
    expect(countTokens(packed)).toBeLessThan(countTokens(JSON.stringify(response)));
  });

  it('accepts top-level tables without explicit row count (LLM-friendly)', () => {
    const input = `@tkx:v1 table[id,client,status]\n1,Ana Roy,Paid\n2,Leo Cyr,Pending\n`;
    expect(unpackJson(input)).toEqual([
      { id: 1, client: 'Ana Roy', status: 'Paid' },
      { id: 2, client: 'Leo Cyr', status: 'Pending' },
    ]);
  });

  it('auto-detects JSON vs logs vs text and guards unpack on lossy logs', () => {
    expect(detectMode('[{"a":1},{"a":2}]')).toBe('json');
    expect(
      detectMode(
        '2026-12-30T01:00:01Z INFO started\n2026-12-30T01:00:02Z WARN slow\n2026-12-30T01:00:03Z ERROR boom\n2026-12-30T01:00:04Z INFO ok'
      )
    ).toBe('logs');
    expect(detectMode('Just a short note.')).toBe('text');

    const packed = pack('[{"id":1,"name":"a"},{"id":2,"name":"b"}]', { mode: 'table' });
    expect(JSON.parse(unpack(packed.output))).toEqual([
      { id: 1, name: 'a' },
      { id: 2, name: 'b' },
    ]);
    expect(() => unpack('@tkx:v1 logs (10L→2p)\nx5 err')).toThrow(/lossy/i);
  });
});

describe('tkx log deduplication', () => {
  it('collapses repeated log lines, strips ANSI & vendor frames, and saves tokens', () => {
    const lines: string[] = [];
    for (let i = 0; i < 20; i++) {
      lines.push(
        `\x1b[31m2026-12-30T01:00:${String(i).padStart(2, '0')}Z [ERROR] req_abc123${i} DB timeout after ${120 + i}ms uuid=550e8400-e29b-41d4-a716-4466554400${String(i).padStart(2, '0')}\x1b[0m`
      );
      lines.push('    at Pool.query (/app/node_modules/pg-pool/index.js:42:11)');
    }
    const raw = lines.join('\n');
    const packed = packLogs(raw, { keepTime: true });
    expect(packed.startsWith('@tkx:v1 logs')).toBe(true);
    expect(packed).toContain('x20 ');
    expect(packed).toContain('vendor frames');
    expect(packed).toContain('[01:00:00..01:00:19]');
    expect(countTokens(packed)).toBeLessThan(countTokens(raw) * 0.2);
  });
});
