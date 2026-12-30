public enum CustomerTier { FREE, PRO, ENTERPRISE }

public record Customer(
    int id,
    String name,
    String email,
    CustomerTier tier,
    boolean active
) {}

public record OrderItem(
    String sku,
    String label,
    int qty,
    double unitPrice
) {}

public enum OrderStatus { DRAFT, PENDING, PAID, SHIPPED, CANCELLED }

public record Order(
    int id,
    int customerId,
    Customer customer,
    List<OrderItem> items,
    double subtotal,
    double taxRate,
    double discount,
    String currency,
    OrderStatus status,
    String note
) {}
