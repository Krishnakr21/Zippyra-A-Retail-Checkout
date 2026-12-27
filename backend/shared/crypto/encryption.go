package crypto

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"io"
	"os"

	"github.com/zippyra/backend/shared/runenv"
)

// devKey is only for local development: it is published in this repository.
const devKey = "zippyra-dev-totp-encryption-key32"

// ErrNoPrivateKey is returned when a deployed service has no usable key.
var ErrNoPrivateKey = errors.New("ENCRYPTION_MASTER_KEY must be a private 32-byte key (openssl rand -base64 32) outside local development")

// GetEncryptionKey returns customKey, ENCRYPTION_MASTER_KEY or
// ADMIN_TOTP_ENCRYPTION_KEY, whichever is set first. The key is 32 bytes, plain
// or base64. Only local development may run without one.
func GetEncryptionKey(customKey string) ([]byte, error) {
	keyStr := customKey
	if keyStr == "" {
		keyStr = os.Getenv("ENCRYPTION_MASTER_KEY")
	}
	if keyStr == "" {
		keyStr = os.Getenv("ADMIN_TOTP_ENCRYPTION_KEY")
	}

	fallback := []byte(devKey)[:32]
	key, err := base64.StdEncoding.DecodeString(keyStr)
	if err != nil || len(key) != 32 {
		key = []byte(keyStr)
	}
	if len(key) == 32 && !bytes.Equal(key, fallback) {
		return key, nil
	}
	if !runenv.IsLocal() {
		return nil, ErrNoPrivateKey
	}
	return fallback, nil
}

func Encrypt(data []byte, customKey string) ([]byte, error) {
	key, err := GetEncryptionKey(customKey)
	if err != nil {
		return nil, err
	}

	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}

	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}

	nonce := make([]byte, gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return nil, err
	}

	ciphertext := gcm.Seal(nonce, nonce, data, nil)
	return ciphertext, nil
}

func Decrypt(ciphertext []byte, customKey string) ([]byte, error) {
	key, err := GetEncryptionKey(customKey)
	if err != nil {
		return nil, err
	}

	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}

	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}

	nonceSize := gcm.NonceSize()
	if len(ciphertext) < nonceSize {
		return nil, errors.New("ciphertext too short")
	}

	nonce, ciphertextData := ciphertext[:nonceSize], ciphertext[nonceSize:]
	plaintext, err := gcm.Open(nil, nonce, ciphertextData, nil)
	if err != nil {
		return nil, err
	}

	return plaintext, nil
}
