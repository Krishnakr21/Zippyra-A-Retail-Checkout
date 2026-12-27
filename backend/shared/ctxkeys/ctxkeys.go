// Package ctxkeys defines the typed request-context keys shared by all services.
//
// Plain string keys can collide between packages, so every service must use
// these constants to store and read authentication data.
package ctxkeys

type key string

const (
	// UserClaims holds the verified JWT claims set by the auth middleware.
	UserClaims key = "user_claims"
	// Claims is the legacy alias some services set alongside UserClaims.
	Claims key = "claims"
	// StepUpVerified is set once a recent 2FA step-up has been checked.
	StepUpVerified key = "step_up_verified"
)
