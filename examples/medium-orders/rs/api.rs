pub fn router() -> axum::Router {
    axum::Router::new()
        .route("/api/orders", axum::routing::get(list_orders))
        .route("/api/orders/:id", axum::routing::get(get_order))
        .route("/api/orders", axum::routing::post(create_order))
        .route("/api/orders/:id", axum::routing::patch(update_order))
        .route("/api/orders/:id", axum::routing::delete(delete_order))
        .route("/api/customers", axum::routing::get(list_customers))
        .route("/api/customers/:id", axum::routing::get(get_customer))
        .route("/api/customers", axum::routing::post(create_customer))
        .route("/api/orders/:id/items", axum::routing::get(list_order_items))
        .route("/api/orders/:id/items", axum::routing::post(create_order_item))
}
