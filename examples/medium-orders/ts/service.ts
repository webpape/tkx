import type { Order } from './models';

export interface OrderSummary {
  count: number;
  revenue: number;
  average: number;
  byStatus: Record<string, number>;
}

const TRANSITIONS: Record<string, string[]> = {
  Draft: ['Pending', 'Cancelled'],
  Pending: ['Paid', 'Cancelled'],
  Paid: ['Shipped', 'Cancelled'],
  Shipped: [],
  Cancelled: [],
};

const BILLABLE_STATUSES = new Set(['Paid', 'Shipped']);

export function computeTotal(subtotal: number, taxRate: number, discount: number): number {
  const safeSubtotal = Math.max(0, subtotal);
  const safeDiscount = Math.max(0, discount);
  const taxable = Math.max(0, safeSubtotal - safeDiscount);
  const raw = taxable * (1 + Math.max(0, taxRate));
  return Math.round(raw * 100) / 100;
}

export function canTransition(from: string, to: string): boolean {
  const allowed = TRANSITIONS[from] ?? [];
  return allowed.includes(to);
}

export function filterByStatus(orders: Order[], status: string): Order[] {
  if (!status || status === 'All') return orders;
  return orders.filter((order) => order.status === status);
}

export function summarizeOrders(orders: Order[]): OrderSummary {
  let revenue = 0;
  let billableCount = 0;
  const byStatus: Record<string, number> = {};

  for (const order of orders) {
    byStatus[order.status] = (byStatus[order.status] ?? 0) + 1;
    if (BILLABLE_STATUSES.has(order.status)) {
      const total = computeTotal(order.subtotal, order.taxRate ?? 0.15, order.discount ?? 0);
      revenue += total;
      billableCount++;
    }
  }

  const roundedRevenue = Math.round(revenue * 100) / 100;
  const average = billableCount > 0 ? Math.round((roundedRevenue / billableCount) * 100) / 100 : 0;

  return {
    count: orders.length,
    revenue: roundedRevenue,
    average,
    byStatus,
  };
}

export function calculateItemsSubtotal(items: Array<{ qty: number; unitPrice: number }>): number {
  const total = items.reduce((sum, item) => sum + Math.max(0, item.qty) * Math.max(0, item.unitPrice), 0);
  return Math.round(total * 100) / 100;
}

export function formatMoney(amount: number, currency = 'CAD'): string {
  return new Intl.NumberFormat('en-CA', { style: 'currency', currency }).format(amount);
}
