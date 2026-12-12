package security

import (
	"net"
	"net/http"
	"net/netip"
	"strings"
	"sync"
	"time"
)

// Rate limiter (in-memory), ported from src/lib/security/rate-limit.ts and
// generalized behind a pluggable store so every abuse-prone endpoint (contact,
// sentinel, AI Pulse) shares one bounded, distributed-ready limiter.

// RateLimitResult is the outcome of a single rate-limit check.
type RateLimitResult struct {
	Allowed      bool
	Remaining    int
	RetryAfterMs int64
}

// RateLimitStore is the pluggable backend behind EnforceRateLimit. The default
// is a bounded in-memory store suitable for a single instance; a distributed
// backend (e.g. Redis) can implement this interface and be installed with
// SetRateLimitStore for multi-instance deployments behind a load balancer.
type RateLimitStore interface {
	// Take records one hit against bucketKey and reports whether it is within
	// limit. windowMs is the bucket lifetime; now is the current unix-millis.
	Take(bucketKey string, limit int, windowMs, now int64) RateLimitResult
}

type rateEntry struct {
	count   int
	resetAt int64
}

// memoryStore is a bounded in-memory RateLimitStore. It evicts expired buckets
// and, when still over capacity, the soonest-expiring buckets, so memory stays
// bounded even under a key-space flood (e.g. spoofed X-Forwarded-For values).
type memoryStore struct {
	mu         sync.Mutex
	store      map[string]*rateEntry
	maxBuckets int
}

func newMemoryStore(maxBuckets int) *memoryStore {
	return &memoryStore{store: map[string]*rateEntry{}, maxBuckets: maxBuckets}
}

// Take implements RateLimitStore.
func (l *memoryStore) Take(bucketKey string, limit int, windowMs, now int64) RateLimitResult {
	l.mu.Lock()
	defer l.mu.Unlock()

	if e, ok := l.store[bucketKey]; !ok || e.resetAt <= now {
		l.store[bucketKey] = &rateEntry{count: 1, resetAt: now + windowMs}
		l.evictLocked(now)
		return RateLimitResult{Allowed: true, Remaining: max(limit-1, 0), RetryAfterMs: windowMs}
	}

	e := l.store[bucketKey]
	e.count++
	if e.count > limit {
		return RateLimitResult{Allowed: false, Remaining: 0, RetryAfterMs: retryMs(e.resetAt - now)}
	}
	return RateLimitResult{Allowed: true, Remaining: max(limit-e.count, 0), RetryAfterMs: retryMs(e.resetAt - now)}
}

var (
	storeMu      sync.RWMutex
	defaultStore RateLimitStore = newMemoryStore(4096)
)

// SetRateLimitStore installs a custom (e.g. distributed) backend. Passing nil
// restores the default bounded in-memory store. Safe for concurrent use.
func SetRateLimitStore(s RateLimitStore) {
	storeMu.Lock()
	defer storeMu.Unlock()
	if s == nil {
		defaultStore = newMemoryStore(4096)
		return
	}
	defaultStore = s
}

func currentStore() RateLimitStore {
	storeMu.RLock()
	defer storeMu.RUnlock()
	return defaultStore
}

// EnforceRateLimit records a hit for scope:key against the active store and
// returns whether the bucket is allowed and retry info.
func EnforceRateLimit(scope, key string, limit int, window time.Duration) (allowed bool, remaining int, retryAfterMs int64) {
	res := currentStore().Take(scope+":"+key, limit, window.Milliseconds(), time.Now().UnixMilli())
	return res.Allowed, res.Remaining, res.RetryAfterMs
}

// evictLocked drops expired buckets and, if still over capacity, the
// oldest-by-reset entries. Caller must hold l.mu.
func (l *memoryStore) evictLocked(now int64) {
	for k, e := range l.store {
		if e.resetAt <= now {
			delete(l.store, k)
		}
	}
	if len(l.store) <= l.maxBuckets {
		return
	}
	// Over capacity: remove the entries expiring soonest first.
	type kv struct {
		key     string
		resetAt int64
	}
	items := make([]kv, 0, len(l.store))
	for k, e := range l.store {
		items = append(items, kv{k, e.resetAt})
	}
	// Simple selection sort of the few oldest resetAt values.
	for i := 0; i < len(items) && len(l.store) > l.maxBuckets; i++ {
		minIdx := i
		for j := i + 1; j < len(items); j++ {
			if items[j].resetAt < items[minIdx].resetAt {
				minIdx = j
			}
		}
		items[i], items[minIdx] = items[minIdx], items[i]
		delete(l.store, items[i].key)
	}
}

func max(a, b int) int {
	if a > b {
		return a
	}
	return b
}

func retryMs(remaining int64) int64 {
	if remaining < 1000 {
		return 1000
	}
	return remaining
}

// GetClientIP extracts the client IP from proxy headers.
func GetClientIP(headers map[string]string) string {
	if v, ok := headers["x-forwarded-for"]; ok && v != "" {
		parts := strings.Split(v, ",")
		return strings.TrimSpace(parts[0])
	}
	if v, ok := headers["x-real-ip"]; ok && v != "" {
		return v
	}
	return "unknown"
}

func ClientIP(r *http.Request) string {
	peer, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		peer = r.RemoteAddr
	}
	peerAddr, peerErr := netip.ParseAddr(peer)
	if peerErr == nil && peerAddr.IsLoopback() {
		for _, raw := range []string{r.Header.Get("X-Real-IP"), strings.Split(r.Header.Get("X-Forwarded-For"), ",")[0]} {
			if addr, err := netip.ParseAddr(strings.TrimSpace(raw)); err == nil {
				return addr.Unmap().String()
			}
		}
	}
	if peerErr == nil {
		return peerAddr.Unmap().String()
	}
	return "unknown"
}
