from pydantic import BaseModel, Field
from typing import Literal

class Customer(BaseModel):
    id: int
    name: str
    email: str
    tier: Literal["free", "pro", "enterprise"] = "free"
    active: bool = True

class OrderItem(BaseModel):
    sku: str
    label: str
    qty: int
    unit_price: float

class Order(BaseModel):
    id: int
    customer_id: int
    subtotal: float
    customer: Customer | None = None
    items: list[OrderItem] = Field(default_factory=list)
    tax_rate: float = 0.15
    discount: float = 0
    currency: str = "CAD"
    status: Literal["Draft", "Pending", "Paid", "Shipped", "Cancelled"] = "Draft"
    note: str | None = None
