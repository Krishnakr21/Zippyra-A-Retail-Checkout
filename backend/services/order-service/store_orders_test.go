package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/mux"
	"github.com/zippyra/backend/shared/jwt"
)

func TestStaffOnlyReachOrdersOfTheirStore(t *testing.T) {
	const secret = "sec"
	db := setupTestDB(t)
	defer db.Close()
	repo := NewPostgresRepository(db)
	order := &Order{
		ID: "ord-1", PaymentID: "pay-1", UserID: "customer-1", StoreID: "store-1",
		SubtotalPaise: 5000, TotalPaise: 5000, PaymentMethod: "UPI", SupplyType: "INTRASTATE", Status: StatusCompleted,
	}
	if _, err := repo.CreateOrderAndOutboxTx(context.Background(), order, nil, NewMockRedisExitTokenService(secret), TopicOrderCompleted, []byte("{}")); err != nil {
		t.Fatal(err)
	}

	router := mux.NewRouter()
	RegisterRoutes(router, NewOrderHandler(repo, NewMockRedisExitTokenService(secret), NewMockInvoiceService(repo), secret), nil)

	staff := func(storeID string) *jwt.Claims {
		return &jwt.Claims{UserID: "staff-1", UserType: "STAFF", Role: "MANAGER", StoreID: storeID}
	}
	customer := func(id string) *jwt.Claims { return &jwt.Claims{UserID: id, UserType: "CUSTOMER", Role: "CUSTOMER"} }
	cases := []struct {
		name, method, path string
		claims             *jwt.Claims
		want               int
	}{
		{"own store list", "GET", "/v1/order/store?store_id=store-1", staff("store-1"), 200},
		{"another store's list", "GET", "/v1/order/store?store_id=store-1", staff("store-2"), 403},
		{"customer asks for a store list", "GET", "/v1/order/store?store_id=store-1", customer("customer-1"), 403},
		{"own store order", "GET", "/v1/order/ord-1", staff("store-1"), 200},
		{"another store's order", "GET", "/v1/order/ord-1", staff("store-2"), 404},
		{"the customer's own order", "GET", "/v1/order/ord-1", customer("customer-1"), 200},
		{"another customer's order", "GET", "/v1/order/ord-1", customer("customer-2"), 404},
		{"another store accepts a return", "POST", "/v1/order/ord-1/return/accept", staff("store-2"), 404},
		{"another store rejects a return", "POST", "/v1/order/ord-1/return/reject", staff("store-2"), 404},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			token, err := jwt.GenerateToken(c.claims, secret, time.Minute)
			if err != nil {
				t.Fatal(err)
			}
			r := httptest.NewRequest(c.method, c.path, strings.NewReader("{}"))
			r.Header.Set("Authorization", "Bearer "+token)
			w := httptest.NewRecorder()
			router.ServeHTTP(w, r)
			if w.Code != c.want {
				t.Fatalf("got %d, want %d: %s", w.Code, c.want, w.Body)
			}
			if c.want == http.StatusOK && !strings.Contains(w.Body.String(), "ord-1") {
				t.Errorf("order missing from %s", w.Body)
			}
		})
	}
}
