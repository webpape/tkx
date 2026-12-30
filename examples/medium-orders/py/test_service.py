import pytest

@pytest.mark.parametrize("subtotal, tax_rate, discount, expected", [
    (100, 0.15, 0, 115),
    (50, 0, 0, 50),
    (100, 0.15, 20, 92),
    (80, 0.15, 100, 0),
    (0, 0.15, 0, 0),
    (33.33, 0.1, 3.33, 33),
])
def test_compute_total(subtotal, tax_rate, discount, expected):
    assert compute_total(subtotal, tax_rate, discount) == expected

import pytest

@pytest.mark.parametrize("from, to, expected", [
    ("Draft", "Pending", True),
    ("Draft", "Cancelled", True),
    ("Draft", "Shipped", False),
    ("Shipped", "Cancelled", False),
    ("Cancelled", "Paid", False),
])
def test_can_transition(from, to, expected):
    assert can_transition(from, to) == expected
