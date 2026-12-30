use std::collections::HashMap;
use crate::models::{Order, OrderStatus};

pub struct OrderSummary {
    pub count: usize,
    pub revenue: f64,
    pub average: f64,
    pub by_status: HashMap<String, usize>,
}

pub fn compute_total(subtotal: f64, tax_rate: f64, discount: f64) -> f64 {
    let safe_subtotal = subtotal.max(0.0);
    let safe_discount = discount.max(0.0);
    let taxable = (safe_subtotal - safe_discount).max(0.0);
    let raw = taxable * (1.0 + tax_rate.max(0.0));
    (raw * 100.0).round() / 100.0
}

pub fn can_transition(from: &str, to: &str) -> bool {
    matches!(
        (from, to),
        ("Draft", "Pending")
            | ("Draft", "Cancelled")
            | ("Pending", "Paid")
            | ("Pending", "Cancelled")
            | ("Paid", "Shipped")
            | ("Paid", "Cancelled")
    )
}

pub fn filter_by_status<'a>(orders: &'a [Order], status: &str) -> Vec<&'a Order> {
    if status.is_empty() || status == "All" {
        return orders.iter().collect();
    }
    orders
        .iter()
        .filter(|o| format!("{:?}", o.status).eq_ignore_ascii_case(status))
        .collect()
}

pub fn summarize_orders(orders: &[Order]) -> OrderSummary {
    let mut revenue = 0.0;
    let mut billable = 0usize;
    let mut by_status: HashMap<String, usize> = HashMap::new();

    for order in orders {
        let key = format!("{:?}", order.status);
        *by_status.entry(key).or_insert(0) += 1;
        if matches!(order.status, OrderStatus::Paid | OrderStatus::Shipped) {
            revenue += compute_total(order.subtotal, order.tax_rate, order.discount);
            billable += 1;
        }
    }

    let rounded = (revenue * 100.0).round() / 100.0;
    let average = if billable > 0 {
        ((rounded / billable as f64) * 100.0).round() / 100.0
    } else {
        0.0
    };

    OrderSummary {
        count: orders.len(),
        revenue: rounded,
        average,
        by_status,
    }
}

pub fn format_money(amount: f64, currency: &str) -> String {
    let cur = if currency.is_empty() { "CAD" } else { currency };
    format!("{:.2} {}", amount, cur)
}
