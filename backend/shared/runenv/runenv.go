// Package runenv answers one question: is this process running on a
// developer's machine (or in tests), or is it deployed somewhere?
package runenv

import (
	"os"
	"strings"
)

// IsLocal reports whether the service runs locally. Deployments identify
// themselves through ENVIRONMENT or APP_ENV (Kubernetes sets APP_ENV), so both
// must be unset or name a local environment.
func IsLocal() bool {
	return isLocalName(os.Getenv("ENVIRONMENT")) && isLocalName(os.Getenv("APP_ENV"))
}

func isLocalName(name string) bool {
	switch strings.ToLower(strings.TrimSpace(name)) {
	case "", "development", "dev", "local", "test":
		return true
	}
	return false
}
