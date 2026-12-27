package phoneotp

import (
	"context"
	"errors"
	"sync"
	"time"

	goredis "github.com/redis/go-redis/v9"
	"github.com/zippyra/backend/shared/redis"
)

type store interface {
	// incr adds one to a counter that expires ttl after its first use.
	incr(ctx context.Context, key string, ttl time.Duration) (int64, error)
	set(ctx context.Context, key, value string, ttl time.Duration) error
	// get returns "" when the key does not exist.
	get(ctx context.Context, key string) (string, error)
	del(ctx context.Context, keys ...string) error
}

type redisStore struct{ client *redis.Client }

func (r redisStore) incr(ctx context.Context, key string, ttl time.Duration) (int64, error) {
	var count *goredis.IntCmd
	_, err := r.client.TxPipelined(ctx, func(p goredis.Pipeliner) error {
		count = p.Incr(ctx, key)
		p.ExpireNX(ctx, key, ttl)
		return nil
	})
	if err != nil {
		return 0, err
	}
	return count.Val(), nil
}

func (r redisStore) set(ctx context.Context, key, value string, ttl time.Duration) error {
	return r.client.Set(ctx, key, value, ttl).Err()
}

func (r redisStore) get(ctx context.Context, key string) (string, error) {
	value, err := r.client.Get(ctx, key).Result()
	if errors.Is(err, goredis.Nil) {
		return "", nil
	}
	return value, err
}

func (r redisStore) del(ctx context.Context, keys ...string) error {
	return r.client.Del(ctx, keys...).Err()
}

// memoryStore serves tests and local development without Redis.
type memoryStore struct {
	mu      sync.Mutex
	now     func() time.Time
	entries map[string]memoryEntry
}

type memoryEntry struct {
	value     string
	count     int64
	expiresAt time.Time
}

func newMemoryStore() *memoryStore {
	return &memoryStore{now: time.Now, entries: make(map[string]memoryEntry)}
}

// live returns the entry if it has not expired. The caller holds the lock.
func (m *memoryStore) live(key string) (memoryEntry, bool) {
	entry, ok := m.entries[key]
	if ok && !m.now().Before(entry.expiresAt) {
		delete(m.entries, key)
		return memoryEntry{}, false
	}
	return entry, ok
}

func (m *memoryStore) incr(_ context.Context, key string, ttl time.Duration) (int64, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	entry, ok := m.live(key)
	if !ok {
		entry.expiresAt = m.now().Add(ttl)
	}
	entry.count++
	m.entries[key] = entry
	return entry.count, nil
}

func (m *memoryStore) set(_ context.Context, key, value string, ttl time.Duration) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.entries[key] = memoryEntry{value: value, expiresAt: m.now().Add(ttl)}
	return nil
}

func (m *memoryStore) get(_ context.Context, key string) (string, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	entry, _ := m.live(key)
	return entry.value, nil
}

func (m *memoryStore) del(_ context.Context, keys ...string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, key := range keys {
		delete(m.entries, key)
	}
	return nil
}
