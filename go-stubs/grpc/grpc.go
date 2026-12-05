package grpc

import (
	"context"
	"net"
	"sync"
)

type UnaryServerInfo struct {
	Server     any
	FullMethod string
}

type UnaryHandler func(ctx context.Context, req any) (any, error)

type UnaryServerInterceptor func(ctx context.Context, req any, info *UnaryServerInfo, handler UnaryHandler) (resp any, err error)

type ServerOption func(*Server)

func UnaryInterceptor(i UnaryServerInterceptor) ServerOption {
	return func(s *Server) {
		s.interceptors = append(s.interceptors, i)
	}
}

func ChainUnaryInterceptor(interceptors ...UnaryServerInterceptor) ServerOption {
	return func(s *Server) {
		s.interceptors = append(s.interceptors, interceptors...)
	}
}

func MaxRecvMsgSize(m int) ServerOption {
	return func(s *Server) {
		s.maxRecvMsgSize = m
	}
}

type Server struct {
	mu               sync.Mutex
	interceptors     []UnaryServerInterceptor
	services         map[string]any
	maxRecvMsgSize   int
	reflectionOn     bool
	served           bool
	gracefullyStopped bool
	stopped          bool
	stopCh           chan struct{}
}

func NewServer(opts ...ServerOption) *Server {
	s := &Server{
		services: make(map[string]any),
		stopCh:   make(chan struct{}),
	}
	for _, opt := range opts {
		opt(s)
	}
	return s
}

func (s *Server) RegisterServiceName(name string, impl any) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.services[name] = impl
}

func (s *Server) EnableReflection() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.reflectionOn = true
}

func (s *Server) HasReflection() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.reflectionOn
}

func (s *Server) Interceptors() []UnaryServerInterceptor {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make([]UnaryServerInterceptor, len(s.interceptors))
	copy(out, s.interceptors)
	return out
}

func (s *Server) Services() map[string]any {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make(map[string]any, len(s.services))
	for k, v := range s.services {
		out[k] = v
	}
	return out
}

func (s *Server) MaxRecvMsgSizeVal() int {
	return s.maxRecvMsgSize
}

func (s *Server) Serve(lis net.Listener) error {
	s.mu.Lock()
	s.served = true
	s.mu.Unlock()
	defer lis.Close()
	<-s.stopCh
	return nil
}

func (s *Server) GracefulStop() {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.gracefullyStopped && !s.stopped {
		s.gracefullyStopped = true
		close(s.stopCh)
	}
}

func (s *Server) Stop() {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.gracefullyStopped && !s.stopped {
		s.stopped = true
		close(s.stopCh)
	}
}

func (s *Server) WasGracefullyStopped() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.gracefullyStopped
}

func (s *Server) WasServed() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.served
}
