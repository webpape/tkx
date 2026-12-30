# Medium Benchmark Project — Orders Management Service

Same prompt, same domain, **7 languages** (`ts`, `py`, `go`, `php`, `java`, `cs`, `rs`).
Measures real **`o200k_base` BPE tokens** for:
1. **Initial creation** (models + CRUD API + table-driven unit tests)
2. **Code & data reading** (full files + API JSON payload + noisy logs vs `tkx outline` + `tkx pack`)
3. **3 realistic follow-up modifications**:
   - **Modif 1 (Logic edit)**: Update `computeTotal` to apply a free-shipping rule & 2-decimal rounding.
   - **Modif 2 (Schema evolution)**: Add `trackingCode:str?` and `coupon:str?` to `Order`.
   - **Modif 3 (Test expansion)**: Add 2 edge-case rows to `computeTotal` tests (negative discount clamped / free shipping threshold).

## Shared Specification

### Models
- `Customer`: `id` (int, req), `name` (str, req), `email` (str, req), `tier` (`"free"|"pro"|"enterprise"`, default `"free"`), `active` (bool, default `true`)
- `OrderItem`: `sku` (str, req), `label` (str, req), `qty` (int, req), `unitPrice` (num, req)
- `Order`: `id` (int, req), `customerId` (int, req), `customer` (Customer, opt), `items` (OrderItem[], default `[]`), `subtotal` (num, req), `taxRate` (num, default `0.15`), `discount` (num, default `0`), `currency` (str, default `"CAD"`), `status` (`"Draft"|"Pending"|"Paid"|"Shipped"|"Cancelled"`, default `"Draft"`), `note` (str, opt)

### API Endpoints
- `Order` at `/api/orders`: full CRUD (`GET`, `GET/:id`, `POST`, `PATCH/:id`, `DELETE/:id`) with auth
- `Customer` at `/api/customers`: `GET`, `GET/:id`, `POST` with auth
- `OrderItem` at `/api/orders/:id/items`: `GET`, `POST` with auth

### Business Logic (`service`)
- `computeTotal(subtotal, taxRate, discount)` — clamp negative discount, apply tax, round to 2 decimals.
- `canTransition(from, to)` — allow valid order lifecycle state changes (`Draft -> Pending|Cancelled`, `Pending -> Paid|Cancelled`, `Paid -> Shipped|Cancelled`, `Shipped -> []`, `Cancelled -> []`).
- `summarizeOrders(orders)` — count orders, sum total revenue (paid/shipped only), compute average order value.
- `filterByStatus(orders, status)` — return matching orders.

### Table-Driven Tests
- `computeTotal`: 6 cases (standard, zero tax, discount, full discount, zero subtotal, decimals)
- `canTransition`: 5 cases (valid forward, cancel draft, invalid skip, terminal shipped, terminal cancelled)
