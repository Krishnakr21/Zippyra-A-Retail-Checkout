package jwt

import (
	"errors"
	"testing"
	"time"
)

func TestPublishedSecretRefusedInDeployments(t *testing.T) {
	t.Setenv("ENVIRONMENT", "")
	t.Setenv("APP_ENV", "")
	local, err := GenerateToken(&Claims{UserID: "u"}, "", time.Minute)
	if err != nil {
		t.Fatalf("local development should fall back to the dev key: %v", err)
	}

	t.Setenv("APP_ENV", "pilot")
	for _, secret := range []string{"", devSecret} {
		if _, err := GenerateToken(&Claims{UserID: "u"}, secret, time.Minute); !errors.Is(err, ErrInsecureSecret) {
			t.Errorf("signing with %q: got %v", secret, err)
		}
		if _, err := ParseAndVerifyToken(local, secret); !errors.Is(err, ErrInsecureSecret) {
			t.Errorf("verifying with %q: got %v", secret, err)
		}
	}
	if _, err := GenerateToken(&Claims{UserID: "u"}, "a-private-value", time.Minute); err != nil {
		t.Errorf("private key refused: %v", err)
	}
}

func TestHasFreshStepUp(t *testing.T) {
	const maxAge = STEP_UP_FRESHNESS_MINUTES * time.Minute
	for name, c := range map[string]struct {
		claims *Claims
		want   bool
	}{
		"nil":    {nil, false},
		"never":  {&Claims{}, false},
		"recent": {&Claims{StepUpAt: time.Now().Add(-5 * time.Minute).Unix()}, true},
		"old":    {&Claims{StepUpAt: time.Now().Add(-11 * time.Minute).Unix()}, false},
		"future": {&Claims{StepUpAt: time.Now().Add(time.Hour).Unix()}, false},
	} {
		if got := c.claims.HasFreshStepUp(maxAge); got != c.want {
			t.Errorf("%s: got %v, want %v", name, got, c.want)
		}
	}
}
