package main

import (
	"context"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/mux"
	"github.com/zippyra/backend/shared/jwt"
)

func TestStaffOnlyWorkInTheirOwnStore(t *testing.T) {
	const secret = "sec"
	db, repo := setupWarehouseTestDB(t)
	defer db.Close()
	grn := &GoodsReceivedNote{StoreID: "store-1", ReceivedBy: "staff-1", Status: GRNStatusQCPending}
	if err := repo.CreateGRN(context.Background(), grn, []GRNLineItem{{Barcode: "8901030012345", QtyReceived: 4, QCStatus: QCStatusPending}}); err != nil {
		t.Fatal(err)
	}

	router := mux.NewRouter()
	RegisterRoutes(router, NewPOHandler(repo), NewGRNHandler(repo, nil, nil, nil), NewTransferHandler(repo, nil, nil), db, secret)

	newPO := `{"store_id":"store-1","vendor_name":"Acme","items":[{"barcode":"8901030012345","qty_ordered":5}]}`
	cases := []struct {
		name, method, path, body, storeID, userType string
		want                                        int
	}{
		{"read own goods receipt", "GET", "/v1/warehouse/grn/" + grn.ID, "", "store-1", "STAFF", 200},
		{"read another store's goods receipt", "GET", "/v1/warehouse/grn/" + grn.ID, "", "store-2", "STAFF", 404},
		{"order for own store", "POST", "/v1/warehouse/po", newPO, "store-1", "STAFF", 201},
		{"order for another store", "POST", "/v1/warehouse/po", newPO, "store-2", "STAFF", 403},
		{"customer orders stock", "POST", "/v1/warehouse/po", newPO, "store-1", "CUSTOMER", 403},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			token, err := jwt.GenerateToken(&jwt.Claims{UserID: "u1", UserType: c.userType, StoreID: c.storeID, Role: "MANAGER"}, secret, time.Minute)
			if err != nil {
				t.Fatal(err)
			}
			r := httptest.NewRequest(c.method, c.path, strings.NewReader(c.body))
			r.Header.Set("Authorization", "Bearer "+token)
			w := httptest.NewRecorder()
			router.ServeHTTP(w, r)
			if w.Code != c.want {
				t.Errorf("got %d, want %d: %s", w.Code, c.want, w.Body)
			}
		})
	}
}
