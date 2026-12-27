package main

import (
	"os"
	"testing"

	"github.com/zippyra/backend/shared/devauth"
)

// Most tests here sign in with a made-up Google token, which only works while
// the local development switch is on.
func TestMain(m *testing.M) {
	os.Setenv(devauth.EnvVar, "true")
	os.Exit(m.Run())
}
