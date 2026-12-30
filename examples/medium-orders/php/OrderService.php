<?php
declare(strict_types=1);

namespace App\Services;

final class OrderService
{
    private const TRANSITIONS = [
        'Draft' => ['Pending', 'Cancelled'],
        'Pending' => ['Paid', 'Cancelled'],
        'Paid' => ['Shipped', 'Cancelled'],
        'Shipped' => [],
        'Cancelled' => [],
    ];

    private const BILLABLE = ['Paid', 'Shipped'];

    public function computeTotal(float $subtotal, float $taxRate, float $discount): float
    {
        $safeSubtotal = max(0.0, $subtotal);
        $safeDiscount = max(0.0, $discount);
        $taxable = max(0.0, $safeSubtotal - $safeDiscount);
        return round($taxable * (1.0 + max(0.0, $taxRate)), 2);
    }

    public function canTransition(string $from, string $to): bool
    {
        $allowed = self::TRANSITIONS[$from] ?? [];
        return in_array($to, $allowed, true);
    }

    public function filterByStatus(array $orders, string $status): array
    {
        if ($status === '' || $status === 'All') {
            return $orders;
        }
        return array_values(array_filter(
            $orders,
            fn(array $order): bool => ($order['status'] ?? '') === $status
        ));
    }

    public function summarizeOrders(array $orders): array
    {
        $revenue = 0.0;
        $billableCount = 0;
        $byStatus = [];

        foreach ($orders as $order) {
            $st = (string) ($order['status'] ?? 'Draft');
            $byStatus[$st] = ($byStatus[$st] ?? 0) + 1;
            if (in_array($st, self::BILLABLE, true)) {
                $revenue += $this->computeTotal(
                    (float) $order['subtotal'],
                    (float) ($order['taxRate'] ?? 0.15),
                    (float) ($order['discount'] ?? 0.0)
                );
                $billableCount++;
            }
        }

        $roundedRevenue = round($revenue, 2);
        return [
            'count' => count($orders),
            'revenue' => $roundedRevenue,
            'average' => $billableCount > 0 ? round($roundedRevenue / $billableCount, 2) : 0.0,
            'byStatus' => $byStatus,
        ];
    }

    public function formatMoney(float $amount, string $currency = 'CAD'): string
    {
        return number_format($amount, 2) . ' ' . $currency;
    }
}
