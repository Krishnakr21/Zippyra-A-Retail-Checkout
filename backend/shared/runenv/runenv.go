// Package runenv answers one question: is this process running on a
// developer's machine (or in tests), or is it deployed somewhere?
package runenv

import (
	"os"
	"strings"
)

// IsLocal reports whether the service runs locally. Deployments identify
// themselves through ENVIRONMENT or APP_ENV, so both must be unset or name a
// local environment. Kubernetes sets KUBERNETES_SERVICE_HOST in every pod, which
// covers a deployment that forgot to set either of them.
func IsLocal() bool {
	if os.Getenv("KUBERNETES_SERVICE_HOST") != "" {
		return false
	}
	return isLocalName(os.Getenv("ENVIRONMENT")) && isLocalName(os.Getenv("APP_ENV"))
}

func isLocalName(name string) bool {
	switch strings.ToLower(strings.TrimSpace(name)) {
	case "", "development", "dev", "local", "test":
		return true
	}
	return false
}
