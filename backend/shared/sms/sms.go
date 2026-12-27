package sms

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"strings"

	"github.com/zippyra/backend/shared/devauth"
	"github.com/zippyra/backend/shared/logger"
)

// ErrNotConfigured means no SMS provider is set up, so the code went nowhere.
var ErrNotConfigured = errors.New("SMS is not configured: set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM_PHONE")

type SmsSender interface {
	SendSMS(ctx context.Context, phone, code string) error
}

// LogSmsSender prints the code to the service log. It only works with the local
// development switch (see devauth), because anyone who reads the log can sign in.
type LogSmsSender struct{}

func (l *LogSmsSender) SendSMS(ctx context.Context, phone, code string) error {
	if !devauth.Enabled() {
		return ErrNotConfigured
	}
	logger.Info("[DEV ONLY] login code for %s: %s", logger.MaskPhone(phone), code)
	return nil
}

// TwilioSmsSender sends SMS via Twilio API
type TwilioSmsSender struct {
	AccountSID string
	AuthToken  string
	FromPhone  string
}

func NewTwilioSmsSender() *TwilioSmsSender {
	return &TwilioSmsSender{
		AccountSID: os.Getenv("TWILIO_ACCOUNT_SID"),
		AuthToken:  os.Getenv("TWILIO_AUTH_TOKEN"),
		FromPhone:  os.Getenv("TWILIO_FROM_PHONE"),
	}
}

func (t *TwilioSmsSender) SendSMS(ctx context.Context, phone, code string) error {
	if t.AccountSID == "" || t.AuthToken == "" || t.FromPhone == "" {
		return (&LogSmsSender{}).SendSMS(ctx, phone, code)
	}

	apiURL := fmt.Sprintf("https://api.twilio.com/2010-04-01/Accounts/%s/Messages.json", t.AccountSID)
	data := url.Values{}
	data.Set("To", phone)
	data.Set("From", t.FromPhone)
	data.Set("Body", fmt.Sprintf("Your Zippyra login code is %s", code))

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, apiURL, strings.NewReader(data.Encode()))
	if err != nil {
		return err
	}

	req.SetBasicAuth(t.AccountSID, t.AuthToken)
	req.Header.Add("Content-Type", "application/x-www-form-urlencoded")

	client := &http.Client{}
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("twilio API returned status %d", resp.StatusCode)
	}

	logger.Info("Twilio SMS sent to %s", logger.MaskPhone(phone))
	return nil
}
