package pgxpool

import (
	"context"
	"errors"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

type Config struct {
	ConnString        string
	ConnConfig        *pgx.ConnConfig
	MaxConns          int32
	MinConns          int32
	MaxConnLifetime   time.Duration
	MaxConnIdleTime   time.Duration
	HealthCheckPeriod time.Duration
	MaxConnLifetimeJitter time.Duration
}

func ParseConfig(connString string) (*Config, error) {
	if strings.TrimSpace(connString) == "" {
		return nil, errors.New("empty connection string")
	}
	if !strings.HasPrefix(connString, "postgres://") && !strings.HasPrefix(connString, "postgresql://") && !strings.Contains(connString, "host=") {
		return nil, errors.New("invalid postgres DSN format")
	}
	return &Config{
		ConnString: connString,
		ConnConfig: &pgx.ConnConfig{
			ConnString:             connString,
			DefaultQueryExecMode:   pgx.QueryExecModeCacheStatement,
			StatementCacheCapacity: 512,
			RuntimeParams:          map[string]string{},
		},
		MaxConns:          4,
		MinConns:          0,
		MaxConnLifetime:   time.Hour,
		MaxConnIdleTime:   30 * time.Minute,
		HealthCheckPeriod: time.Minute,
	}, nil
}

// MockBackend lets GoForge test suites intercept pool calls cleanly.
type MockBackend interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
	BeginTx(ctx context.Context, opts pgx.TxOptions) (pgx.Tx, error)
	SendBatch(ctx context.Context, b *pgx.Batch) pgx.BatchResults
	Ping(ctx context.Context) error
}

var (
	mu             sync.RWMutex
	defaultBackend MockBackend
)

func SetTestBackend(b MockBackend) {
	mu.Lock()
	defer mu.Unlock()
	defaultBackend = b
}

type Pool struct {
	cfg     *Config
	backend MockBackend
	closed  bool
}

func NewWithConfig(ctx context.Context, config *Config) (*Pool, error) {
	if config == nil {
		return nil, errors.New("nil config")
	}
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	mu.RLock()
	b := defaultBackend
	mu.RUnlock()
	return &Pool{cfg: config, backend: b}, nil
}

func New(ctx context.Context, connString string) (*Pool, error) {
	cfg, err := ParseConfig(connString)
	if err != nil {
		return nil, err
	}
	return NewWithConfig(ctx, cfg)
}

func (p *Pool) Config() *Config { return p.cfg }
func (p *Pool) Close()          { p.closed = true }
func (p *Pool) IsClosed() bool  { return p.closed }

func (p *Pool) Ping(ctx context.Context) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	if p.backend != nil {
		return p.backend.Ping(ctx)
	}
	return nil
}

func (p *Pool) Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error) {
	if p.backend == nil {
		return pgconn.NewCommandTag("EXEC 0", 0), nil
	}
	return p.backend.Exec(ctx, sql, args...)
}

func (p *Pool) Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error) {
	if p.backend == nil {
		return nil, errors.New("no test backend configured")
	}
	return p.backend.Query(ctx, sql, args...)
}

func (p *Pool) QueryRow(ctx context.Context, sql string, args ...any) pgx.Row {
	if p.backend == nil {
		return errRow{err: pgx.ErrNoRows}
	}
	return p.backend.QueryRow(ctx, sql, args...)
}

func (p *Pool) Begin(ctx context.Context) (pgx.Tx, error) {
	return p.BeginTx(ctx, pgx.TxOptions{})
}

func (p *Pool) BeginTx(ctx context.Context, txOptions pgx.TxOptions) (pgx.Tx, error) {
	if p.backend == nil {
		return nil, errors.New("no test backend configured")
	}
	return p.backend.BeginTx(ctx, txOptions)
}

func (p *Pool) SendBatch(ctx context.Context, b *pgx.Batch) pgx.BatchResults {
	if p.backend == nil {
		return nil
	}
	return p.backend.SendBatch(ctx, b)
}

type errRow struct{ err error }

func (r errRow) Scan(dest ...any) error { return r.err }
