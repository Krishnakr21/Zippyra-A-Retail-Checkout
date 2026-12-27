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
	r.Header.Set("X-User-Type", "SYSTEM")
	r.Header.Set("X-User-Role", "MANAGER")
	r.Header.Set("X-Store-ID", "store-001")
	r.Header.Set("X-Chain-ID", "chain-001")
	r.Header.Set("X-Internal-Service", "admin-store-service")

	if (&InternalAdminWriteHandler{}).requireSystem(r) {
		t.Error("internal write endpoints accepted forged headers")
	}
	if (&SelfManageHandler{}).requireManagerForStore(r, "store-001") {
		t.Error("SelfManageHandler accepted forged headers")
	}
}
