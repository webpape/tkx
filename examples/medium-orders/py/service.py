from dataclasses import dataclass
from typing import Dict, List
from models import Order

TRANSITIONS: Dict[str, List[str]] = {
    "Draft": ["Pending", "Cancelled"],
    "Pending": ["Paid", "Cancelled"],
    "Paid": ["Shipped", "Cancelled"],
    "Shipped": [],
    "Cancelled": [],
}

BILLABLE_STATUSES = {"Paid", "Shipped"}


@dataclass
class OrderSummary:
    count: int
    revenue: float
    average: float
    by_status: Dict[str, int]


def compute_total(subtotal: float, tax_rate: float, discount: float) -> float:
    safe_subtotal = max(0.0, subtotal)
    safe_discount = max(0.0, discount)
    taxable = max(0.0, safe_subtotal - safe_discount)
    raw = taxable * (1.0 + max(0.0, tax_rate))
    return round(raw, 2)


def can_transition(from_status: str, to_status: str) -> bool:
    return to_status in TRANSITIONS.get(from_status, [])


def filter_by_status(orders: List[Order], status: str) -> List[Order]:
    if not status or status == "All":
        return orders
    return [order for order in orders if order.status == status]


def summarize_orders(orders: List[Order]) -> OrderSummary:
    revenue = 0.0
    billable_count = 0
    by_status: Dict[str, int] = {}

    for order in orders:
        by_status[order.status] = by_status.get(order.status, 0) + 1
        if order.status in BILLABLE_STATUSES:
            revenue += compute_total(order.subtotal, order.tax_rate, order.discount)
            billable_count += 1

    rounded_revenue = round(revenue, 2)
    average = round(rounded_revenue / billable_count, 2) if billable_count > 0 else 0.0
    return OrderSummary(
        count=len(orders),
        revenue=rounded_revenue,
        average=average,
        by_status=by_status,
    )


def calculate_items_subtotal(items: List[dict]) -> float:
    total = sum(max(0, i.get("qty", 0)) * max(0.0, i.get("unitPrice", 0.0)) for i in items)
    return round(total, 2)


def format_money(amount: float, currency: str = "CAD") -> str:
    return f"{amount:,.2f} {currency}"
