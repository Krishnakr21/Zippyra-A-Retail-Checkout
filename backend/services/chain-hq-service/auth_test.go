package main

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/zippyra/backend/shared/errors"
	"github.com/zippyra/backend/shared/phoneotp"
)

// inbox records the codes that would have been texted.
type inbox struct{ codes []string }

func (i *inbox) SendSMS(_ context.Context, _, code string) error {
	i.codes = append(i.codes, code)
	return nil
}

func TestOTPSend_UnregisteredPhone_Returns403UserNotRegistered(t *testing.T) {
	repo := NewMemoryRepository()
	texts := &inbox{}
	handler := NewAuthHandler(repo, phoneotp.New("chain_hq", nil, texts))

	body, _ := json.Marshal(SendOTPRequest{Phone: "+919999999999"})
	req := httptest.NewRequest("POST", "/v1/chain-hq/otp/send", bytes.NewReader(body))
	w := httptest.NewRecorder()

	handler.HandleSendOTP(w, req)

	if w.Code != http.StatusForbidden {
		t.Fatalf("expected status 403, got %d", w.Code)
	}

	var resp errors.ErrorResponse
	_ = json.Unmarshal(w.Body.Bytes(), &resp)
	if resp.Error.Code != CodeChainHQUserNotRegistered {
		t.Fatalf("expected error code CHAIN_HQ_USER_NOT_REGISTERED, got %s", resp.Error.Code)
	}
	if len(texts.codes) != 0 {
		t.Fatal("no code may be sent to an unregistered phone")
	}
}

func TestOTPVerify_ValidCredentials_ReturnsTokens(t *testing.T) {
	repo := NewMemoryRepository()
	texts := &inbox{}
	handler := NewAuthHandler(repo, phoneotp.New("chain_hq", nil, texts))

	user := &ChainHQUser{
		ChainID:  "chain-001",
		Phone:    "+919876543210",
		Name:     "Chain Owner",
		Role:     RoleOwner,
		IsActive: true,
	}
	_ = repo.CreateUser(context.Background(), user)

	verify := func(code string) *httptest.ResponseRecorder {
		body, _ := json.Marshal(VerifyOTPRequest{Phone: user.Phone, OTP: code})
		w := httptest.NewRecorder()
		handler.HandleVerifyOTP(w, httptest.NewRequest("POST", "/v1/chain-hq/otp/verify", bytes.NewReader(body)))
		return w
	}

	// The old test code must not open an account.
	if w := verify("123456"); w.Code != http.StatusBadRequest {
		t.Fatalf("code that was never sent: expected 400, got %d", w.Code)
	}

	body, _ := json.Marshal(SendOTPRequest{Phone: user.Phone})
	sent := httptest.NewRecorder()
	handler.HandleSendOTP(sent, httptest.NewRequest("POST", "/v1/chain-hq/otp/send", bytes.NewReader(body)))
	if sent.Code != http.StatusOK || len(texts.codes) != 1 {
		t.Fatalf("send: got status %d and %d codes", sent.Code, len(texts.codes))
	}
	if strings.Contains(sent.Body.String(), texts.codes[0]) {
		t.Fatal("the response must not contain the code")
	}

	w := verify(texts.codes[0])

	if w.Code != http.StatusOK {
		t.Fatalf("expected status 200, got %d. Body: %s", w.Code, w.Body.String())
	}

	var resp map[string]interface{}
	_ = json.Unmarshal(w.Body.Bytes(), &resp)
	if resp["access_token"] == nil || resp["access_token"] == "" {
		t.Fatalf("expected valid access_token in response")
	}
}
