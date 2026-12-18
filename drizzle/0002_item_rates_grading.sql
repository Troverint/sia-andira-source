CREATE TABLE item_rates (id INTEGER PRIMARY KEY, unit_code TEXT NOT NULL, item_id INTEGER NOT NULL, purpose TEXT NOT NULL CHECK(purpose IN ('buy','sell')), price NUMERIC NOT NULL CHECK(price>0), created_by INTEGER, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(unit_code) REFERENCES units(code), FOREIGN KEY(item_id) REFERENCES master_records(id), FOREIGN KEY(created_by) REFERENCES users(id));
CREATE INDEX item_rates_current ON item_rates(unit_code,item_id,purpose,id);
CREATE TABLE stage_item_rates (id INTEGER PRIMARY KEY, unit_code TEXT NOT NULL, item_id INTEGER NOT NULL, purpose TEXT NOT NULL CHECK(purpose IN ('buy','sell')), price NUMERIC NOT NULL CHECK(price>0), created_by INTEGER, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
ALTER TABLE production_weighing ADD COLUMN unripe_qty NUMERIC CHECK(unripe_qty IS NULL OR (measured_deduction IS NOT NULL AND unripe_qty BETWEEN 0 AND measured_deduction));
ALTER TABLE stage_production_weighing ADD COLUMN unripe_qty NUMERIC;
ALTER TABLE production_batches ADD COLUMN stop_reason TEXT;
ALTER TABLE stage_production_batches ADD COLUMN stop_reason TEXT;
-- Opening simulation rates. The Admin account manages subsequent prices.
INSERT INTO item_rates(unit_code,item_id,purpose,price)
 SELECT m.unit_code,m.id,CASE WHEN m.code IN ('CPO','PK') THEN 'sell' ELSE 'buy' END,
 CASE m.code WHEN 'CPO' THEN 16000 WHEN 'PK' THEN 7500 WHEN 'TBS' THEN 3000 WHEN 'OLI' THEN 45000 WHEN 'APD-HELM' THEN 40000 END
 FROM master_records m WHERE m.kind='item' AND m.active=1 AND m.code IN ('CPO','PK','TBS','OLI','APD-HELM')
 AND NOT EXISTS (SELECT 1 FROM item_rates r WHERE r.item_id=m.id AND r.purpose=CASE WHEN m.code IN ('CPO','PK') THEN 'sell' ELSE 'buy' END);
