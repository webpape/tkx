func TestComputeTotal(t *testing.T) {
	tests := []struct {
		name string
		subtotal float64
		taxRate float64
		discount float64
		want float64
	}{
		{name: "standard", subtotal: 100, taxRate: 0.15, discount: 0, want: 115},
		{name: "no_tax", subtotal: 50, taxRate: 0, discount: 0, want: 50},
		{name: "with_discount", subtotal: 100, taxRate: 0.15, discount: 20, want: 92},
		{name: "full_discount", subtotal: 80, taxRate: 0.15, discount: 100, want: 0},
		{name: "zero_subtotal", subtotal: 0, taxRate: 0.15, discount: 0, want: 0},
		{name: "decimals", subtotal: 33.33, taxRate: 0.1, discount: 3.33, want: 33},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := computeTotal(tc.subtotal, tc.taxRate, tc.discount)
			if got != tc.want {
				t.Fatalf("got %v, want %v", got, tc.want)
			}
		})
	}
}

func TestCanTransition(t *testing.T) {
	tests := []struct {
		name string
		from string
		to string
		want bool
	}{
		{name: "draft_to_pending", from: "Draft", to: "Pending", want: true},
		{name: "draft_to_cancelled", from: "Draft", to: "Cancelled", want: true},
		{name: "invalid_skip", from: "Draft", to: "Shipped", want: false},
		{name: "terminal_shipped", from: "Shipped", to: "Cancelled", want: false},
		{name: "terminal_cancelled", from: "Cancelled", to: "Paid", want: false},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := canTransition(tc.from, tc.to)
			if got != tc.want {
				t.Fatalf("got %v, want %v", got, tc.want)
			}
		})
	}
}
