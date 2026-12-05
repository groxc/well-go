package status

import (
	"errors"
	"fmt"

	"google.golang.org/grpc/codes"
)

type Status struct {
	code codes.Code
	msg  string
}

func New(c codes.Code, msg string) *Status {
	return &Status{code: c, msg: msg}
}

func Newf(c codes.Code, format string, a ...any) *Status {
	return New(c, fmt.Sprintf(format, a...))
}

func (s *Status) Code() codes.Code {
	if s == nil {
		return codes.OK
	}
	return s.code
}

func (s *Status) Message() string {
	if s == nil {
		return ""
	}
	return s.msg
}

func (s *Status) Err() error {
	if s == nil || s.code == codes.OK {
		return nil
	}
	return &statusError{s: s}
}

type statusError struct{ s *Status }

func (e *statusError) Error() string {
	return fmt.Sprintf("rpc error: code = %s desc = %s", e.s.code, e.s.msg)
}

func (e *statusError) GRPCStatus() *Status { return e.s }

func Error(c codes.Code, msg string) error {
	return New(c, msg).Err()
}

func Errorf(c codes.Code, format string, a ...any) error {
	return Error(c, fmt.Sprintf(format, a...))
}

func FromError(err error) (*Status, bool) {
	if err == nil {
		return New(codes.OK, ""), true
	}
	var se interface{ GRPCStatus() *Status }
	if errors.As(err, &se) {
		return se.GRPCStatus(), true
	}
	return New(codes.Unknown, err.Error()), false
}

func Code(err error) codes.Code {
	if err == nil {
		return codes.OK
	}
	st, _ := FromError(err)
	return st.Code()
}
