package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/zippyra/backend/shared/jwt"
)

func statusFor(t *testing.T, guard func(http.Handler) http.Handler, claims *jwt.Claims, url string) int {
	t.Helper()
	const secret = "test-secret"
	token, err := jwt.GenerateToken(claims, secret, time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	r := httptest.NewRequest(http.MethodGet, url, nil)
	r.Header.Set("Authorization", "Bearer "+token)
	w := httptest.NewRecorder()
	ok := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusOK) })
	AuthMiddleware(secret)(guard(ok)).ServeHTTP(w, r)
	return w.Code
}

func TestRequireStoreAccess(t *testing.T) {
	staff := &jwt.Claims{UserType: "STAFF", UserID: "s1", StoreID: "store-1", ChainID: "chain-1", Role: "MANAGER"}
	owner := &jwt.Claims{UserType: "CHAIN_HQ", UserID: "o1", ChainID: "chain-1", Role: "OWNER"}
	cases := []struct {
		name   string
		claims *jwt.Claims
		query  string
		want   int
	}{
		{"staff, own store", staff, "?store_id=store-1&chain_id=chain-1", 200},
		{"staff, no store named", staff, "", 200},
		{"staff, another store", staff, "?store_id=store-2", 403},
		{"staff, another chain", staff, "?chain_id=chain-2", 403},
		{"owner, a store", owner, "?store_id=store-2", 200},
		{"owner, another chain", owner, "?chain_id=chain-2", 403},
		{"admin", &jwt.Claims{UserType: "ADMIN", AdminID: "a1"}, "?store_id=store-2", 200},
		{"service", &jwt.Claims{UserType: "SYSTEM"}, "?store_id=store-2", 200},
		{"customer", &jwt.Claims{UserType: "CUSTOMER", UserID: "c1", StoreID: "store-1"}, "?store_id=store-1", 403},
		{"no type", &jwt.Claims{UserID: "c1"}, "", 403},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if got := statusFor(t, RequireStoreAccess, c.claims, "/"+c.query); got != c.want {
				t.Errorf("got %d, want %d", got, c.want)
			}
		})
	}
}

func TestRequireSystem(t *testing.T) {
	for userType, want := range map[string]int{"SYSTEM": 200, "STAFF": 403, "ADMIN": 403, "CUSTOMER": 403, "": 403} {
		if got := statusFor(t, RequireSystem, &jwt.Claims{UserType: userType, UserID: "u1"}, "/"); got != want {
			t.Errorf("%q: got %d, want %d", userType, got, want)
		}
	}
}
