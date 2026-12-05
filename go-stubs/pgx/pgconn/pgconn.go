package pgconn

import "fmt"

type PgError struct {
	Severity       string
	Code           string
	Message        string
	Detail         string
	Hint           string
	ConstraintName string
	TableName      string
}

func (e *PgError) Error() string {
	return fmt.Sprintf("ERROR: %s (SQLSTATE %s)", e.Message, e.Code)
}

type CommandTag struct {
	text string
	rows int64
}

func NewCommandTag(text string, rows int64) CommandTag {
	return CommandTag{text: text, rows: rows}
}

func (ct CommandTag) RowsAffected() int64 { return ct.rows }
func (ct CommandTag) String() string      { return ct.text }
