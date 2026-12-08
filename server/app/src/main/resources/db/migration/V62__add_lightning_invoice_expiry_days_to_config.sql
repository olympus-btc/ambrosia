PRAGMA foreign_keys = ON;

ALTER TABLE config ADD COLUMN lightning_invoice_expiry_days INTEGER NOT NULL DEFAULT 7;
