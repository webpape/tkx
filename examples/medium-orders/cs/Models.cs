public enum CustomerTier { Free, Pro, Enterprise }

public sealed record Customer(
    int Id,
    string Name,
    string Email,
    CustomerTier Tier = CustomerTier.Free,
    bool Active = true
);

public sealed record OrderItem(
    string Sku,
    string Label,
    int Qty,
    decimal UnitPrice
);

public enum OrderStatus { Draft, Pending, Paid, Shipped, Cancelled }

public sealed record Order(
    int Id,
    int CustomerId,
    Customer? Customer = null,
    List<OrderItem> Items,
    decimal Subtotal,
    decimal TaxRate = 0.15m,
    decimal Discount = 0m,
    string Currency = "CAD",
    OrderStatus Status = OrderStatus.Draft,
    string? Note = null
);
