PRAGMA foreign_keys = ON;

ALTER TABLE config ADD COLUMN lightning_invoice_description_template TEXT NOT NULL DEFAULT '{{config.businessName}} {{invoice.number}} ({{invoice.periodStart}} - {{invoice.periodEnd}})';

ALTER TABLE config ADD COLUMN lightning_invoice_description_date_format TEXT NOT NULL DEFAULT 'DAY_MONTH_YEAR' CHECK(lightning_invoice_description_date_format IN ('DAY_MONTH_YEAR','MONTH_DAY_YEAR','YEAR_MONTH_DAY'));

ALTER TABLE clients ADD COLUMN lightning_invoice_description_template TEXT;
