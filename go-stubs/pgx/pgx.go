package pgx

import (
	"context"
	"errors"
	"reflect"
	"strings"

	"github.com/jackc/pgx/v5/pgconn"
)

var (
	ErrNoRows      = errors.New("no rows in result set")
	ErrTxClosed    = errors.New("tx is closed")
	ErrTxCommitRollback = errors.New("commit unexpectedly resulted in rollback")
)

type QueryExecMode int

const (
	QueryExecModeCacheStatement QueryExecMode = iota
	QueryExecModeCacheDescribe
	QueryExecModeDescribeExec
	QueryExecModeExec
	QueryExecModeSimpleProtocol
)

type TxIsoLevel string

const (
	Serializable    TxIsoLevel = "serializable"
	RepeatableRead  TxIsoLevel = "repeatable read"
	ReadCommitted   TxIsoLevel = "read committed"
	ReadUncommitted TxIsoLevel = "read uncommitted"
)

type TxAccessMode string

const (
	ReadWrite TxAccessMode = "read write"
	ReadOnly  TxAccessMode = "read only"
)

type TxOptions struct {
	IsoLevel   TxIsoLevel
	AccessMode TxAccessMode
}

type Row interface {
	Scan(dest ...any) error
}

type FieldDescription struct {
	Name string
}

type Rows interface {
	Close()
	Err() error
	CommandTag() pgconn.CommandTag
	FieldDescriptions() []FieldDescription
	Next() bool
	Scan(dest ...any) error
	Values() ([]any, error)
}

type CollectableRow interface {
	FieldDescriptions() []FieldDescription
	Scan(dest ...any) error
	Values() ([]any, error)
}

type RowToFunc[T any] func(row CollectableRow) (T, error)

func CollectRows[T any](rows Rows, fn RowToFunc[T]) ([]T, error) {
	defer rows.Close()
	var slice []T
	for rows.Next() {
		val, err := fn(rows)
		if err != nil {
			return nil, err
		}
		slice = append(slice, val)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return slice, nil
}

func CollectOneRow[T any](rows Rows, fn RowToFunc[T]) (T, error) {
	defer rows.Close()
	var zero T
	if !rows.Next() {
		if err := rows.Err(); err != nil {
			return zero, err
		}
		return zero, ErrNoRows
	}
	val, err := fn(rows)
	if err != nil {
		return zero, err
	}
	return val, rows.Err()
}

// RowToStructByName maps column names (matching db tag or snake/lower field name) to struct fields.
func RowToStructByName[T any](row CollectableRow) (T, error) {
	var out T
	vals, err := row.Values()
	if err != nil {
		return out, err
	}
	fds := row.FieldDescriptions()
	v := reflect.ValueOf(&out).Elem()
	t := v.Type()

	colIdx := make(map[string]int, len(fds))
	for i, fd := range fds {
		colIdx[strings.ToLower(fd.Name)] = i
	}

	for i := 0; i < t.NumField(); i++ {
		f := t.Field(i)
		name := f.Tag.Get("db")
		if name == "" {
			name = strings.ToLower(f.Name)
		}
		if idx, ok := colIdx[strings.ToLower(name)]; ok && idx < len(vals) {
			if vals[idx] != nil {
				rv := reflect.ValueOf(vals[idx])
				if rv.Type().AssignableTo(v.Field(i).Type()) {
					v.Field(i).Set(rv)
				} else if rv.Type().ConvertibleTo(v.Field(i).Type()) {
					v.Field(i).Set(rv.Convert(v.Field(i).Type()))
				}
			}
		}
	}
	return out, nil
}

type QueuedQuery struct {
	SQL       string
	Arguments []any
}

type Batch struct {
	QueuedQueries []*QueuedQuery
}

func (b *Batch) Queue(query string, arguments ...any) *QueuedQuery {
	qq := &QueuedQuery{SQL: query, Arguments: arguments}
	b.QueuedQueries = append(b.QueuedQueries, qq)
	return qq
}

func (b *Batch) Len() int {
	return len(b.QueuedQueries)
}

type BatchResults interface {
	Exec() (pgconn.CommandTag, error)
	Query() (Rows, error)
	QueryRow() Row
	Close() error
}

type Tx interface {
	Begin(ctx context.Context) (Tx, error)
	Commit(ctx context.Context) error
	Rollback(ctx context.Context) error
	Exec(ctx context.Context, sql string, arguments ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) Row
	SendBatch(ctx context.Context, b *Batch) BatchResults
}

type ConnConfig struct {
	ConnString           string
	DefaultQueryExecMode QueryExecMode
	StatementCacheCapacity int
	RuntimeParams        map[string]string
}
