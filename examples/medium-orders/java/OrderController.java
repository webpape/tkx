@RestController
@RequestMapping("/api/orders")
public class OrderController {
    @GetMapping
    public ResponseEntity<?> listOrders() {
        return ResponseEntity.ok().build();
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> getOrder(@PathVariable String id) {
        return ResponseEntity.ok().build();
    }

    @PostMapping
    public ResponseEntity<?> createOrder() {
        return ResponseEntity.ok().build();
    }

    @PatchMapping("/{id}")
    public ResponseEntity<?> updateOrder(@PathVariable String id) {
        return ResponseEntity.ok().build();
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteOrder(@PathVariable String id) {
        return ResponseEntity.ok().build();
    }
}

@RestController
@RequestMapping("/api/customers")
public class CustomerController {
    @GetMapping
    public ResponseEntity<?> listCustomers() {
        return ResponseEntity.ok().build();
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> getCustomer(@PathVariable String id) {
        return ResponseEntity.ok().build();
    }

    @PostMapping
    public ResponseEntity<?> createCustomer() {
        return ResponseEntity.ok().build();
    }
}

@RestController
@RequestMapping("/api/orders/{id}/items")
public class OrderItemController {
    @GetMapping
    public ResponseEntity<?> listOrderItems() {
        return ResponseEntity.ok().build();
    }

    @PostMapping
    public ResponseEntity<?> createOrderItem() {
        return ResponseEntity.ok().build();
    }
}
