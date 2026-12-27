package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/zippyra/backend/shared/jwt"
)

func TestRequireAdmin(t *testing.T) {
	const secret = "test-secret"
	admin := func(role string) *jwt.Claims {
		return &jwt.Claims{UserType: "ADMIN", AdminID: "admin-1", Role: role}
	}
	cases := []struct {
		name        string
		claims      *jwt.Claims
		read, write int
	}{
		{"no token", nil, 401, 401},
		{"super admin", admin("SUPER_ADMIN"), 200, 200},
		{"platform admin", admin("PLATFORM_ADMIN"), 200, 200},
		{"support is read-only", admin("SUPPORT"), 200, 403},
		{"before the 2FA code", &jwt.Claims{UserType: "ADMIN_2FA_VERIFY", AdminID: "admin-1", Role: "SUPER_ADMIN"}, 403, 403},
		{"store manager", &jwt.Claims{UserType: "STAFF", UserID: "s1", Role: "MANAGER"}, 403, 403},
		{"chain owner", &jwt.Claims{UserType: "CHAIN_HQ", UserID: "o1", Role: "OWNER"}, 403, 403},
		{"role alone is not enough", &jwt.Claims{UserID: "u1", Role: "SUPER_ADMIN"}, 403, 403},
	}

	handler := RequireAdmin(secret)(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			for method, want := range map[string]int{http.MethodGet: c.read, http.MethodPost: c.write} {
				r := httptest.NewRequest(method, "/", nil)
				if c.claims != nil {
					token, err := jwt.GenerateToken(c.claims, secret, time.Minute)
					if err != nil {
						t.Fatal(err)
					}
					r.Header.Set("Authorization", "Bearer "+token)
				}
				w := httptest.NewRecorder()
				handler.ServeHTTP(w, r)
				if w.Code != want {
					t.Errorf("%s: got %d, want %d", method, w.Code, want)
				}
			}
		})
	}
}
