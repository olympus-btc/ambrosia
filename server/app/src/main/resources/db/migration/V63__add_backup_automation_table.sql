PRAGMA foreign_keys = ON;

CREATE TABLE backup_automation (
    id                        INTEGER PRIMARY KEY CHECK (id = 1),
    enabled                   INTEGER NOT NULL DEFAULT 0,
    cadence_days              INTEGER NOT NULL DEFAULT 1,
    last_successful_backup_at INTEGER,
    last_attempt_at           INTEGER,
    last_failure_reason       TEXT
);
