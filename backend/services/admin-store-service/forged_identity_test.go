package main

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/zippyra/backend/shared/devauth"
)

// Outside local development, X-User-* headers must not identify anyone.
func TestForgedIdentityHeadersAreIgnored(t *testing.T) {
	t.Setenv(devauth.EnvVar, "")

	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r.Header.Set("X-User-ID", "attacker")
	r.Header.Set("X-User-Type", "ADMIN")
	r.Header.Set("X-User-Role", "ADMIN")
	r.Header.Set("X-Store-ID", "store-001")
	r.Header.Set("X-Chain-ID", "chain-001")
	r.Header.Set("X-Internal-Service", "admin-store-service")

	if claims := (&ChainHandler{}).requireAdmin(r); claims != nil {
		t.Errorf("ChainHandler accepted forged headers as %+v", claims)
	}
	if claims := (&StoreAdminHandler{}).requireAdmin(r); claims != nil {
		t.Errorf("StoreAdminHandler accepted forged headers as %+v", claims)
	}
}
