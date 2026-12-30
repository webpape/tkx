type CustomerTier string

const (
	CustomerTierFree CustomerTier = "free"
	CustomerTierPro CustomerTier = "pro"
	CustomerTierEnterprise CustomerTier = "enterprise"
)

type Customer struct {
	Id int `json:"id"`
	Name string `json:"name"`
	Email string `json:"email"`
	Tier CustomerTier `json:"tier"`
	Active bool `json:"active"`
}

type OrderItem struct {
	Sku string `json:"sku"`
	Label string `json:"label"`
	Qty int `json:"qty"`
	UnitPrice float64 `json:"unitPrice"`
}

type OrderStatus string

const (
	OrderStatusDraft OrderStatus = "Draft"
	OrderStatusPending OrderStatus = "Pending"
	OrderStatusPaid OrderStatus = "Paid"
	OrderStatusShipped OrderStatus = "Shipped"
	OrderStatusCancelled OrderStatus = "Cancelled"
)

type Order struct {
	Id int `json:"id"`
	CustomerId int `json:"customerId"`
	Customer *Customer `json:"customer,omitempty"`
	Items []OrderItem `json:"items"`
	Subtotal float64 `json:"subtotal"`
	TaxRate float64 `json:"taxRate"`
	Discount float64 `json:"discount"`
	Currency string `json:"currency"`
	Status OrderStatus `json:"status"`
	Note *string `json:"note,omitempty"`
}
