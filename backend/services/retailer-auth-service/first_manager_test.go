package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/zippyra/backend/shared/jwt"
)

// Store staff are registered by their manager; the first manager by an
// administrator, whose token carries no chain and none of the store roles.
func TestAdministratorRegistersFirstManager(t *testing.T) {
	const secret = "dev-secret"
	repo := NewMemoryRepository()
	handler := NewStaffHandler(repo, secret)

	create := func(claims *jwt.Claims, body string) *httptest.ResponseRecorder {
		token, err := jwt.GenerateToken(claims, secret, time.Minute)
		if err != nil {
			t.Fatal(err)
		}
		r := httptest.NewRequest(http.MethodPost, "/v1/retailer-auth/staff", strings.NewReader(body))
		r.Header.Set("Authorization", "Bearer "+token)
		w := httptest.NewRecorder()
		handler.HandleCreateStaff(w, r)
		return w
	}
	admin := &jwt.Claims{AdminID: "admin-1", UserType: "ADMIN", Role: "SUPER_ADMIN"}

	if w := create(admin, `{"store_id":"s1","phone":"+919876543210","name":"Asha","role":"MANAGER"}`); w.Code != http.StatusBadRequest {
		t.Fatalf("without a chain: got %d, want 400", w.Code)
	}
	if w := create(admin, `{"store_id":"s1","chain_id":"c1","phone":"+919876543210","name":"Asha","role":"MANAGER"}`); w.Code != http.StatusCreated {
		t.Fatalf("got %d, want 201: %s", w.Code, w.Body)
	}
	staff, err := repo.GetStaffByPhone(t.Context(), "+919876543210")
	if err != nil || staff.ChainID != "c1" || staff.StoreID != "s1" || staff.CreatedBy == nil || *staff.CreatedBy != "admin-1" {
		t.Fatalf("got %+v, %v", staff, err)
	}

	support := &jwt.Claims{AdminID: "admin-2", UserType: "ADMIN", Role: "SUPPORT"}
	if w := create(support, `{"store_id":"s1","chain_id":"c1","phone":"+919876543211","name":"Ravi","role":"MANAGER"}`); w.Code != http.StatusForbidden {
		t.Fatalf("support: got %d, want 403", w.Code)
	}
	// A manager cannot place staff in another chain by naming it.
	manager := &jwt.Claims{UserID: staff.ID, UserType: "STAFF", Role: "MANAGER", StoreID: "s1", ChainID: "c1"}
	if w := create(manager, `{"store_id":"s1","chain_id":"other","phone":"+919876543212","name":"Meena","role":"CASHIER"}`); w.Code != http.StatusCreated || !strings.Contains(w.Body.String(), `"chain_id":"c1"`) {
		t.Fatalf("manager: got %d %s", w.Code, w.Body)
	}
}
