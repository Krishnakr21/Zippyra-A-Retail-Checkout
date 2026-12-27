// Package phoneotp sends and checks the one-time codes used to sign in with a
// registered phone number (store staff and Chain HQ).
package phoneotp

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"errors"
	"fmt"
	"math/big"
	"os"
	"time"

	"github.com/zippyra/backend/shared/logger"
	"github.com/zippyra/backend/shared/redis"
	"github.com/zippyra/backend/shared/runenv"
	"github.com/zippyra/backend/shared/sms"
)

const (
	codeTTL          = 5 * time.Minute
	maxAttempts      = 5
	sendWindow       = 15 * time.Minute
	maxSendsPerPhone = 5
	maxSendsPerIP    = 10
)

var (
	ErrRateLimited     = errors.New("too many codes requested")
	ErrExpired         = errors.New("code expired or was never sent")
	ErrInvalid         = errors.New("wrong code")
	ErrTooManyAttempts = errors.New("too many wrong codes")
)

// Service issues codes for one group of users. Codes of different groups never
// mix, because the group name is part of every storage key.
type Service struct {
	group  string
	store  store
	sender sms.SmsSender
}

// New returns a service that keeps codes in Redis, or in memory when rdb is nil.
func New(group string, rdb *redis.Client, sender sms.SmsSender) *Service {
	var st store = newMemoryStore()
	if rdb != nil {
		st = redisStore{rdb}
	}
	return &Service{group: group, store: st, sender: sender}
}

// NewFromEnv connects to REDIS_URL and sends codes with Twilio. On a laptop
// without Redis the codes stay in memory; a deployment needs Redis, because its
// replicas must share them.
func NewFromEnv(group string) (*Service, error) {
	rdb, err := redis.ConnectRedis(os.Getenv("REDIS_URL"))
	if err != nil {
		return nil, fmt.Errorf("connect to redis: %w", err)
	}
	if runenv.IsLocal() && rdb.Ping(context.Background()).Err() != nil {
		logger.Warn("Redis is not running, keeping login codes in memory")
		rdb = nil
	}
	return New(group, rdb, sms.NewTwilioSmsSender()), nil
}

// Send texts a new code to phone. The caller must have checked that the phone
// belongs to an active user.
func (s *Service) Send(ctx context.Context, phone, ip string) error {
	limits := []struct {
		key   string
		limit int64
	}{
		{s.key("sends", phone), maxSendsPerPhone},
		{s.key("sends:ip", ip), maxSendsPerIP},
	}
	for _, l := range limits {
		count, err := s.store.incr(ctx, l.key, sendWindow)
		if err != nil {
			return fmt.Errorf("count sent codes: %w", err)
		}
		if count > l.limit {
			return ErrRateLimited
		}
	}

	n, err := rand.Int(rand.Reader, big.NewInt(1_000_000))
	if err != nil {
		return fmt.Errorf("generate code: %w", err)
	}
	code := fmt.Sprintf("%06d", n.Int64())

	if err := s.store.del(ctx, s.key("attempts", phone)); err != nil {
		return fmt.Errorf("reset attempts: %w", err)
	}
	if err := s.store.set(ctx, s.key("code", phone), hash(code), codeTTL); err != nil {
		return fmt.Errorf("store code: %w", err)
	}
	return s.sender.SendSMS(ctx, phone, code)
}

// Verify checks a code. A correct code works once; after too many wrong ones the
// user has to ask for a new code.
func (s *Service) Verify(ctx context.Context, phone, code string) error {
	stored, err := s.store.get(ctx, s.key("code", phone))
	if err != nil {
		return fmt.Errorf("read code: %w", err)
	}
	if stored == "" {
		return ErrExpired
	}

	attempts, err := s.store.incr(ctx, s.key("attempts", phone), codeTTL)
	if err != nil {
		return fmt.Errorf("count attempts: %w", err)
	}
	if attempts > maxAttempts {
		if err := s.store.del(ctx, s.key("code", phone)); err != nil {
			return fmt.Errorf("discard code: %w", err)
		}
		return ErrTooManyAttempts
	}

	if subtle.ConstantTimeCompare([]byte(stored), []byte(hash(code))) != 1 {
		return ErrInvalid
	}
	if err := s.store.del(ctx, s.key("code", phone), s.key("attempts", phone)); err != nil {
		return fmt.Errorf("discard code: %w", err)
	}
	return nil
}

func (s *Service) key(kind, id string) string {
	return fmt.Sprintf("otp:%s:%s:%s", s.group, kind, id)
}

func hash(code string) string {
	sum := sha256.Sum256([]byte(code))
	return hex.EncodeToString(sum[:])
}
