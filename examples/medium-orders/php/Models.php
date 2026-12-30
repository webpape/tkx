<?php

declare(strict_types=1);

enum CustomerTier: string
{
    case Free = 'free';
    case Pro = 'pro';
    case Enterprise = 'enterprise';
}

final readonly class Customer
{
    public function __construct(
        public int $id,
        public string $name,
        public string $email,
        public CustomerTier $tier = CustomerTier::Free,
        public bool $active = true,
    ) {}
}

final readonly class OrderItem
{
    public function __construct(
        public string $sku,
        public string $label,
        public int $qty,
        public float $unitPrice,
    ) {}
}

enum OrderStatus: string
{
    case Draft = 'Draft';
    case Pending = 'Pending';
    case Paid = 'Paid';
    case Shipped = 'Shipped';
    case Cancelled = 'Cancelled';
}

final readonly class Order
{
    public function __construct(
        public int $id,
        public int $customerId,
        public float $subtotal,
        public ?Customer $customer = null,
        public array $items = [],
        public float $taxRate = 0.15,
        public float $discount = 0,
        public string $currency = "CAD",
        public OrderStatus $status = OrderStatus::Draft,
        public ?string $note = null,
    ) {}
}
