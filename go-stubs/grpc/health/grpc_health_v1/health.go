package grpc_health_v1

import "google.golang.org/grpc"

type HealthCheckResponse_ServingStatus int32

const (
	HealthCheckResponse_UNKNOWN         HealthCheckResponse_ServingStatus = 0
	HealthCheckResponse_SERVING         HealthCheckResponse_ServingStatus = 1
	HealthCheckResponse_NOT_SERVING     HealthCheckResponse_ServingStatus = 2
	HealthCheckResponse_SERVICE_UNKNOWN HealthCheckResponse_ServingStatus = 3
)

type HealthServer interface{}

func RegisterHealthServer(s *grpc.Server, srv HealthServer) {
	if s != nil {
		s.RegisterServiceName("grpc.health.v1.Health", srv)
	}
}
