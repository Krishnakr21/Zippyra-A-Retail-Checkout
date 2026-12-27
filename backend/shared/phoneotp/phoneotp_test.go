package phoneotp

import (
	"context"
	"errors"
	"os"
	"testing"
	"time"

	"github.com/zippyra/backend/shared/redis"
)

const phone = "+919876543210"

type inbox struct {
	last string
	err  error
}

func (i *inbox) SendSMS(_ context.Context, _, code string) error {
	i.last = code
	return i.err
}

// otherThan returns a well-formed code that differs from code.
func otherThan(code string) string {
	if code == "123456" {
		return "654321"
	}
	return "123456"
}

func mustSend(t *testing.T, s *Service) {
	t.Helper()
	if err := s.Send(context.Background(), phone, "10.0.0.1"); err != nil {
		t.Fatalf("send: %v", err)
	}
}

func expectVerify(t *testing.T, s *Service, code string, want error) {
	t.Helper()
	if err := s.Verify(context.Background(), phone, code); !errors.Is(err, want) {
		t.Fatalf("verify: got %v, want %v", err, want)
	}
}

// eachStore runs the test in memory, and in Redis when TEST_REDIS_ADDR is set.
func eachStore(t *testing.T, test func(t *testing.T, s *Service, in *inbox)) {
	t.Run("memory", func(t *testing.T) {
		in := &inbox{}
		test(t, New("test", nil, in), in)
	})
	t.Run("redis", func(t *testing.T) {
		addr := os.Getenv("TEST_REDIS_ADDR")
		if addr == "" {
			t.Skip("TEST_REDIS_ADDR is not set")
		}
		rdb, err := redis.ConnectRedis(addr)
		if err != nil {
			t.Fatal(err)
		}
		in := &inbox{}
		test(t, New("test:"+t.Name()+time.Now().String(), rdb, in), in)
	})
}

func TestCodeWorksOnce(t *testing.T) {
	eachStore(t, func(t *testing.T, s *Service, in *inbox) {
		expectVerify(t, s, "123456", ErrExpired) // nothing sent yet
		mustSend(t, s)
		expectVerify(t, s, otherThan(in.last), ErrInvalid)
		expectVerify(t, s, in.last, nil)
		expectVerify(t, s, in.last, ErrExpired)
	})
}

func TestFiveWrongCodesDiscardTheCode(t *testing.T) {
	eachStore(t, func(t *testing.T, s *Service, in *inbox) {
		mustSend(t, s)
		for range maxAttempts {
			expectVerify(t, s, otherThan(in.last), ErrInvalid)
		}
		expectVerify(t, s, in.last, ErrTooManyAttempts)
		expectVerify(t, s, in.last, ErrExpired)

		mustSend(t, s) // a new code starts from zero
		expectVerify(t, s, in.last, nil)
	})
}

func TestSendingIsLimitedPerPhone(t *testing.T) {
	eachStore(t, func(t *testing.T, s *Service, _ *inbox) {
		for range maxSendsPerPhone {
			mustSend(t, s)
		}
		if err := s.Send(context.Background(), phone, "10.0.0.2"); !errors.Is(err, ErrRateLimited) {
			t.Fatalf("got %v, want ErrRateLimited", err)
		}
	})
}

func TestCodeExpires(t *testing.T) {
	in := &inbox{}
	s := New("test", nil, in)
	mustSend(t, s)
	s.store.(*memoryStore).now = func() time.Time { return time.Now().Add(codeTTL) }
	expectVerify(t, s, in.last, ErrExpired)
}

func TestDeliveryFailureIsReported(t *testing.T) {
	failure := errors.New("no signal")
	s := New("test", nil, &inbox{err: failure})
	if err := s.Send(context.Background(), phone, "10.0.0.1"); !errors.Is(err, failure) {
		t.Fatalf("got %v, want the delivery error", err)
	}
}

func TestUnreachableRedisFailsClosed(t *testing.T) {
	rdb, err := redis.ConnectRedis("127.0.0.1:1")
	if err != nil {
		t.Fatal(err)
	}
	s := New("test", rdb, &inbox{})
	if err := s.Send(context.Background(), phone, "10.0.0.1"); err == nil {
		t.Fatal("send must fail without Redis")
	}
	if err := s.Verify(context.Background(), phone, "123456"); err == nil {
		t.Fatal("verify must fail without Redis")
	}
}
