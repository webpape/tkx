package com.example.orders;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

public class OrderService {
    private static final Map<String, Set<String>> TRANSITIONS = Map.of(
        "Draft", Set.of("Pending", "Cancelled"),
        "Pending", Set.of("Paid", "Cancelled"),
        "Paid", Set.of("Shipped", "Cancelled"),
        "Shipped", Set.of(),
        "Cancelled", Set.of()
    );

    private static final Set<String> BILLABLE = Set.of("Paid", "Shipped");

    public double computeTotal(double subtotal, double taxRate, double discount) {
        double safeSubtotal = Math.max(0.0, subtotal);
        double safeDiscount = Math.max(0.0, discount);
        double taxable = Math.max(0.0, safeSubtotal - safeDiscount);
        double raw = taxable * (1.0 + Math.max(0.0, taxRate));
        return BigDecimal.valueOf(raw).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }

    public boolean canTransition(String from, String to) {
        return TRANSITIONS.getOrDefault(from, Set.of()).contains(to);
    }

    public List<Order> filterByStatus(List<Order> orders, String status) {
        if (status == null || status.isBlank() || status.equals("All")) {
            return orders;
        }
        return orders.stream()
            .filter(o -> o.status().name().equalsIgnoreCase(status))
            .toList();
    }

    public Map<String, Object> summarizeOrders(List<Order> orders) {
        double revenue = 0.0;
        int billable = 0;
        Map<String, Integer> byStatus = new HashMap<>();

        for (Order order : orders) {
            String key = order.status().name();
            byStatus.merge(key, 1, Integer::sum);
            if (BILLABLE.contains(key)) {
                revenue += computeTotal(order.subtotal(), order.taxRate(), order.discount());
                billable++;
            }
        }

        double avg = billable > 0 ? Math.round((revenue / billable) * 100.0) / 100.0 : 0.0;
        return Map.of(
            "count", orders.size(),
            "revenue", Math.round(revenue * 100.0) / 100.0,
            "average", avg,
            "byStatus", byStatus
        );
    }

    public String formatMoney(double amount, String currency) {
        return String.format("%.2f %s", amount, currency == null ? "CAD" : currency);
    }
}
