import { describe, it, expect } from 'vitest';
import { outlineSource, readSymbol, readSymbols, type SupportedLanguage } from '@tkx/ast';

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

  it('outlines and reads Vue 3 SFCs with exact line numbers', async () => {
    const vue = `<template>\n  <div>\n    <template v-if="ok">Hi</template>\n  </div>\n</template>\n\n<script setup lang="ts">\nimport { ref } from 'vue';\n\nconst ok = ref(true);\n\nfunction greet(name: string): string {\n  return \`Hello \${name}\`;\n}\n</script>\n\n<style scoped>\n.x { color: red; }\n</style>\n`;
    const outline = await outlineSource(vue, 'vue', 'Demo.vue');
    expect(outline.formatted).toContain('template L1-L5');
    expect(outline.formatted).toContain('script setup ts L7-L15');
    expect(outline.formatted).toContain('style scoped L17-L19');
    expect(outline.formatted).toContain('function greet(name: string): string L12-L14');

    const read = await readSymbol(vue, 'greet', 'vue', 'Demo.vue');
    expect(read.found).toBe(true);
    expect(read.formatted).toContain('12| function greet');
    expect(read.formatted).toContain('13|   return');
  });

  it('detects Express routes and Pinia stores', async () => {
    const express = `import express from 'express';\nconst app = express();\n\napp.get('/api/health', (req, res) => {\n  res.json({ ok: true });\n});\n\napp.post('/api/orders', (req, res) => {\n  res.status(201).json({});\n});\n`;
    const expOut = await outlineSource(express, 'javascript', 'server.js');
    expect(expOut.formatted).toContain('GET /api/health L4-L6');
    expect(expOut.formatted).toContain('POST /api/orders L8-L10');

    const pinia = `import { defineStore } from 'pinia';\n\nexport const useCartStore = defineStore('cart', {\n  actions: {\n    addItem(item: string) {\n      console.log(item);\n    }\n  }\n});\n`;
    const pinOut = await outlineSource(pinia, 'typescript', 'cart.ts');
    expect(pinOut.formatted).toContain("export store useCartStore('cart')");
    expect(pinOut.formatted).toContain('addItem(item: string)');
  });

  it('outlines React HOC components (memo, forwardRef, lazy) in TSX', async () => {
    const react = `import React, { memo, forwardRef, lazy } from 'react';\n\nexport interface CardProps { title: string; }\nexport const Card = memo(({ title }: CardProps) => <div>{title}</div>);\nexport const Input = forwardRef<HTMLInputElement>((props, ref) => <input ref={ref} {...props} />);\nexport const SettingsPage = lazy(() => import('./Settings'));\n`;
    const out = await outlineSource(react, 'tsx', 'Card.tsx');
    expect(out.formatted).toContain('export interface CardProps');
    expect(out.formatted).toContain('export const Card = memo(...)');
    expect(out.formatted).toContain('export const Input = forwardRef(...)');
    expect(out.formatted).toContain('export const SettingsPage = lazy(...)');
  });

  it('outlines Angular components and .component.html templates', async () => {
    const angTs = `import { Component } from '@angular/core';\n\n@Component({\n  selector: 'app-cart',\n  standalone: true,\n  templateUrl: './cart.component.html'\n})\nexport class CartComponent {\n  ngOnInit(): void {}\n  checkout(): void {}\n}\n`;
    const outTs = await outlineSource(angTs, 'typescript', 'cart.component.ts');
    expect(outTs.formatted).toContain('@Component "app-cart" standalone');
    expect(outTs.formatted).toContain('ngOnInit(): void');
    expect(outTs.formatted).toContain('checkout(): void');

    const angHtml = `<section>\n  @if (items.length) {\n    <app-cart-item (remove)="onRemove($event)"></app-cart-item>\n  }\n  @for (item of items; track item.id) {\n    <mat-card>{{ item.name }}</mat-card>\n  }\n</section>\n`;
    const outHtml = await outlineSource(angHtml, 'angular_html', 'cart.component.html');
    expect(outHtml.formatted).toContain('components: app-cart-item, mat-card');
    expect(outHtml.formatted).toContain('control-flow: 2 block(s)');
    expect(outHtml.formatted).toContain('(remove)');
  });

  it('extracts Vue template child components, Vue Router, FastAPI, and Laravel routes', async () => {
    const vue = `<template>\n  <div>\n    <ProductCard />\n    <banner-cta></banner-cta>\n  </div>\n</template>\n<script setup lang="ts">\nconst x = 1;\n</script>\n`;
    const vueOut = await outlineSource(vue, 'vue', 'Shop.vue');
    expect(vueOut.formatted).toContain('uses: ProductCard, banner-cta');

    const router = `import { createRouter } from 'vue-router';\nexport const router = createRouter({\n  routes: [\n    { path: '/boutique', component: PageShop },\n    { path: '/panier', component: PageCart },\n  ],\n});\n`;
    const routerOut = await outlineSource(router, 'typescript', 'router.ts');
    expect(routerOut.formatted).toContain('route /boutique → PageShop');
    expect(routerOut.formatted).toContain('route /panier → PageCart');

    const fastapi = `from fastapi import APIRouter\nrouter = APIRouter()\n\n@router.get("/api/orders")\nasync def list_orders():\n    return []\n\n@router.post("/api/orders")\nasync def create_order():\n    return {}\n`;
    const pyOut = await outlineSource(fastapi, 'python', 'api.py');
    expect(pyOut.formatted).toContain('GET /api/orders async def list_orders()');
    expect(pyOut.formatted).toContain('POST /api/orders async def create_order()');

    const laravel = `<?php\nuse Illuminate\\Support\\Facades\\Route;\nRoute::get('/api/orders', [OrderController::class, 'index']);\nRoute::delete('/api/orders/{id}', [OrderController::class, 'destroy']);\n`;
    const phpOut = await outlineSource(laravel, 'php', 'routes.php');
    expect(phpOut.formatted).toContain('GET /api/orders');
    expect(phpOut.formatted).toContain('DELETE /api/orders/{id}');
  });

  it('reads multiple symbols in a single AST pass', async () => {
    const code = `export function a() { return 1; }\nexport function b() { return 2; }\nexport function c() { return 3; }\n`;
    const res = await readSymbols(code, ['a', 'c'], 'typescript', 'multi.ts');
    expect(res.allFound).toBe(true);
    expect(res.results).toHaveLength(2);
    expect(res.formatted).toContain('return 1;');
    expect(res.formatted).toContain('return 3;');
    expect(res.formatted).not.toContain('return 2;');
  });
});
