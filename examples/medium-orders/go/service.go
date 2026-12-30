package orders

import (
	"fmt"
	"math"
	"slices"
)

type OrderSummary struct {
	Count    int
	Revenue  float64
	Average  float64
	ByStatus map[string]int
}

var transitions = map[string][]string{
	"Draft":     {"Pending", "Cancelled"},
	"Pending":   {"Paid", "Cancelled"},
	"Paid":      {"Shipped", "Cancelled"},
	"Shipped":   {},
	"Cancelled": {},
}

func round2(v float64) float64 {
	return math.Round(v*100) / 100
}

func computeTotal(subtotal, taxRate, discount float64) float64 {
	safeSubtotal := math.Max(0, subtotal)
	safeDiscount := math.Max(0, discount)
	taxable := math.Max(0, safeSubtotal-safeDiscount)
	return round2(taxable * (1 + math.Max(0, taxRate)))
}

func canTransition(from, to string) bool {
	allowed, ok := transitions[from]
	if !ok {
		return false
	}
	return slices.Contains(allowed, to)
}

func filterByStatus(orders []Order, status OrderStatus) []Order {
	if status == "" {
		return orders
	}
	out := make([]Order, 0, len(orders))
	for _, o := range orders {
		if o.Status == status {
			out = append(out, o)
		}
	}
	return out
}

func summarizeOrders(orders []Order) OrderSummary {
	revenue := 0.0
	billable := 0
	byStatus := make(map[string]int)

	for _, o := range orders {
		key := string(o.Status)
		byStatus[key]++
		if o.Status == OrderStatusPaid || o.Status == OrderStatusShipped {
			revenue += computeTotal(o.Subtotal, o.TaxRate, o.Discount)
			billable++
		}
	}

	revenue = round2(revenue)
	average := 0.0
	if billable > 0 {
		average = round2(revenue / float64(billable))
	}

	return OrderSummary{
		Count:    len(orders),
		Revenue:  revenue,
		Average:  average,
		ByStatus: byStatus,
	}
}

func formatMoney(amount float64, currency string) string {
	if currency == "" {
		currency = "CAD"
	}
	return fmt.Sprintf("%.2f %s", amount, currency)
}
