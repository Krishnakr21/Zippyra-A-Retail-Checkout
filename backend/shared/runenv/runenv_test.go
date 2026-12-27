package runenv

import "testing"

func TestIsLocal(t *testing.T) {
	cases := []struct {
		environment, appEnv string
		want                bool
	}{
		{"", "", true},
		{"development", "", true},
		{"Test", "local", true},
		{"", "pilot", false},
		{"development", "pilot", false},
		{"staging", "", false},
		{"production", "development", false},
	}
	for _, c := range cases {
		t.Setenv("ENVIRONMENT", c.environment)
		t.Setenv("APP_ENV", c.appEnv)
		if got := IsLocal(); got != c.want {
			t.Errorf("ENVIRONMENT=%q APP_ENV=%q: got %v, want %v", c.environment, c.appEnv, got, c.want)
		}
	}
}

func TestKubernetesIsNeverLocal(t *testing.T) {
	t.Setenv("ENVIRONMENT", "")
	t.Setenv("APP_ENV", "")
	t.Setenv("KUBERNETES_SERVICE_HOST", "10.0.0.1")
	if IsLocal() {
		t.Error("a pod without ENVIRONMENT or APP_ENV must not count as local")
	}
}
