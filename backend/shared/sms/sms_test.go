package sms

import (
	"context"
	"errors"
	"testing"

	"github.com/zippyra/backend/shared/devauth"
)

func TestMissingCredentials(t *testing.T) {
	t.Setenv("ENVIRONMENT", "")
	t.Setenv("APP_ENV", "")
	senders := map[string]SmsSender{
		"log":                &LogSmsSender{},
		"twilio unset":       &TwilioSmsSender{},
		"twilio no from num": &TwilioSmsSender{AccountSID: "AC1", AuthToken: "t"},
	}
	for name, sender := range senders {
		t.Run(name, func(t *testing.T) {
			t.Setenv(devauth.EnvVar, "")
			if err := sender.SendSMS(context.Background(), "+919876543210", "111111"); !errors.Is(err, ErrNotConfigured) {
				t.Errorf("without the dev switch: got %v, want ErrNotConfigured", err)
			}
			t.Setenv(devauth.EnvVar, "true")
			if err := sender.SendSMS(context.Background(), "+919876543210", "111111"); err != nil {
				t.Errorf("with the dev switch: got %v, want nil", err)
			}
		})
	}
}
