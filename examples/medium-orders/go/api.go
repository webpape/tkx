func RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/orders", requireAuth(listOrders))
	mux.HandleFunc("GET /api/orders/{id}", requireAuth(getOrder))
	mux.HandleFunc("POST /api/orders", requireAuth(createOrder))
	mux.HandleFunc("PATCH /api/orders/{id}", requireAuth(updateOrder))
	mux.HandleFunc("DELETE /api/orders/{id}", requireAuth(deleteOrder))
	mux.HandleFunc("GET /api/customers", requireAuth(listCustomers))
	mux.HandleFunc("GET /api/customers/{id}", requireAuth(getCustomer))
	mux.HandleFunc("POST /api/customers", requireAuth(createCustomer))
	mux.HandleFunc("GET /api/orders/{id}/items", requireAuth(listOrderItems))
	mux.HandleFunc("POST /api/orders/{id}/items", requireAuth(createOrderItem))
}

func listOrders(w http.ResponseWriter, r *http.Request) {
	w.WriteHeader(http.StatusOK)
}

func getOrder(w http.ResponseWriter, r *http.Request) {
	w.WriteHeader(http.StatusOK)
}

func createOrder(w http.ResponseWriter, r *http.Request) {
	w.WriteHeader(http.StatusCreated)
}

func updateOrder(w http.ResponseWriter, r *http.Request) {
	w.WriteHeader(http.StatusOK)
}

func deleteOrder(w http.ResponseWriter, r *http.Request) {
	w.WriteHeader(http.StatusNoContent)
}

func listCustomers(w http.ResponseWriter, r *http.Request) {
	w.WriteHeader(http.StatusOK)
}

func getCustomer(w http.ResponseWriter, r *http.Request) {
	w.WriteHeader(http.StatusOK)
}

func createCustomer(w http.ResponseWriter, r *http.Request) {
	w.WriteHeader(http.StatusCreated)
}

func listOrderItems(w http.ResponseWriter, r *http.Request) {
	w.WriteHeader(http.StatusOK)
}

func createOrderItem(w http.ResponseWriter, r *http.Request) {
	w.WriteHeader(http.StatusCreated)
}
