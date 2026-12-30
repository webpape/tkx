import { describe, it, expect } from 'vitest';
import {
  genApiFromSpec,
  genTestsFromSpec,
  parseApiSpec,
  parseTestSpec,
  type ApiGenTarget,
  type TestGenTarget,
} from '@tkx/gen';
import { countTokens } from '@tkx/core';

const TEST_SPEC = `
add(a:int, b:int)->int
pos | 1, 2 => 3
neg | -5, 5 => 0
zero | 0, 0 => 0
big | 100, 250 => 350
`;

const API_SPEC = `
Order /api/orders CRUD auth
Invoice /api/invoices [GET, GET/:id, POST]
`;

describe('tkx gen test across top languages', () => {
  it('parses test header and labeled/unlabeled cases', () => {
    const suites = parseTestSpec(TEST_SPEC);
    expect(suites).toHaveLength(1);
    expect(suites[0].fnName).toBe('add');
    expect(suites[0].cases).toHaveLength(4);
    expect(suites[0].cases[0]).toEqual({ label: 'pos', args: [1, 2], expected: 3 });
  });

  const TARGETS: Array<{ target: TestGenTarget; contains: string }> = [
    { target: 'ts', contains: 'it.each([' },
    { target: 'js', contains: 'it.each([' },
    { target: 'py', contains: '@pytest.mark.parametrize' },
    { target: 'go', contains: 't.Run(tc.name' },
    { target: 'php', contains: "#[DataProvider('addProvider')]" },
    { target: 'java', contains: '@ParameterizedTest' },
    { target: 'cs', contains: '[Theory]' },
    { target: 'rs', contains: 'assert_eq!(add(' },
    { target: 'c', contains: 'assert(add(1, 2) == 3);' },
    { target: 'cpp', contains: 'assert(add(1, 2) == 3);' },
  ];

  for (const t of TARGETS) {
    it(`generates ${t.target} tests and saves BPE tokens`, () => {
      const res = genTestsFromSpec(TEST_SPEC, t.target);
      expect(res.code).toContain(t.contains);
      expect(countTokens(TEST_SPEC.trim())).toBeLessThan(countTokens(res.code));
    });
  }
});

describe('tkx gen api across top languages', () => {
  it('parses CRUD and custom route lists with optional auth', () => {
    const resources = parseApiSpec(API_SPEC);
    expect(resources).toHaveLength(2);
    expect(resources[0].routes).toHaveLength(5);
    expect(resources[0].auth).toBe(true);
    expect(resources[1].routes).toHaveLength(3);
    expect(resources[1].auth).toBe(false);
  });

  const TARGETS: Array<{ target: ApiGenTarget; contains: string }> = [
    { target: 'ts', contains: "router.delete('/api/orders/:id', requireAuth" },
    { target: 'js', contains: "router.get('/api/invoices/:id'" },
    { target: 'py', contains: '@router.delete("/api/orders/{id}", status_code=204' },
    { target: 'go', contains: 'mux.HandleFunc("DELETE /api/orders/{id}", requireAuth(deleteOrder))' },
    { target: 'php', contains: "Route::middleware('auth:sanctum')->group" },
    { target: 'java', contains: '@RequestMapping("/api/orders")' },
    { target: 'cs', contains: '.RequireAuthorization();' },
    { target: 'rs', contains: 'axum::routing::delete(delete_order)' },
  ];

  for (const t of TARGETS) {
    it(`generates ${t.target} API routes and saves BPE tokens`, () => {
      const res = genApiFromSpec(API_SPEC, t.target);
      expect(res.code).toContain(t.contains);
      expect(countTokens(API_SPEC.trim())).toBeLessThan(countTokens(res.code));
    });
  }
});
