import { describe, it, expect } from 'vitest';
import { outlineSource, readSymbol, type SupportedLanguage } from '@tkx/ast';

const SAMPLES: Array<{
  lang: SupportedLanguage;
  file: string;
  code: string;
  expectInOutline: string[];
  readQuery: string;
  expectInRead: string;
}> = [
  {
    lang: 'typescript',
    file: 'orders.ts',
    code: `import { db } from './db';
import type { Order } from './types';

export interface OrderFilter {
  status?: string;
  minAmt?: number;
}

export class OrderService {
  constructor(private readonly table = 'orders') {}

  async create(client: string, amount: number): Promise<Order> {
    const row = { id: Date.now(), client, amount };
    await db.insert(this.table, row);
    return row;
  }

  async list(filter: OrderFilter): Promise<Order[]> {
    return db.query(this.table, filter);
  }
}

export const formatMoney = (n: number): string => \`$\${n.toFixed(2)}\`;
`,
    expectInOutline: ['imports: 2', 'export interface OrderFilter', 'export class OrderService', 'create(', 'list(', 'formatMoney'],
    readQuery: 'OrderService.create',
    expectInRead: 'await db.insert',
  },
  {
    lang: 'javascript',
    file: 'utils.js',
    code: `import path from 'node:path';

export function slugify(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

export class Cache {
  get(key) {
    return this.map?.get(key);
  }
}
`,
    expectInOutline: ['export function slugify', 'export class Cache', 'get(key)'],
    readQuery: 'slugify',
    expectInRead: 'replace(/[^a-z0-9]+/g',
  },
  {
    lang: 'python',
    file: 'billing.py',
    code: `from decimal import Decimal
import logging

class InvoiceService:
    def __init__(self, tax_rate: float):
        self.tax_rate = tax_rate

    def total(self, amount: Decimal) -> Decimal:
        return amount * Decimal(1 + self.tax_rate)

def format_invoice(id: int, total: Decimal) -> str:
    return f"INV-{id}: {total:.2f}"
`,
    expectInOutline: ['imports: 2', 'class InvoiceService', 'def total', 'def format_invoice'],
    readQuery: 'InvoiceService.total',
    expectInRead: 'amount * Decimal',
  },
  {
    lang: 'java',
    file: 'UserService.java',
    code: `package com.example;

import java.util.List;

public class UserService {
    public String findName(int id) {
        return "User-" + id;
    }

    public List<String> listAll() {
        return List.of("Ana", "Leo");
    }
}
`,
    expectInOutline: ['imports: 1', 'public class UserService', 'findName', 'listAll'],
    readQuery: 'UserService.findName',
    expectInRead: 'return "User-" + id;',
  },
  {
    lang: 'c_sharp',
    file: 'OrderController.cs',
    code: `using System;
using System.Collections.Generic;

namespace App.Controllers {
    public class OrderController {
        public string GetById(int id) {
            return $"order-{id}";
        }
    }
}
`,
    expectInOutline: ['imports: 2', 'OrderController', 'GetById'],
    readQuery: 'OrderController.GetById',
    expectInRead: 'return $"order-{id}";',
  },
  {
    lang: 'go',
    file: 'orders.go',
    code: `package orders

import (
\t"fmt"
\t"strings"
)

type Order struct {
\tID     int
\tClient string
}

func (o *Order) Label() string {
\treturn fmt.Sprintf("%d:%s", o.ID, strings.TrimSpace(o.Client))
}

func NewOrder(id int, client string) Order {
\treturn Order{ID: id, Client: client}
}
`,
    expectInOutline: ['imports: 2', 'Order struct', 'Label()', 'NewOrder'],
    readQuery: 'Order.Label',
    expectInRead: 'fmt.Sprintf',
  },
  {
    lang: 'rust',
    file: 'orders.rs',
    code: `use std::fmt;

pub struct Order {
    pub id: u64,
    pub amount: f64,
}

impl Order {
    pub fn new(id: u64, amount: f64) -> Self {
        Self { id, amount }
    }

    pub fn is_large(&self) -> bool {
        self.amount >= 100.0
    }
}
`,
    expectInOutline: ['imports: 1', 'pub struct Order', 'impl Order', 'pub fn new', 'pub fn is_large'],
    readQuery: 'Order.is_large',
    expectInRead: 'self.amount >= 100.0',
  },
  {
    lang: 'php',
    file: 'OrderService.php',
    code: `<?php
namespace App\\Services;

class OrderService {
    public function calculateTax(float $amount): float {
        return $amount * 0.15;
    }

    public function format(float $total): string {
        return number_format($total, 2);
    }
}
`,
    expectInOutline: ['class OrderService', 'calculateTax', 'format'],
    readQuery: 'OrderService.calculateTax',
    expectInRead: '$amount * 0.15',
  },
  {
    lang: 'c',
    file: 'math.c',
    code: `#include <stdio.h>

typedef struct {
    double x;
    double y;
} Vec2;

double dot_product(Vec2 a, Vec2 b) {
    return a.x * b.x + a.y * b.y;
}
`,
    expectInOutline: ['imports: 1', 'dot_product'],
    readQuery: 'dot_product',
    expectInRead: 'a.x * b.x + a.y * b.y',
  },
  {
    lang: 'cpp',
    file: 'calc.cpp',
    code: `#include <string>

class Calculator {
public:
    int add(int a, int b) {
        return a + b;
    }
};
`,
    expectInOutline: ['imports: 1', 'Calculator', 'add'],
    readQuery: 'Calculator.add',
    expectInRead: 'return a + b;',
  },
  {
    lang: 'sql',
    file: 'schema.sql',
    code: `CREATE TABLE orders (
  id INT PRIMARY KEY,
  client VARCHAR(120) NOT NULL,
  amount DECIMAL(10,2) NOT NULL
);

CREATE VIEW high_value_orders AS
SELECT id, client, amount
FROM orders
WHERE amount >= 100;
`,
    expectInOutline: ['CREATE TABLE orders', 'CREATE VIEW high_value_orders'],
    readQuery: 'high_value_orders',
    expectInRead: 'WHERE amount >= 100;',
  },
];

describe('tkx AST outline and read (top 10+ languages)', () => {
  for (const s of SAMPLES) {
    it(`outlines and reads ${s.lang} (${s.file})`, async () => {
      const outline = await outlineSource(s.code, s.lang, s.file);
      for (const expected of s.expectInOutline) {
        expect(outline.formatted).toContain(expected);
      }

      const read = await readSymbol(s.code, s.readQuery, s.lang, s.file);
      expect(read.found).toBe(true);
      expect(read.formatted).toContain(s.expectInRead);
    });
  }

  it('handles C# file-scoped namespaces', async () => {
    const code = `using System;\n\nnamespace App.Services;\n\npublic class Billing {\n    public int Double(int x) {\n        return x * 2;\n    }\n}\n`;
    const read = await readSymbol(code, 'Billing.Double', 'c_sharp', 'Billing.cs');
    expect(read.found).toBe(true);
    expect(read.formatted).toContain('return x * 2;');
  });
});
