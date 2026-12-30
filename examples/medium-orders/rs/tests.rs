#[test]
fn test_compute_total() {
    let cases = [
        (100, 0.15, 0, 115),
        (50, 0, 0, 50),
        (100, 0.15, 20, 92),
        (80, 0.15, 100, 0),
        (0, 0.15, 0, 0),
        (33.33, 0.1, 3.33, 33),
    ];
    for (subtotal, tax_rate, discount, expected) in cases {
        assert_eq!(compute_total(subtotal, tax_rate, discount), expected);
    }
}

#[test]
fn test_can_transition() {
    let cases = [
        ("Draft", "Pending", true),
        ("Draft", "Cancelled", true),
        ("Draft", "Shipped", false),
        ("Shipped", "Cancelled", false),
        ("Cancelled", "Paid", false),
    ];
    for (from, to, expected) in cases {
        assert_eq!(can_transition(from, to), expected);
    }
}
