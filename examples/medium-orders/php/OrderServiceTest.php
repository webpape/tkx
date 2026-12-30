public static function computeTotalProvider(): array
{
    return [
            "standard" => [100, 0.15, 0, 115],
            "no_tax" => [50, 0, 0, 50],
            "with_discount" => [100, 0.15, 20, 92],
            "full_discount" => [80, 0.15, 100, 0],
            "zero_subtotal" => [0, 0.15, 0, 0],
            "decimals" => [33.33, 0.1, 3.33, 33],
    ];
}

#[DataProvider('computeTotalProvider')]
public function testComputeTotal($subtotal, $taxRate, $discount, $expected): void
{
    $this->assertSame($expected, computeTotal($subtotal, $taxRate, $discount));
}

public static function canTransitionProvider(): array
{
    return [
            "draft_to_pending" => ["Draft", "Pending", true],
            "draft_to_cancelled" => ["Draft", "Cancelled", true],
            "invalid_skip" => ["Draft", "Shipped", false],
            "terminal_shipped" => ["Shipped", "Cancelled", false],
            "terminal_cancelled" => ["Cancelled", "Paid", false],
    ];
}

#[DataProvider('canTransitionProvider')]
public function testCanTransition($from, $to, $expected): void
{
    $this->assertSame($expected, canTransition($from, $to));
}
