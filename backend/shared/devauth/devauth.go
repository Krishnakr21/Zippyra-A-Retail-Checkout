// Package devauth holds the authentication shortcuts used in local development
// and tests: naming the caller in plain X-User-* headers, and printing login
// codes to the log.
//
// Anyone can set those headers, so the shortcuts are off unless
// ALLOW_INSECURE_DEV_AUTH=true, and they never work in a deployment.
package devauth

import (
	"net/http"
	"os"

	"github.com/zippyra/backend/shared/jwt"
	"github.com/zippyra/backend/shared/runenv"
)

// EnvVar is the opt-in switch.
const EnvVar = "ALLOW_INSECURE_DEV_AUTH"

// Enabled reports whether the shortcuts may be used in this process.
func Enabled() bool {
	return os.Getenv(EnvVar) == "true" && runenv.IsLocal()
}

// HeaderClaims builds claims from the X-User-* headers. It returns nil when the
// shortcuts are off or when the request carries none of the headers.
func HeaderClaims(r *http.Request) *jwt.Claims {
	if !Enabled() {
		return nil
	}
	claims := &jwt.Claims{
		UserID:   r.Header.Get("X-User-ID"),
		UserType: r.Header.Get("X-User-Type"),
		Role:     r.Header.Get("X-User-Role"),
		StoreID:  r.Header.Get("X-Store-ID"),
		ChainID:  r.Header.Get("X-Chain-ID"),
	}
	if claims.UserID == "" && claims.UserType == "" && claims.Role == "" && claims.StoreID == "" && claims.ChainID == "" {
		return nil
	}
	return claims
}
