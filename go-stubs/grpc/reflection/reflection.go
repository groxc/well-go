package reflection

import "google.golang.org/grpc"

func Register(s *grpc.Server) {
	if s != nil {
		s.EnableReflection()
	}
}
