import { describe, it, expect } from 'vitest';

describe('computeTotal', () => {
  it.each([
  ["standard", 100, 0.15, 0, 115],
  ["no_tax", 50, 0, 0, 50],
  ["with_discount", 100, 0.15, 20, 92],
  ["full_discount", 80, 0.15, 100, 0],
  ["zero_subtotal", 0, 0.15, 0, 0],
  ["decimals", 33.33, 0.1, 3.33, 33],
  ])('%s', (_name, subtotal, taxRate, discount, expected) => {
    expect(computeTotal(subtotal, taxRate, discount)).toEqual(expected);
  });
});

import { describe, it, expect } from 'vitest';

describe('canTransition', () => {
  it.each([
  ["draft_to_pending", "Draft", "Pending", true],
  ["draft_to_cancelled", "Draft", "Cancelled", true],
  ["invalid_skip", "Draft", "Shipped", false],
  ["terminal_shipped", "Shipped", "Cancelled", false],
  ["terminal_cancelled", "Cancelled", "Paid", false],
  ])('%s', (_name, from, to, expected) => {
    expect(canTransition(from, to)).toEqual(expected);
  });
});
