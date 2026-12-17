PRAGMA foreign_keys = OFF;

CREATE TABLE invoices_new (
	id BLOB NOT NULL,
	invoice_year INTEGER NOT NULL CHECK (invoice_year >= 0),
	invoice_number TEXT NOT NULL UNIQUE,
	client_id BLOB NOT NULL,
	status TEXT NOT NULL DEFAULT 'pending'
		CHECK (status IN ('pending', 'generated', 'sent', 'paid', 'expired')),
	currency_id BLOB NOT NULL,
	period_start TEXT NOT NULL,
	period_end TEXT NOT NULL,
	total_cents INTEGER NOT NULL CHECK (total_cents >= 0),
	payout_snapshot TEXT,
	payment_method TEXT NOT NULL CHECK (payment_method IN ('bank', 'lightning')),
	payment_hash TEXT,
	bolt11 TEXT,
	created_at TEXT NOT NULL DEFAULT (datetime('now')),
	PRIMARY KEY(id),
	FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE RESTRICT,
	FOREIGN KEY (currency_id) REFERENCES currency(id) ON DELETE RESTRICT
);

INSERT INTO invoices_new (
	id, invoice_year, invoice_number, client_id, status, currency_id,
	period_start, period_end, total_cents, payout_snapshot,
	payment_method, payment_hash, bolt11, created_at
)
SELECT
	id, invoice_year, invoice_number, client_id, status, currency_id,
	period_start, period_end, total_cents, payout_snapshot,
	payment_method, payment_hash, bolt11, created_at
FROM invoices;

DROP TABLE invoices;
ALTER TABLE invoices_new RENAME TO invoices;

PRAGMA foreign_keys = ON;
