package main

import (
	"os"
	"testing"

	"github.com/zippyra/backend/shared/devauth"
)

// Most tests here name the caller in X-User-* headers, which needs the
// local-development switch. forged_identity_test.go covers it being off.
func TestMain(m *testing.M) {
	_ = os.Setenv(devauth.EnvVar, "true")
	os.Exit(m.Run())
}
