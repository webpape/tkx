use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum CustomerTier {
    #[serde(rename = "free")]
    Free,
    #[serde(rename = "pro")]
    Pro,
    #[serde(rename = "enterprise")]
    Enterprise,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Customer {
    pub id: i32,
    pub name: String,
    pub email: String,
    pub tier: CustomerTier,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrderItem {
    pub sku: String,
    pub label: String,
    pub qty: i32,
    pub unit_price: f64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum OrderStatus {
    #[serde(rename = "Draft")]
    Draft,
    #[serde(rename = "Pending")]
    Pending,
    #[serde(rename = "Paid")]
    Paid,
    #[serde(rename = "Shipped")]
    Shipped,
    #[serde(rename = "Cancelled")]
    Cancelled,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Order {
    pub id: i32,
    pub customer_id: i32,
    pub customer: Option<Customer>,
    pub items: Vec<OrderItem>,
    pub subtotal: f64,
    pub tax_rate: f64,
    pub discount: f64,
    pub currency: String,
    pub status: OrderStatus,
    pub note: Option<String>,
}
