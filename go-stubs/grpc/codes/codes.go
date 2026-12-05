package codes

import "fmt"

type Code uint32

const (
	OK                 Code = 0
	Canceled           Code = 1
	Unknown            Code = 2
	InvalidArgument    Code = 3
	DeadlineExceeded   Code = 4
	NotFound           Code = 5
	AlreadyExists      Code = 6
	PermissionDenied   Code = 7
	ResourceExhausted  Code = 8
	FailedPrecondition Code = 9
	Aborted            Code = 10
	OutOfRange         Code = 11
	Unimplemented      Code = 12
	Internal           Code = 13
	Unavailable        Code = 14
	DataLoss           Code = 15
	Unauthenticated    Code = 16
)

func (c Code) String() string {
	names := map[Code]string{
		OK: "OK", Canceled: "Canceled", Unknown: "Unknown",
		InvalidArgument: "InvalidArgument", DeadlineExceeded: "DeadlineExceeded",
		NotFound: "NotFound", AlreadyExists: "AlreadyExists",
		PermissionDenied: "PermissionDenied", ResourceExhausted: "ResourceExhausted",
		FailedPrecondition: "FailedPrecondition", Aborted: "Aborted",
		OutOfRange: "OutOfRange", Unimplemented: "Unimplemented",
		Internal: "Internal", Unavailable: "Unavailable",
		DataLoss: "DataLoss", Unauthenticated: "Unauthenticated",
	}
	if n, ok := names[c]; ok {
		return n
	}
	return fmt.Sprintf("Code(%d)", c)
}
