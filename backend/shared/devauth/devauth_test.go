package devauth

import (
	"net/http/httptest"
	"testing"
)

func TestHeaderClaims(t *testing.T) {
	forged := httptest.NewRequest("GET", "/", nil)
	forged.Header.Set("X-User-ID", "u1")
	forged.Header.Set("X-User-Role", "ADMIN")

	cases := []struct {
		name, flag, environment, appEnv string
		want                            bool
	}{
		{"off by default", "", "", "", false},
		{"opted in locally", "true", "development", "", true},
		{"ignored in the pilot", "true", "", "pilot", false},
		{"ignored in production", "true", "production", "", false},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			t.Setenv(EnvVar, c.flag)
			t.Setenv("ENVIRONMENT", c.environment)
			t.Setenv("APP_ENV", c.appEnv)
			if got := HeaderClaims(forged) != nil; got != c.want {
				t.Errorf("headers accepted = %v, want %v", got, c.want)
			}
		})
	}

	t.Run("no headers means no claims", func(t *testing.T) {
		t.Setenv(EnvVar, "true")
		if HeaderClaims(httptest.NewRequest("GET", "/", nil)) != nil {
			t.Error("expected nil claims for a request without identity headers")
		}
	})
}
