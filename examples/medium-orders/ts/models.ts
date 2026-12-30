export interface Customer {
  id: number;
  name: string;
  email: string;
  tier?: "free" | "pro" | "enterprise";
  active?: boolean;
}

export interface OrderItem {
  sku: string;
  label: string;
  qty: number;
  unitPrice: number;
}

export interface Order {
  id: number;
  customerId: number;
  customer?: Customer;
  items?: OrderItem[];
  subtotal: number;
  taxRate?: number;
  discount?: number;
  currency?: string;
  status?: "Draft" | "Pending" | "Paid" | "Shipped" | "Cancelled";
  note?: string | null;
}
