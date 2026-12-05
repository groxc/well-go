package metadata

import (
	"context"
	"strings"
)

type MD map[string][]string

func New(m map[string]string) MD {
	md := make(MD, len(m))
	for k, v := range m {
		lk := strings.ToLower(k)
		md[lk] = append(md[lk], v)
	}
	return md
}

func Pairs(kv ...string) MD {
	md := MD{}
	for i := 0; i+1 < len(kv); i += 2 {
		lk := strings.ToLower(kv[i])
		md[lk] = append(md[lk], kv[i+1])
	}
	return md
}

func (md MD) Get(k string) []string {
	return md[strings.ToLower(k)]
}

func (md MD) Set(k string, vals ...string) {
	md[strings.ToLower(k)] = vals
}

func (md MD) Append(k string, vals ...string) {
	lk := strings.ToLower(k)
	md[lk] = append(md[lk], vals...)
}

type mdIncomingKey struct{}
type mdOutgoingKey struct{}

func NewIncomingContext(ctx context.Context, md MD) context.Context {
	return context.WithValue(ctx, mdIncomingKey{}, md)
}

func FromIncomingContext(ctx context.Context) (MD, bool) {
	md, ok := ctx.Value(mdIncomingKey{}).(MD)
	return md, ok
}

func NewOutgoingContext(ctx context.Context, md MD) context.Context {
	return context.WithValue(ctx, mdOutgoingKey{}, md)
}

func FromOutgoingContext(ctx context.Context) (MD, bool) {
	md, ok := ctx.Value(mdOutgoingKey{}).(MD)
	return md, ok
}

func AppendToOutgoingContext(ctx context.Context, kv ...string) context.Context {
	existing, _ := FromOutgoingContext(ctx)
	cp := MD{}
	for k, v := range existing {
		cp[k] = append([]string(nil), v...)
	}
	for i := 0; i+1 < len(kv); i += 2 {
		cp.Append(kv[i], kv[i+1])
	}
	return NewOutgoingContext(ctx, cp)
}
