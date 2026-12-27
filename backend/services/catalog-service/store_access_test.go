package main

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/zippyra/backend/shared/jwt"
)

const accessTestSecret = "catalog-access-test-secret-32-bytes!"

func accessToken(t *testing.T, claims jwt.Claims) string {
	t.Helper()
	token, err := jwt.GenerateToken(&claims, accessTestSecret, time.Hour)
	if err != nil {
		t.Fatalf("sign token: %v", err)
	}
	return token
}

func TestProductAdmin_StaysInsideOwnStoreAndChain(t *testing.T) {
	repo := NewMemoryRepository()
	for _, p := range []*Product{
		{ID: "p-a1", StoreID: "store-a1", ChainID: "chain-a", Barcode: "8901030000018", Name: "A1"},
		{ID: "p-a2", StoreID: "store-a2", ChainID: "chain-a", Barcode: "8901030000025", Name: "A2"},
		{ID: "p-b1", StoreID: "store-b1", ChainID: "chain-b", Barcode: "8901030000032", Name: "B1"},
	} {
		if err := repo.CreateProduct(context.Background(), p); err != nil {
			t.Fatal(err)
		}
	}
	admin := NewAdminCatalogHandler(repo, &MockCacheManager{}, &MockSearchEngine{}, nil, nil, accessTestSecret)
	customer := NewCatalogHandler(repo, &MockCacheManager{}, &MockSearchEngine{}, nil, accessTestSecret)
	router := SetupRoutes(customer, admin, nil)

	staff := accessToken(t, jwt.Claims{UserID: "s1", UserType: "STAFF", Role: "MANAGER", StoreID: "store-a1", ChainID: "chain-a"})
	hq := accessToken(t, jwt.Claims{UserID: "h1", UserType: "CHAIN_HQ", ChainID: "chain-a"})
	operator := accessToken(t, jwt.Claims{UserID: "a1", UserType: "ADMIN", AdminID: "a1"})
	shopper := accessToken(t, jwt.Claims{UserID: "c1", UserType: "CUSTOMER"})

	tests := []struct {
		name, method, path, token string
		want, products            int
	}{
		{"no login", "GET", "/v1/catalog/admin/products?store_id=store-a1", "", 401, 0},
		{"customer", "GET", "/v1/catalog/admin/products?store_id=store-a1", shopper, 403, 0},
		{"staff, own store", "GET", "/v1/catalog/admin/products?store_id=store-a1", staff, 200, 1},
		{"staff, other store", "GET", "/v1/catalog/admin/products?store_id=store-a2", staff, 403, 0},
		{"HQ, whole chain", "GET", "/v1/catalog/admin/products?chain_id=chain-a", hq, 200, 2},
		{"HQ, store of another chain", "GET", "/v1/catalog/admin/products?store_id=store-b1", hq, 200, 0},
		{"HQ, other chain", "GET", "/v1/catalog/admin/products?chain_id=chain-b", hq, 403, 0},
		{"admin, any store", "GET", "/v1/catalog/admin/products?store_id=store-b1", operator, 200, 1},
		{"staff changes another store", "PUT", "/v1/catalog/admin/products/p-a2", staff, 403, 0},
		{"staff deletes in another store", "DELETE", "/v1/catalog/admin/products/p-a2", staff, 403, 0},
		{"staff creates in another store", "POST", "/v1/catalog/admin/products", staff, 403, 0},
		{"staff changes own store", "PUT", "/v1/catalog/admin/products/p-a1", staff, 200, 0},
		{"rebuild search without login", "POST", "/v1/catalog/admin/reindex?store_id=store-a1", "", 401, 0},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			req := httptest.NewRequest(tt.method, tt.path, strings.NewReader(`{"store_id":"store-a2","name":"New"}`))
			if tt.token != "" {
				req.Header.Set("Authorization", "Bearer "+tt.token)
			}
			rr := httptest.NewRecorder()
			router.ServeHTTP(rr, req)
			if rr.Code != tt.want {
				t.Fatalf("got %d, want %d: %s", rr.Code, tt.want, rr.Body.String())
			}
			if tt.method == http.MethodGet && tt.want == 200 {
				var body struct{ Products []Product }
				if err := json.Unmarshal(rr.Body.Bytes(), &body); err != nil {
					t.Fatal(err)
				}
				if len(body.Products) != tt.products {
					t.Fatalf("got %d products, want %d", len(body.Products), tt.products)
				}
			}
		})
	}
}
