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

func TestDeletionNeedsStepUpFromToken(t *testing.T) {
	const secret = "compliance-test-secret"
	admin := func(stepUpAt time.Time) *jwt.Claims {
		c := &jwt.Claims{AdminID: "admin-1", UserType: "ADMIN", Role: "SUPER_ADMIN"}
		if !stepUpAt.IsZero() {
			c.StepUpAt = stepUpAt.Unix()
		}
		return c
	}
	cases := []struct {
		name   string
		claims *jwt.Claims
		want   int
	}{
		{"fresh step-up", admin(time.Now()), http.StatusOK},
		{"stale step-up", admin(time.Now().Add(-11 * time.Minute)), http.StatusForbidden},
		{"never stepped up", admin(time.Time{}), http.StatusForbidden},
		{"2FA not finished", &jwt.Claims{AdminID: "admin-1", UserType: "ADMIN_2FA_VERIFY", Role: "SUPER_ADMIN", StepUpAt: time.Now().Unix()}, http.StatusForbidden},
		{"store staff", &jwt.Claims{UserID: "s", UserType: "STAFF", Role: "ADMIN", StepUpAt: time.Now().Unix()}, http.StatusForbidden},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			repo := NewMemoryRepository()
			req, err := NewDPDPRequestService(repo).CreateRequest(context.Background(), "user-1", "CUSTOMER", "DELETION", "")
			if err != nil {
				t.Fatal(err)
			}
			accessHandler := NewAccessFulfillmentHandler(NewAccessExportManager(repo, nil), secret)
			h := NewComplianceHandler(repo, nil, nil, NewDPDPDeletionProcessor(repo, nil), accessHandler, nil, nil, nil, secret)
			router := mux.NewRouter()
			RegisterRoutes(router, h)

			token, err := jwt.GenerateToken(c.claims, secret, time.Minute)
			if err != nil {
				t.Fatal(err)
			}
			// The body claims a step-up every time; it must make no difference.
			r := httptest.NewRequest(http.MethodPost, "/v1/compliance/requests/"+req.ID+"/process-deletion", strings.NewReader(`{"step_up_verified":true}`))
			r.Header.Set("Authorization", "Bearer "+token)
			w := httptest.NewRecorder()
			router.ServeHTTP(w, r)
			if w.Code != c.want {
				t.Errorf("got %d, want %d: %s", w.Code, c.want, w.Body)
			}
		})
	}
}

func TestAccessExportIgnoresRoleHeader(t *testing.T) {
	h := NewAccessFulfillmentHandler(NewAccessExportManager(NewMemoryRepository(), nil), "secret")
	r := httptest.NewRequest(http.MethodPost, "/", nil)
	r.Header.Set("X-User-Role", "ADMIN")
	w := httptest.NewRecorder()
	h.HandleProcessAccessRequest(w, r)
	if w.Code != http.StatusForbidden {
		t.Errorf("got %d, want 403", w.Code)
	}
}

func TestAdminDataNeedsAnAdminToken(t *testing.T) {
	const secret = "compliance-test-secret"
	h := NewComplianceHandler(NewMemoryRepository(), nil, nil, nil, nil, nil, nil, nil, secret)
	router := mux.NewRouter()
	RegisterRoutes(router, h)

	status := func(path string, claims *jwt.Claims) int {
		r := httptest.NewRequest(http.MethodGet, path, nil)
		if claims != nil {
			token, err := jwt.GenerateToken(claims, secret, time.Minute)
			if err != nil {
				t.Fatal(err)
			}
			r.Header.Set("Authorization", "Bearer "+token)
		}
		w := httptest.NewRecorder()
		router.ServeHTTP(w, r)
		return w.Code
	}

	for _, path := range []string{
		"/v1/compliance/requests",
		"/v1/compliance/dpdp/requests",
		"/v1/compliance/irn",
		"/v1/compliance/kyc/incomplete",
		"/v1/compliance/velocity-alerts",
	} {
		if got := status(path, nil); got != http.StatusUnauthorized {
			t.Errorf("%s without a token: got %d, want 401", path, got)
		}
		if got := status(path, &jwt.Claims{UserID: "c1", UserType: "CUSTOMER"}); got != http.StatusForbidden {
			t.Errorf("%s as a customer: got %d, want 403", path, got)
		}
		if got := status(path, &jwt.Claims{AdminID: "a1", UserType: "ADMIN", Role: "SUPPORT"}); got != http.StatusOK {
			t.Errorf("%s as an administrator: got %d, want 200", path, got)
		}
	}
	if got := status("/v1/compliance/requests/mine", &jwt.Claims{UserID: "c1", UserType: "CUSTOMER"}); got != http.StatusOK {
		t.Errorf("own requests as a customer: got %d, want 200", got)
	}
}
