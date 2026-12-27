package crypto

import (
	"bytes"
	"encoding/base64"
	"errors"
	"testing"
)

func TestEncryptDecrypt_RoundTrip(t *testing.T) {
	masterKey := "12345678901234567890123456789012"
	plaintext := []byte("secret_webhook_key_or_sap_credentials")

	encrypted, err := Encrypt(plaintext, masterKey)
	if err != nil {
		t.Fatalf("Encrypt failed: %v", err)
	}

	if bytes.Equal(encrypted, plaintext) {
		t.Fatalf("Encrypted ciphertext should not equal plaintext")
	}

	decrypted, err := Decrypt(encrypted, masterKey)
	if err != nil {
		t.Fatalf("Decrypt failed: %v", err)
	}

	if !bytes.Equal(decrypted, plaintext) {
		t.Fatalf("Expected decrypted %s, got %s", plaintext, decrypted)
	}
}

func TestDecrypt_TamperedCiphertext(t *testing.T) {
	masterKey := "12345678901234567890123456789012"
	plaintext := []byte("hello_world")

	encrypted, _ := Encrypt(plaintext, masterKey)
	encrypted[len(encrypted)-1] ^= 0xff // tamper last byte

	_, err := Decrypt(encrypted, masterKey)
	if err == nil {
		t.Fatalf("Expected error when decrypting tampered ciphertext, got nil")
	}
}

func TestGetEncryptionKey_DeploymentNeedsPrivateKey(t *testing.T) {
	private := bytes.Repeat([]byte{7}, 32)
	cases := map[string]struct {
		key  string
		want error
	}{
		"unset":                {"", ErrNoPrivateKey},
		"too short":            {"short", ErrNoPrivateKey},
		"published key":        {devKey[:32], ErrNoPrivateKey},
		"published key base64": {base64.StdEncoding.EncodeToString([]byte(devKey)[:32]), ErrNoPrivateKey},
		"private key":          {base64.StdEncoding.EncodeToString(private), nil},
	}
	t.Setenv("ADMIN_TOTP_ENCRYPTION_KEY", "")
	for name, c := range cases {
		t.Run(name, func(t *testing.T) {
			t.Setenv("ENCRYPTION_MASTER_KEY", c.key)
			t.Setenv("APP_ENV", "pilot")
			if _, err := GetEncryptionKey(""); !errors.Is(err, c.want) {
				t.Errorf("deployed: got %v, want %v", err, c.want)
			}
			t.Setenv("APP_ENV", "")
			if key, err := GetEncryptionKey(""); err != nil || len(key) != 32 {
				t.Errorf("local: got %d bytes, %v", len(key), err)
			}
		})
	}
}
