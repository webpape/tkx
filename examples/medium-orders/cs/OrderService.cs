using System;
using System.Collections.Generic;
using System.Linq;

namespace OrdersApp.Services;

public sealed record OrderSummary(int Count, decimal Revenue, decimal Average, Dictionary<string, int> ByStatus);

public class OrderService
{
    private static readonly Dictionary<string, string[]> Transitions = new()
    {
        ["Draft"] = ["Pending", "Cancelled"],
        ["Pending"] = ["Paid", "Cancelled"],
        ["Paid"] = ["Shipped", "Cancelled"],
        ["Shipped"] = [],
        ["Cancelled"] = [],
    };

    private static readonly HashSet<string> Billable = ["Paid", "Shipped"];

    public decimal ComputeTotal(decimal subtotal, decimal taxRate, decimal discount)
    {
        var safeSubtotal = Math.Max(0m, subtotal);
        var safeDiscount = Math.Max(0m, discount);
        var taxable = Math.Max(0m, safeSubtotal - safeDiscount);
        return Math.Round(taxable * (1m + Math.Max(0m, taxRate)), 2);
    }

    public bool CanTransition(string from, string to)
    {
        return Transitions.TryGetValue(from, out var allowed) && allowed.Contains(to);
    }

    public List<Order> FilterByStatus(List<Order> orders, string status)
    {
        if (string.IsNullOrWhiteSpace(status) || status == "All")
            return orders;
        return orders.Where(o => string.Equals(o.Status.ToString(), status, StringComparison.OrdinalIgnoreCase)).ToList();
    }

    public OrderSummary SummarizeOrders(List<Order> orders)
    {
        decimal revenue = 0m;
        int billable = 0;
        var byStatus = new Dictionary<string, int>();

        foreach (var order in orders)
        {
            var key = order.Status.ToString();
            byStatus[key] = byStatus.GetValueOrDefault(key) + 1;
            if (Billable.Contains(key))
            {
                revenue += ComputeTotal(order.Subtotal, order.TaxRate, order.Discount);
                billable++;
            }
        }

        var avg = billable > 0 ? Math.Round(revenue / billable, 2) : 0m;
        return new OrderSummary(orders.Count, Math.Round(revenue, 2), avg, byStatus);
    }

    public string FormatMoney(decimal amount, string currency = "CAD")
    {
        return $"{amount:F2} {currency}";
    }
}
