package main

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/zippyra/backend/shared/devauth"
	"github.com/zippyra/backend/shared/jwt"
)

func TestMadeUpGoogleToken_RefusedOutsideDevelopment(t *testing.T) {
	const token = "mock-google-token-admin@zippyra.com:sub-1"
	validator := &RealGoogleTokenValidator{}
	if _, err := validator.Validate(context.Background(), token); err != nil {
		t.Fatalf("dev switch on: %v", err)
	}

	t.Run("switch off", func(t *testing.T) {
		t.Setenv(devauth.EnvVar, "")
		if _, err := validator.Validate(context.Background(), token); err == nil {
			t.Fatal("a made-up token was accepted")
		}
	})
	t.Run("deployed with the switch on", func(t *testing.T) {
		t.Setenv("APP_ENV", "pilot")
		if _, err := validator.Validate(context.Background(), token); err == nil {
			t.Fatal("a made-up token was accepted")
		}
	})
	t.Run("in Kubernetes with the switch on", func(t *testing.T) {
		t.Setenv("KUBERNETES_SERVICE_HOST", "10.0.0.1")
		if _, err := validator.Validate(context.Background(), token); err == nil {
			t.Fatal("a made-up token was accepted")
		}
	})
}

// The token handed out after Google sign-in proves only the first factor.
func TestRefresh_DoesNotSkipTwoFactor(t *testing.T) {
	repo := NewMemoryRepository()
	admin := &AdminUser{Email: "admin@zippyra.com", Name: "Admin", Role: RoleSuperAdmin, IsActive: true}
	if err := repo.CreateAdmin(context.Background(), admin); err != nil {
		t.Fatal(err)
	}
	router := SetupRoutes(NewAdminAuthHandler(repo, &RealGoogleTokenValidator{}, nil), NewAdminManagementHandler(repo))

	post := func(path, token, body string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(http.MethodPost, path, bytes.NewBufferString(body))
		if token != "" {
			r.Header.Set("Authorization", "Bearer "+token)
		}
		w := httptest.NewRecorder()
		router.ServeHTTP(w, r)
		return w
	}

	w := post("/v1/admin-auth/login/google", "", `{"id_token":"mock-google-token-admin@zippyra.com:sub-1"}`)
	var login struct {
		SetupToken string `json:"setup_token"`
	}
	_ = json.Unmarshal(w.Body.Bytes(), &login)
	if login.SetupToken == "" {
		t.Fatalf("login: got %d %s", w.Code, w.Body.String())
	}
	if w := post("/v1/admin-auth/refresh", login.SetupToken, `{"refresh_token":"x"}`); w.Code != http.StatusUnauthorized {
		t.Fatalf("refresh with a setup token: got %d, want 401", w.Code)
	}

	// A deactivated administrator cannot extend the session either.
	token, err := jwt.GenerateToken(&jwt.Claims{AdminID: admin.ID, UserType: "ADMIN", Role: admin.Role}, jwt.SecretFromEnv(), 1e9*60)
	if err != nil {
		t.Fatal(err)
	}
	if w := post("/v1/admin-auth/refresh", token, `{"refresh_token":"x"}`); w.Code != http.StatusOK {
		t.Fatalf("refresh while active: got %d, want 200", w.Code)
	}
	admin.IsActive = false
	_ = repo.UpdateAdmin(context.Background(), admin)
	if w := post("/v1/admin-auth/refresh", token, `{"refresh_token":"x"}`); w.Code != http.StatusForbidden {
		t.Fatalf("refresh after deactivation: got %d, want 403", w.Code)
	}
}

func TestCreateFirstAdmin(t *testing.T) {
	ctx := context.Background()

	t.Run("creates one super admin", func(t *testing.T) {
		repo := NewMemoryRepository()
		if err := createFirstAdmin(ctx, repo, " Owner@Zippyra.com "); err != nil {
			t.Fatal(err)
		}
		admin, err := repo.GetAdminByEmail(ctx, "owner@zippyra.com")
		if err != nil || admin.Role != RoleSuperAdmin || !admin.IsActive {
			t.Fatalf("got %+v, %v", admin, err)
		}
		// Changing the setting later must not add a second one.
		if err := createFirstAdmin(ctx, repo, "someone-else@zippyra.com"); err != nil {
			t.Fatal(err)
		}
		if _, total, _ := repo.ListAdmins(ctx, "", 1, 10); total != 1 {
			t.Fatalf("got %d administrators, want 1", total)
		}
	})
	t.Run("does nothing when unset", func(t *testing.T) {
		repo := NewMemoryRepository()
		if err := createFirstAdmin(ctx, repo, ""); err != nil {
			t.Fatal(err)
		}
		if _, total, _ := repo.ListAdmins(ctx, "", 1, 10); total != 0 {
			t.Fatalf("got %d administrators, want 0", total)
		}
	})
	t.Run("refuses a domain that could never sign in", func(t *testing.T) {
		if err := createFirstAdmin(ctx, NewMemoryRepository(), "owner@gmail.com"); err == nil {
			t.Fatal("expected an error")
		}
		t.Setenv("ALLOWED_ADMIN_EMAIL_DOMAIN", "gmail.com")
		if err := createFirstAdmin(ctx, NewMemoryRepository(), "owner@gmail.com"); err != nil {
			t.Fatal(err)
		}
	})
}
