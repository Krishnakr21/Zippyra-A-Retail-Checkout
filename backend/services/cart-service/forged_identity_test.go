package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/zippyra/backend/shared/devauth"
	"github.com/zippyra/backend/shared/jwt"
)

const testSecret = "cart-test-secret"

func offerAdminRouter(t *testing.T) (http.Handler, *MemoryOfferRepository) {
	t.Helper()
	t.Setenv(devauth.EnvVar, "")
	repo := NewMemoryOfferRepository()
	return SetupRoutes(nil, nil,
		NewOfferAdminHandler(repo, NewOfferCompiler(repo, nil), nil, testSecret),
		NewCouponAdminHandler(repo, NewCouponCompiler(nil), testSecret), nil), repo
}

// Outside local development, X-User-* headers must not identify anyone.
func TestForgedIdentityHeadersAreIgnored(t *testing.T) {
	router, _ := offerAdminRouter(t)
	routes := []struct{ method, path string }{
		{http.MethodPost, "/v1/cart/admin/offers"},
		{http.MethodGet, "/v1/cart/admin/offers"},
		{http.MethodGet, "/v1/cart/admin/offers/o1"},
		{http.MethodPut, "/v1/cart/admin/offers/o1"},
		{http.MethodDelete, "/v1/cart/admin/offers/o1"},
		{http.MethodPost, "/v1/cart/admin/offers/o1/toggle"},
		{http.MethodGet, "/v1/cart/admin/offers/store-001/preview"},
		{http.MethodPost, "/v1/cart/admin/coupons"},
		{http.MethodGet, "/v1/cart/admin/coupons"},
		{http.MethodPut, "/v1/cart/admin/coupons/c1"},
		{http.MethodDelete, "/v1/cart/admin/coupons/c1"},
		{http.MethodPost, "/v1/cart/admin/coupons/c1/toggle"},
	}
	for _, route := range routes {
		r := httptest.NewRequest(route.method, route.path, strings.NewReader("{}"))
		r.Header.Set("X-User-ID", "attacker")
		r.Header.Set("X-User-Role", "OWNER")
		r.Header.Set("X-Chain-ID", "chain-001")
		w := httptest.NewRecorder()
		router.ServeHTTP(w, r)
		if w.Code != http.StatusUnauthorized {
			t.Errorf("%s %s: got %d, want 401", route.method, route.path, w.Code)
		}
	}

	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r.Header.Set("X-User-ID", "attacker")
	r.Header.Set("X-Store-ID", "store-001")
	if user, _, err := (&CartHandler{}).extractAuthContext(r); err == nil {
		t.Errorf("CartHandler accepted forged headers as %q", user)
	}
}

func TestCouponScopeFromToken(t *testing.T) {
	router, _ := offerAdminRouter(t)
	owner := jwt.Claims{UserID: "o", UserType: "CHAIN_HQ", Role: "OWNER", ChainID: "chain-001"}
	manager := jwt.Claims{UserID: "m", UserType: "STAFF", Role: "MANAGER", ChainID: "chain-001", StoreID: "store-001"}
	cashier := jwt.Claims{UserID: "c", UserType: "STAFF", Role: "CASHIER", ChainID: "chain-001", StoreID: "store-001"}
	customer := jwt.Claims{UserID: "x", UserType: "CUSTOMER", Role: "CUSTOMER"}

	cases := []struct {
		name         string
		claims       jwt.Claims
		chain, store string
		want         int
	}{
		{"owner, chain-wide", owner, "chain-001", "", http.StatusCreated},
		{"owner, another chain", owner, "chain-002", "", http.StatusForbidden},
		{"manager, own store", manager, "chain-001", "store-001", http.StatusCreated},
		{"manager, another store", manager, "chain-001", "store-002", http.StatusForbidden},
		{"manager, chain-wide", manager, "chain-001", "", http.StatusForbidden},
		{"cashier", cashier, "chain-001", "store-001", http.StatusUnauthorized},
		{"customer", customer, "chain-001", "store-001", http.StatusUnauthorized},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			token, err := jwt.GenerateToken(&c.claims, testSecret, time.Minute)
			if err != nil {
				t.Fatal(err)
			}
			store := "null"
			if c.store != "" {
				store = `"` + c.store + `"`
			}
			body := `{"chain_id":"` + c.chain + `","store_id":` + store + `,"code":"SAVE10","discount_type":"PERCENT_OFF","discount_value":10,"max_uses_per_customer":1}`
			r := httptest.NewRequest(http.MethodPost, "/v1/cart/admin/coupons", strings.NewReader(body))
			r.Header.Set("Authorization", "Bearer "+token)
			w := httptest.NewRecorder()
			router.ServeHTTP(w, r)
			if w.Code != c.want {
				t.Errorf("got %d, want %d: %s", w.Code, c.want, w.Body)
			}
		})
	}
}
