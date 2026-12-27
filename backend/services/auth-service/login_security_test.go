package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/zippyra/backend/shared/devauth"
	"github.com/zippyra/backend/shared/jwt"
)

func TestRecoveryEmailNeedsToken(t *testing.T) {
	handler := NewAuthHandler(NewMemoryRepository(), &MockOTPManager{}, &MockGoogleVerifier{})
	router := SetupRoutes(handler)

	for _, path := range []string{"/v1/auth/recovery-email/set", "/v1/auth/recovery-email/confirm"} {
		r := httptest.NewRequest(http.MethodPost, path, strings.NewReader(`{"email":"attacker@example.com","otp":"123456"}`))
		r.Header.Set("X-User-ID", "victim")
		w := httptest.NewRecorder()
		router.ServeHTTP(w, r)
		if w.Code != http.StatusUnauthorized {
			t.Errorf("%s with a forged X-User-ID: got %d, want 401", path, w.Code)
		}
	}

	token, err := jwt.GenerateAccessToken("no-such-user", "device", handler.jwtSecret, time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	r := httptest.NewRequest(http.MethodPost, "/v1/auth/recovery-email/set", strings.NewReader(`{"email":"me@example.com"}`))
	r.Header.Set("Authorization", "Bearer "+token)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, r)
	if w.Code == http.StatusUnauthorized {
		t.Errorf("a fresh token was rejected: %s", w.Body)
	}
}

func TestEmailOTPWithoutCredentials(t *testing.T) {
	sender := &GmailEmailSender{}

	t.Setenv(devauth.EnvVar, "")
	if err := sender.SendEmailOTP(context.Background(), "a@example.com", "123456"); err == nil {
		t.Error("reported success without sending the code")
	}

	t.Setenv(devauth.EnvVar, "true")
	if err := sender.SendEmailOTP(context.Background(), "a@example.com", "123456"); err != nil {
		t.Errorf("local development should fall back to the log: %v", err)
	}
}
