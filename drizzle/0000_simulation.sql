CREATE TABLE demo_state (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL CONSTRAINT revision_guard CHECK (revision>=0));
--> statement-breakpoint
CREATE TABLE "accounting_periods" (
  "month_key" TEXT NOT NULL,
  "closed" INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY ("month_key")
);
--> statement-breakpoint
CREATE TABLE "stage_accounting_periods" (
  "month_key" TEXT NOT NULL,
  "closed" INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY ("month_key")
);
--> statement-breakpoint
CREATE TABLE "attendance_cutoffs" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "month_key" TEXT NOT NULL,
  "closed_by" INTEGER CHECK ("closed_by">=0),
  "closed_at" TEXT,
  UNIQUE ("unit_code","month_key"),
  FOREIGN KEY ("closed_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("unit_code") REFERENCES "units" ("code") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_attendance_cutoffs" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "month_key" TEXT NOT NULL,
  "closed_by" INTEGER CHECK ("closed_by">=0),
  "closed_at" TEXT,
  UNIQUE ("unit_code","month_key")
);
--> statement-breakpoint
CREATE TABLE "attendance_records" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "cutoff_id" INTEGER NOT NULL CHECK ("cutoff_id">=0),
  "employee_id" INTEGER NOT NULL CHECK ("employee_id">=0),
  "day" TEXT NOT NULL,
  "status" TEXT NOT NULL CHECK ("status" IN ('present','paid_leave','unpaid_leave')),
  "overtime" NUMERIC NOT NULL,
  "recorded_by" INTEGER NOT NULL CHECK ("recorded_by">=0),
  "note" TEXT NOT NULL,
  UNIQUE ("employee_id","day"),
  CHECK (`overtime` >= 0 and `overtime` <= 24),
  FOREIGN KEY ("cutoff_id") REFERENCES "attendance_cutoffs" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("employee_id") REFERENCES "employees" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("recorded_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_attendance_records" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "cutoff_id" INTEGER NOT NULL CHECK ("cutoff_id">=0),
  "employee_id" INTEGER NOT NULL CHECK ("employee_id">=0),
  "day" TEXT NOT NULL,
  "status" TEXT NOT NULL CHECK ("status" IN ('present','paid_leave','unpaid_leave')),
  "overtime" NUMERIC NOT NULL,
  "recorded_by" INTEGER NOT NULL CHECK ("recorded_by">=0),
  "note" TEXT NOT NULL,
  UNIQUE ("employee_id","day"),
  CHECK (`overtime` >= 0 and `overtime` <= 24)
);
--> statement-breakpoint
CREATE TABLE "audit_entries" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "actor_id" INTEGER NOT NULL CHECK ("actor_id">=0),
  "document_id" INTEGER CHECK ("document_id">=0),
  "action" TEXT NOT NULL,
  "details" TEXT NOT NULL,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actor_role" TEXT,
  "document_version" INTEGER,
  UNIQUE ("document_id","document_version"),
  FOREIGN KEY ("document_id") REFERENCES "documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("unit_code") REFERENCES "units" ("code") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("actor_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_audit_entries" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "actor_id" INTEGER NOT NULL CHECK ("actor_id">=0),
  "document_id" INTEGER CHECK ("document_id">=0),
  "action" TEXT NOT NULL,
  "details" TEXT NOT NULL,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actor_role" TEXT,
  "document_version" INTEGER,
  UNIQUE ("document_id","document_version")
);
--> statement-breakpoint
CREATE TABLE "bank_accounts" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "book_balance" NUMERIC NOT NULL DEFAULT 0.00,
  "reserved" NUMERIC NOT NULL DEFAULT 0.00,
  UNIQUE ("unit_code","code"),
  CHECK (`reserved` >= 0),
  FOREIGN KEY ("unit_code") REFERENCES "units" ("code") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_bank_accounts" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "book_balance" NUMERIC NOT NULL DEFAULT 0.00,
  "reserved" NUMERIC NOT NULL DEFAULT 0.00,
  UNIQUE ("unit_code","code"),
  CHECK (`reserved` >= 0)
);
--> statement-breakpoint
CREATE TABLE "bank_transactions" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "bank_id" INTEGER NOT NULL CHECK ("bank_id">=0),
  "reference" TEXT NOT NULL,
  "direction" TEXT NOT NULL CHECK ("direction" IN ('opening','out','in','refund')),
  "amount" NUMERIC NOT NULL,
  "posting_date" TEXT NOT NULL,
  "payee" TEXT,
  "evidence" TEXT NOT NULL,
  "created_by" INTEGER NOT NULL CHECK ("created_by">=0),
  "destination" TEXT,
  UNIQUE ("bank_id","reference"),
  CHECK (`amount` > 0),
  FOREIGN KEY ("created_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("bank_id") REFERENCES "bank_accounts" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_bank_transactions" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "bank_id" INTEGER NOT NULL CHECK ("bank_id">=0),
  "reference" TEXT NOT NULL,
  "direction" TEXT NOT NULL CHECK ("direction" IN ('opening','out','in','refund')),
  "amount" NUMERIC NOT NULL,
  "posting_date" TEXT NOT NULL,
  "payee" TEXT,
  "evidence" TEXT NOT NULL,
  "created_by" INTEGER NOT NULL CHECK ("created_by">=0),
  "destination" TEXT,
  UNIQUE ("bank_id","reference"),
  CHECK (`amount` > 0)
);
--> statement-breakpoint
CREATE TABLE "demo_cycles" (
  "code" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 0 CHECK ("sort_order">=0),
  PRIMARY KEY ("code")
);
--> statement-breakpoint
CREATE TABLE "disposition_cost_changes" (
  "action_id" INTEGER NOT NULL CHECK ("action_id">=0),
  "disposition_id" INTEGER NOT NULL CHECK ("disposition_id">=0),
  "delta" NUMERIC NOT NULL,
  PRIMARY KEY ("action_id","disposition_id"),
  FOREIGN KEY ("disposition_id") REFERENCES "production_actions" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("action_id") REFERENCES "production_actions" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_disposition_cost_changes" (
  "action_id" INTEGER NOT NULL CHECK ("action_id">=0),
  "disposition_id" INTEGER NOT NULL CHECK ("disposition_id">=0),
  "delta" NUMERIC NOT NULL,
  PRIMARY KEY ("action_id","disposition_id")
);
--> statement-breakpoint
CREATE TABLE "documents" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "created_by" INTEGER NOT NULL CHECK ("created_by">=0),
  "effective_date" TEXT NOT NULL,
  "state" TEXT NOT NULL DEFAULT 'draft' CHECK ("state" IN ('draft','submitted','approved','posted','cancelled')),
  "version" INTEGER NOT NULL DEFAULT 1,
  "approved_by" INTEGER CHECK ("approved_by">=0),
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  "location_id" INTEGER NOT NULL CHECK ("location_id">=0),
  "lot" TEXT NOT NULL,
  "qty" NUMERIC NOT NULL,
  "amount" NUMERIC NOT NULL,
  "debit_id" INTEGER NOT NULL CHECK ("debit_id">=0),
  "credit_id" INTEGER NOT NULL CHECK ("credit_id">=0),
  "number" TEXT,
  UNIQUE ("number"),
  CHECK (`qty` > 0),
  CHECK (`amount` > 0),
  CHECK (`debit_id` <> `credit_id`),
  FOREIGN KEY ("credit_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("created_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("item_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("debit_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("unit_code") REFERENCES "units" ("code") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("approved_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("location_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_documents" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "created_by" INTEGER NOT NULL CHECK ("created_by">=0),
  "effective_date" TEXT NOT NULL,
  "state" TEXT NOT NULL DEFAULT 'draft' CHECK ("state" IN ('draft','submitted','approved','posted','cancelled')),
  "version" INTEGER NOT NULL DEFAULT 1,
  "approved_by" INTEGER CHECK ("approved_by">=0),
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  "location_id" INTEGER NOT NULL CHECK ("location_id">=0),
  "lot" TEXT NOT NULL,
  "qty" NUMERIC NOT NULL,
  "amount" NUMERIC NOT NULL,
  "debit_id" INTEGER NOT NULL CHECK ("debit_id">=0),
  "credit_id" INTEGER NOT NULL CHECK ("credit_id">=0),
  "number" TEXT,
  UNIQUE ("number"),
  CHECK (`qty` > 0),
  CHECK (`amount` > 0),
  CHECK (`debit_id` <> `credit_id`)
);
--> statement-breakpoint
CREATE TABLE "document_series" (
  "unit_code" TEXT NOT NULL,
  "month_key" TEXT NOT NULL,
  "last_number" INTEGER NOT NULL CHECK ("last_number">=0),
  PRIMARY KEY ("unit_code","month_key"),
  FOREIGN KEY ("unit_code") REFERENCES "units" ("code") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_document_series" (
  "unit_code" TEXT NOT NULL,
  "month_key" TEXT NOT NULL,
  "last_number" INTEGER NOT NULL CHECK ("last_number">=0),
  PRIMARY KEY ("unit_code","month_key")
);
--> statement-breakpoint
CREATE TABLE "employees" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "number" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  UNIQUE ("unit_code","number"),
  FOREIGN KEY ("unit_code") REFERENCES "units" ("code") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_employees" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "number" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  UNIQUE ("unit_code","number")
);
--> statement-breakpoint
CREATE TABLE "employee_placements" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "employee_id" INTEGER NOT NULL CHECK ("employee_id">=0),
  "starts" TEXT NOT NULL,
  "ends" TEXT,
  "job_title" TEXT NOT NULL,
  "center_id" INTEGER NOT NULL CHECK ("center_id">=0),
  "monthly_salary" NUMERIC NOT NULL,
  UNIQUE ("employee_id","starts"),
  CHECK (`monthly_salary` > 0),
  CHECK (`ends` is null or `ends` >= `starts`),
  FOREIGN KEY ("employee_id") REFERENCES "employees" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("center_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_employee_placements" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "employee_id" INTEGER NOT NULL CHECK ("employee_id">=0),
  "starts" TEXT NOT NULL,
  "ends" TEXT,
  "job_title" TEXT NOT NULL,
  "center_id" INTEGER NOT NULL CHECK ("center_id">=0),
  "monthly_salary" NUMERIC NOT NULL,
  UNIQUE ("employee_id","starts"),
  CHECK (`monthly_salary` > 0),
  CHECK (`ends` is null or `ends` >= `starts`)
);
--> statement-breakpoint
CREATE TABLE "hr_history" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "record_id" INTEGER NOT NULL CHECK ("record_id">=0),
  "version" INTEGER NOT NULL CHECK ("version">=0),
  "action" TEXT NOT NULL,
  "state" TEXT NOT NULL,
  "day" TEXT NOT NULL,
  "actor_id" INTEGER NOT NULL CHECK ("actor_id">=0),
  "actor_role" TEXT NOT NULL,
  "note" TEXT NOT NULL,
  "details" TEXT NOT NULL,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("record_id","version"),
  CHECK (json_valid(`details`)),
  FOREIGN KEY ("record_id") REFERENCES "hr_records" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("actor_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_hr_history" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "record_id" INTEGER NOT NULL CHECK ("record_id">=0),
  "version" INTEGER NOT NULL CHECK ("version">=0),
  "action" TEXT NOT NULL,
  "state" TEXT NOT NULL,
  "day" TEXT NOT NULL,
  "actor_id" INTEGER NOT NULL CHECK ("actor_id">=0),
  "actor_role" TEXT NOT NULL,
  "note" TEXT NOT NULL,
  "details" TEXT NOT NULL,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("record_id","version"),
  CHECK (json_valid(`details`))
);
--> statement-breakpoint
CREATE TABLE "hr_records" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('vacancy','candidate','contract','bpjs','identity','course','enrollment','facility','medical','safety','ppe','performance','leave','fieldwork')),
  "reference" TEXT NOT NULL,
  "day" TEXT NOT NULL,
  "employee_id" INTEGER CHECK ("employee_id">=0),
  "parent_id" INTEGER CHECK ("parent_id">=0),
  "title" TEXT NOT NULL,
  "state" TEXT NOT NULL,
  "details" TEXT NOT NULL,
  "request_hash" TEXT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version">=0),
  "created_by" INTEGER NOT NULL CHECK ("created_by">=0),
  UNIQUE ("unit_code","kind","reference"),
  CHECK (json_valid(`details`)),
  FOREIGN KEY ("employee_id") REFERENCES "employees" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("created_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("unit_code") REFERENCES "units" ("code") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("parent_id") REFERENCES "hr_records" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_hr_records" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('vacancy','candidate','contract','bpjs','identity','course','enrollment','facility','medical','safety','ppe','performance','leave','fieldwork')),
  "reference" TEXT NOT NULL,
  "day" TEXT NOT NULL,
  "employee_id" INTEGER CHECK ("employee_id">=0),
  "parent_id" INTEGER CHECK ("parent_id">=0),
  "title" TEXT NOT NULL,
  "state" TEXT NOT NULL,
  "details" TEXT NOT NULL,
  "request_hash" TEXT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version">=0),
  "created_by" INTEGER NOT NULL CHECK ("created_by">=0),
  UNIQUE ("unit_code","kind","reference"),
  CHECK (json_valid(`details`))
);
--> statement-breakpoint
CREATE TABLE "idempotency_requests" (
  "actor_id" INTEGER NOT NULL CHECK ("actor_id">=0),
  "document_id" INTEGER NOT NULL CHECK ("document_id">=0),
  "request_key" TEXT NOT NULL,
  "request_hash" TEXT NOT NULL,
  "event_id" INTEGER NOT NULL CHECK ("event_id">=0),
  PRIMARY KEY ("actor_id","document_id","request_key"),
  UNIQUE ("actor_id","request_key"),
  FOREIGN KEY ("document_id") REFERENCES "documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("event_id") REFERENCES "posting_events" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("actor_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_idempotency_requests" (
  "actor_id" INTEGER NOT NULL CHECK ("actor_id">=0),
  "document_id" INTEGER NOT NULL CHECK ("document_id">=0),
  "request_key" TEXT NOT NULL,
  "request_hash" TEXT NOT NULL,
  "event_id" INTEGER NOT NULL CHECK ("event_id">=0),
  PRIMARY KEY ("actor_id","document_id","request_key"),
  UNIQUE ("actor_id","request_key")
);
--> statement-breakpoint
CREATE TABLE "journal_entries" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "event_id" INTEGER NOT NULL CHECK ("event_id">=0),
  "effective_date" TEXT NOT NULL,
  UNIQUE ("event_id"),
  FOREIGN KEY ("event_id") REFERENCES "posting_events" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_journal_entries" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "event_id" INTEGER NOT NULL CHECK ("event_id">=0),
  "effective_date" TEXT NOT NULL,
  UNIQUE ("event_id")
);
--> statement-breakpoint
CREATE TABLE "journal_lines" (
  "journal_id" INTEGER NOT NULL CHECK ("journal_id">=0),
  "line_no" INTEGER NOT NULL,
  "account_id" INTEGER NOT NULL CHECK ("account_id">=0),
  "debit" NUMERIC NOT NULL,
  "credit" NUMERIC NOT NULL,
  PRIMARY KEY ("journal_id","line_no"),
  CHECK (`debit` > 0 and `credit` = 0 or `credit` > 0 and `debit` = 0),
  FOREIGN KEY ("journal_id") REFERENCES "journal_entries" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("account_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_journal_lines" (
  "journal_id" INTEGER NOT NULL CHECK ("journal_id">=0),
  "line_no" INTEGER NOT NULL,
  "account_id" INTEGER NOT NULL CHECK ("account_id">=0),
  "debit" NUMERIC NOT NULL,
  "credit" NUMERIC NOT NULL,
  PRIMARY KEY ("journal_id","line_no"),
  CHECK (`debit` > 0 and `credit` = 0 or `credit` > 0 and `debit` = 0)
);
--> statement-breakpoint
CREATE TABLE "leave_entitlements" (
  "employee_id" INTEGER NOT NULL CHECK ("employee_id">=0),
  "benefit_year" INTEGER NOT NULL CHECK ("benefit_year">=0),
  "days_total" INTEGER NOT NULL CHECK ("days_total">=0),
  "days_used" INTEGER NOT NULL DEFAULT 0 CHECK ("days_used">=0),
  PRIMARY KEY ("employee_id","benefit_year"),
  CHECK (`days_used` <= `days_total` and `days_total` <= 366),
  FOREIGN KEY ("employee_id") REFERENCES "employees" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_leave_entitlements" (
  "employee_id" INTEGER NOT NULL CHECK ("employee_id">=0),
  "benefit_year" INTEGER NOT NULL CHECK ("benefit_year">=0),
  "days_total" INTEGER NOT NULL CHECK ("days_total">=0),
  "days_used" INTEGER NOT NULL DEFAULT 0 CHECK ("days_used">=0),
  PRIMARY KEY ("employee_id","benefit_year"),
  CHECK (`days_used` <= `days_total` and `days_total` <= 366)
);
--> statement-breakpoint
CREATE TABLE "m3_commands" (
  "actor_id" INTEGER NOT NULL CHECK ("actor_id">=0),
  "command_key" TEXT NOT NULL,
  "payload_hash" TEXT NOT NULL,
  "event_id" INTEGER NOT NULL CHECK ("event_id">=0),
  PRIMARY KEY ("actor_id","command_key"),
  FOREIGN KEY ("event_id") REFERENCES "posting_events" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("actor_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_m3_commands" (
  "actor_id" INTEGER NOT NULL CHECK ("actor_id">=0),
  "command_key" TEXT NOT NULL,
  "payload_hash" TEXT NOT NULL,
  "event_id" INTEGER NOT NULL CHECK ("event_id">=0),
  PRIMARY KEY ("actor_id","command_key")
);
--> statement-breakpoint
CREATE TABLE "master_records" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('item','location','cost_center','account','party','uom')),
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "uom" TEXT,
  "active" INTEGER NOT NULL DEFAULT 1,
  "version" INTEGER NOT NULL DEFAULT 1,
  UNIQUE ("unit_code","kind","code"),
  FOREIGN KEY ("unit_code") REFERENCES "units" ("code") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_master_records" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('item','location','cost_center','account','party','uom')),
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "uom" TEXT,
  "active" INTEGER NOT NULL DEFAULT 1,
  "version" INTEGER NOT NULL DEFAULT 1,
  UNIQUE ("unit_code","kind","code")
);
--> statement-breakpoint
CREATE TABLE "opening_stock_sources" (
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  "location_id" INTEGER NOT NULL CHECK ("location_id">=0),
  "lot" TEXT NOT NULL,
  "event_id" INTEGER NOT NULL CHECK ("event_id">=0),
  PRIMARY KEY ("item_id","location_id","lot"),
  UNIQUE ("event_id"),
  FOREIGN KEY ("item_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("event_id") REFERENCES "posting_events" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("location_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_opening_stock_sources" (
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  "location_id" INTEGER NOT NULL CHECK ("location_id">=0),
  "lot" TEXT NOT NULL,
  "event_id" INTEGER NOT NULL CHECK ("event_id">=0),
  PRIMARY KEY ("item_id","location_id","lot"),
  UNIQUE ("event_id")
);
--> statement-breakpoint
CREATE TABLE "open_items" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "event_id" INTEGER NOT NULL CHECK ("event_id">=0),
  "unit_code" TEXT NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('AP','AR','SALARY','DEDUCTION')),
  "source_line" INTEGER NOT NULL CHECK ("source_line">=0),
  "original_amount" NUMERIC NOT NULL,
  "outstanding_amount" NUMERIC NOT NULL,
  "adjustment_amount" NUMERIC NOT NULL DEFAULT 0.00,
  UNIQUE ("event_id","kind","source_line"),
  CHECK (`original_amount` > 0 or `kind` = 'DEDUCTION' and `original_amount` = 0),
  CHECK (`adjustment_amount` = 0 or `kind` in ('SALARY','DEDUCTION')),
  CHECK (`outstanding_amount` between 0 and `original_amount` + `adjustment_amount`),
  FOREIGN KEY ("event_id") REFERENCES "posting_events" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("unit_code") REFERENCES "units" ("code") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_open_items" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "event_id" INTEGER NOT NULL CHECK ("event_id">=0),
  "unit_code" TEXT NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('AP','AR','SALARY','DEDUCTION')),
  "source_line" INTEGER NOT NULL CHECK ("source_line">=0),
  "original_amount" NUMERIC NOT NULL,
  "outstanding_amount" NUMERIC NOT NULL,
  "adjustment_amount" NUMERIC NOT NULL DEFAULT 0.00,
  UNIQUE ("event_id","kind","source_line"),
  CHECK (`original_amount` > 0 or `kind` = 'DEDUCTION' and `original_amount` = 0),
  CHECK (`adjustment_amount` = 0 or `kind` in ('SALARY','DEDUCTION')),
  CHECK (`outstanding_amount` between 0 and `original_amount` + `adjustment_amount`)
);
--> statement-breakpoint
CREATE TABLE "payment_attempts" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "line_id" INTEGER NOT NULL CHECK ("line_id">=0),
  "command_key" TEXT NOT NULL,
  "claimed" NUMERIC NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending' CHECK ("status" IN ('pending','unknown','failed','succeeded','partial')),
  "evidence" TEXT,
  "created_by" INTEGER NOT NULL CHECK ("created_by">=0),
  "active_line" INTEGER GENERATED ALWAYS AS (iif(`status` in ('pending','unknown'),`line_id`,NULL)) STORED CHECK ("active_line">=0),
  UNIQUE ("line_id","command_key"),
  UNIQUE ("active_line"),
  CHECK (`claimed` > 0),
  FOREIGN KEY ("created_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("line_id") REFERENCES "payment_lines" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_payment_attempts" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "line_id" INTEGER NOT NULL CHECK ("line_id">=0),
  "command_key" TEXT NOT NULL,
  "claimed" NUMERIC NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending' CHECK ("status" IN ('pending','unknown','failed','succeeded','partial')),
  "evidence" TEXT,
  "created_by" INTEGER NOT NULL CHECK ("created_by">=0),
  "active_line" INTEGER GENERATED ALWAYS AS (iif(`status` in ('pending','unknown'),`line_id`,NULL)) STORED CHECK ("active_line">=0),
  UNIQUE ("line_id","command_key"),
  UNIQUE ("active_line"),
  CHECK (`claimed` > 0)
);
--> statement-breakpoint
CREATE TABLE "payment_destinations" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('AP','SALARY','DEDUCTION')),
  "vendor_id" INTEGER CHECK ("vendor_id">=0),
  "employee_id" INTEGER CHECK ("employee_id">=0),
  "payee" TEXT NOT NULL,
  "destination" TEXT NOT NULL,
  "verified_by" INTEGER NOT NULL CHECK ("verified_by">=0),
  UNIQUE ("unit_code","kind","payee","destination"),
  CHECK (`kind` = 'AP' = (`vendor_id` is not null) and `kind` = 'SALARY' = (`employee_id` is not null)),
  FOREIGN KEY ("verified_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("unit_code") REFERENCES "units" ("code") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("employee_id") REFERENCES "employees" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("vendor_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_payment_destinations" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('AP','SALARY','DEDUCTION')),
  "vendor_id" INTEGER CHECK ("vendor_id">=0),
  "employee_id" INTEGER CHECK ("employee_id">=0),
  "payee" TEXT NOT NULL,
  "destination" TEXT NOT NULL,
  "verified_by" INTEGER NOT NULL CHECK ("verified_by">=0),
  UNIQUE ("unit_code","kind","payee","destination"),
  CHECK (`kind` = 'AP' = (`vendor_id` is not null) and `kind` = 'SALARY' = (`employee_id` is not null))
);
--> statement-breakpoint
CREATE TABLE "payment_lines" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "voucher_id" INTEGER NOT NULL CHECK ("voucher_id">=0),
  "open_item_id" INTEGER NOT NULL CHECK ("open_item_id">=0),
  "payee" TEXT NOT NULL,
  "destination" TEXT NOT NULL,
  "amount" NUMERIC NOT NULL,
  "settled" NUMERIC NOT NULL DEFAULT 0.00,
  UNIQUE ("voucher_id","open_item_id"),
  CHECK (`amount` > 0),
  CHECK (`settled` >= 0 and `settled` <= `amount`),
  FOREIGN KEY ("voucher_id") REFERENCES "payment_vouchers" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("open_item_id") REFERENCES "open_items" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_payment_lines" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "voucher_id" INTEGER NOT NULL CHECK ("voucher_id">=0),
  "open_item_id" INTEGER NOT NULL CHECK ("open_item_id">=0),
  "payee" TEXT NOT NULL,
  "destination" TEXT NOT NULL,
  "amount" NUMERIC NOT NULL,
  "settled" NUMERIC NOT NULL DEFAULT 0.00,
  UNIQUE ("voucher_id","open_item_id"),
  CHECK (`amount` > 0),
  CHECK (`settled` >= 0 and `settled` <= `amount`)
);
--> statement-breakpoint
CREATE TABLE "payment_settlements" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "attempt_id" INTEGER NOT NULL CHECK ("attempt_id">=0),
  "bank_tx_id" INTEGER NOT NULL CHECK ("bank_tx_id">=0),
  "open_item_id" INTEGER NOT NULL CHECK ("open_item_id">=0),
  "amount" NUMERIC NOT NULL,
  "posting_date" TEXT,
  UNIQUE ("attempt_id"),
  CHECK (`amount` > 0),
  FOREIGN KEY ("bank_tx_id") REFERENCES "bank_transactions" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("attempt_id") REFERENCES "payment_attempts" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("open_item_id") REFERENCES "open_items" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_payment_settlements" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "attempt_id" INTEGER NOT NULL CHECK ("attempt_id">=0),
  "bank_tx_id" INTEGER NOT NULL CHECK ("bank_tx_id">=0),
  "open_item_id" INTEGER NOT NULL CHECK ("open_item_id">=0),
  "amount" NUMERIC NOT NULL,
  "posting_date" TEXT,
  UNIQUE ("attempt_id"),
  CHECK (`amount` > 0)
);
--> statement-breakpoint
CREATE TABLE "payment_vouchers" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "bank_id" INTEGER NOT NULL CHECK ("bank_id">=0),
  "reference" TEXT NOT NULL,
  "created_by" INTEGER NOT NULL CHECK ("created_by">=0),
  "state" TEXT NOT NULL DEFAULT 'submitted' CHECK ("state" IN ('submitted','approved','returned')),
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version">=0),
  UNIQUE ("unit_code","reference"),
  FOREIGN KEY ("created_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("bank_id") REFERENCES "bank_accounts" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("unit_code") REFERENCES "units" ("code") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_payment_vouchers" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "bank_id" INTEGER NOT NULL CHECK ("bank_id">=0),
  "reference" TEXT NOT NULL,
  "created_by" INTEGER NOT NULL CHECK ("created_by">=0),
  "state" TEXT NOT NULL DEFAULT 'submitted' CHECK ("state" IN ('submitted','approved','returned')),
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version">=0),
  UNIQUE ("unit_code","reference")
);
--> statement-breakpoint
CREATE TABLE "payroll_allocations" (
  "line_id" INTEGER NOT NULL CHECK ("line_id">=0),
  "sequence" INTEGER NOT NULL CHECK ("sequence">=0),
  "category" TEXT NOT NULL CHECK ("category" IN ('batch','overhead','admin')),
  "batch_id" INTEGER CHECK ("batch_id">=0),
  "center_id" INTEGER NOT NULL CHECK ("center_id">=0),
  "hours" NUMERIC NOT NULL,
  "amount" NUMERIC NOT NULL,
  PRIMARY KEY ("line_id","sequence"),
  CHECK (`amount` > 0),
  CHECK (`category` = 'batch' = (`batch_id` is not null) and (`category` <> 'batch' or `hours` > 0)),
  FOREIGN KEY ("batch_id") REFERENCES "payroll_batches" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("line_id") REFERENCES "payroll_lines" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("center_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_payroll_allocations" (
  "line_id" INTEGER NOT NULL CHECK ("line_id">=0),
  "sequence" INTEGER NOT NULL CHECK ("sequence">=0),
  "category" TEXT NOT NULL CHECK ("category" IN ('batch','overhead','admin')),
  "batch_id" INTEGER CHECK ("batch_id">=0),
  "center_id" INTEGER NOT NULL CHECK ("center_id">=0),
  "hours" NUMERIC NOT NULL,
  "amount" NUMERIC NOT NULL,
  PRIMARY KEY ("line_id","sequence"),
  CHECK (`amount` > 0),
  CHECK (`category` = 'batch' = (`batch_id` is not null) and (`category` <> 'batch' or `hours` > 0))
);
--> statement-breakpoint
CREATE TABLE "payroll_batches" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "month_key" TEXT NOT NULL,
  "center_id" INTEGER NOT NULL CHECK ("center_id">=0),
  "verified_by" INTEGER NOT NULL CHECK ("verified_by">=0),
  UNIQUE ("unit_code","reference"),
  FOREIGN KEY ("unit_code") REFERENCES "units" ("code") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("verified_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("center_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_payroll_batches" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "month_key" TEXT NOT NULL,
  "center_id" INTEGER NOT NULL CHECK ("center_id">=0),
  "verified_by" INTEGER NOT NULL CHECK ("verified_by">=0),
  UNIQUE ("unit_code","reference")
);
--> statement-breakpoint
CREATE TABLE "payroll_corrections" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "run_id" INTEGER NOT NULL CHECK ("run_id">=0),
  "line_id" INTEGER NOT NULL CHECK ("line_id">=0),
  "sequence" INTEGER NOT NULL CHECK ("sequence">=0),
  "reference" TEXT NOT NULL,
  "posting_date" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "before_amount" NUMERIC NOT NULL,
  "after_amount" NUMERIC NOT NULL,
  "before_withholding" NUMERIC NOT NULL,
  "after_withholding" NUMERIC NOT NULL,
  "cost_delta" NUMERIC GENERATED ALWAYS AS (`after_amount` - `before_amount`) STORED,
  "tax_delta" NUMERIC GENERATED ALWAYS AS (`after_withholding` - `before_withholding`) STORED,
  "salary_delta" NUMERIC NOT NULL DEFAULT 0.00,
  "claim_delta" NUMERIC NOT NULL DEFAULT 0.00,
  "state" TEXT NOT NULL DEFAULT 'submitted' CHECK ("state" IN ('submitted','verified','approved','posted','rejected')),
  "created_by" INTEGER NOT NULL CHECK ("created_by">=0),
  "verified_by" INTEGER CHECK ("verified_by">=0),
  "approved_by" INTEGER CHECK ("approved_by">=0),
  "pending_line" INTEGER GENERATED ALWAYS AS (iif(`state` in ('submitted','verified','approved'),`line_id`,NULL)) STORED CHECK ("pending_line">=0),
  UNIQUE ("run_id","reference"),
  UNIQUE ("pending_line"),
  CHECK (`after_amount` >= 0 and `after_withholding` >= 0),
  CHECK (`cost_delta` <> 0 or `tax_delta` <> 0),
  CHECK (`state` <> 'posted' or `cost_delta` = `tax_delta` + `salary_delta` - `claim_delta`),
  FOREIGN KEY ("run_id") REFERENCES "payroll_runs" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("verified_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("run_id","line_id") REFERENCES "payroll_lines" ("run_id","id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("line_id","sequence") REFERENCES "payroll_allocations" ("line_id","sequence") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("created_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("approved_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_payroll_corrections" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "run_id" INTEGER NOT NULL CHECK ("run_id">=0),
  "line_id" INTEGER NOT NULL CHECK ("line_id">=0),
  "sequence" INTEGER NOT NULL CHECK ("sequence">=0),
  "reference" TEXT NOT NULL,
  "posting_date" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "before_amount" NUMERIC NOT NULL,
  "after_amount" NUMERIC NOT NULL,
  "before_withholding" NUMERIC NOT NULL,
  "after_withholding" NUMERIC NOT NULL,
  "cost_delta" NUMERIC GENERATED ALWAYS AS (`after_amount` - `before_amount`) STORED,
  "tax_delta" NUMERIC GENERATED ALWAYS AS (`after_withholding` - `before_withholding`) STORED,
  "salary_delta" NUMERIC NOT NULL DEFAULT 0.00,
  "claim_delta" NUMERIC NOT NULL DEFAULT 0.00,
  "state" TEXT NOT NULL DEFAULT 'submitted' CHECK ("state" IN ('submitted','verified','approved','posted','rejected')),
  "created_by" INTEGER NOT NULL CHECK ("created_by">=0),
  "verified_by" INTEGER CHECK ("verified_by">=0),
  "approved_by" INTEGER CHECK ("approved_by">=0),
  "pending_line" INTEGER GENERATED ALWAYS AS (iif(`state` in ('submitted','verified','approved'),`line_id`,NULL)) STORED CHECK ("pending_line">=0),
  UNIQUE ("run_id","reference"),
  UNIQUE ("pending_line"),
  CHECK (`after_amount` >= 0 and `after_withholding` >= 0),
  CHECK (`cost_delta` <> 0 or `tax_delta` <> 0),
  CHECK (`state` <> 'posted' or `cost_delta` = `tax_delta` + `salary_delta` - `claim_delta`)
);
--> statement-breakpoint
CREATE TABLE "payroll_lines" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "run_id" INTEGER NOT NULL CHECK ("run_id">=0),
  "employee_id" INTEGER NOT NULL CHECK ("employee_id">=0),
  "placement_id" INTEGER NOT NULL CHECK ("placement_id">=0),
  "base_pay" NUMERIC NOT NULL,
  "OT_pay" NUMERIC NOT NULL,
  "allowance" NUMERIC NOT NULL,
  "unpaid" NUMERIC NOT NULL,
  "gross" NUMERIC NOT NULL,
  "withholding" NUMERIC NOT NULL,
  "take_home" NUMERIC NOT NULL,
  "snapshot" TEXT NOT NULL,
  UNIQUE ("run_id","id"),
  UNIQUE ("run_id","employee_id"),
  CHECK (json_valid(`snapshot`)),
  CHECK (`gross` = `base_pay` + `OT_pay` + `allowance` - `unpaid` and `take_home` = `gross` - `withholding` and `take_home` > 0 and `withholding` >= 0),
  FOREIGN KEY ("run_id") REFERENCES "payroll_runs" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("placement_id") REFERENCES "employee_placements" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("employee_id") REFERENCES "employees" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_payroll_lines" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "run_id" INTEGER NOT NULL CHECK ("run_id">=0),
  "employee_id" INTEGER NOT NULL CHECK ("employee_id">=0),
  "placement_id" INTEGER NOT NULL CHECK ("placement_id">=0),
  "base_pay" NUMERIC NOT NULL,
  "OT_pay" NUMERIC NOT NULL,
  "allowance" NUMERIC NOT NULL,
  "unpaid" NUMERIC NOT NULL,
  "gross" NUMERIC NOT NULL,
  "withholding" NUMERIC NOT NULL,
  "take_home" NUMERIC NOT NULL,
  "snapshot" TEXT NOT NULL,
  UNIQUE ("run_id","id"),
  UNIQUE ("run_id","employee_id"),
  CHECK (json_valid(`snapshot`)),
  CHECK (`gross` = `base_pay` + `OT_pay` + `allowance` - `unpaid` and `take_home` = `gross` - `withholding` and `take_home` > 0 and `withholding` >= 0)
);
--> statement-breakpoint
CREATE TABLE "payroll_line_revisions" (
  "line_id" INTEGER NOT NULL CHECK ("line_id">=0),
  "run_version" INTEGER NOT NULL CHECK ("run_version">=0),
  "actor_id" INTEGER NOT NULL CHECK ("actor_id">=0),
  "data" TEXT NOT NULL,
  "created_at" TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("line_id","run_version"),
  CHECK (json_valid(`data`)),
  FOREIGN KEY ("line_id") REFERENCES "payroll_lines" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("actor_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_payroll_line_revisions" (
  "line_id" INTEGER NOT NULL CHECK ("line_id">=0),
  "run_version" INTEGER NOT NULL CHECK ("run_version">=0),
  "actor_id" INTEGER NOT NULL CHECK ("actor_id">=0),
  "data" TEXT NOT NULL,
  "created_at" TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("line_id","run_version"),
  CHECK (json_valid(`data`))
);
--> statement-breakpoint
CREATE TABLE "payroll_rules" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "version" TEXT NOT NULL,
  "effective_from" TEXT NOT NULL,
  "work_days" INTEGER NOT NULL CHECK ("work_days">=0),
  "overtime_rate" NUMERIC NOT NULL,
  UNIQUE ("unit_code","version"),
  UNIQUE ("unit_code","effective_from"),
  CHECK (`work_days` between 1 and 31),
  CHECK (`overtime_rate` >= 0),
  FOREIGN KEY ("unit_code") REFERENCES "units" ("code") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_payroll_rules" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "version" TEXT NOT NULL,
  "effective_from" TEXT NOT NULL,
  "work_days" INTEGER NOT NULL CHECK ("work_days">=0),
  "overtime_rate" NUMERIC NOT NULL,
  UNIQUE ("unit_code","version"),
  UNIQUE ("unit_code","effective_from"),
  CHECK (`work_days` between 1 and 31),
  CHECK (`overtime_rate` >= 0)
);
--> statement-breakpoint
CREATE TABLE "payroll_runs" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "cutoff_id" INTEGER NOT NULL CHECK ("cutoff_id">=0),
  "rule_id" INTEGER NOT NULL CHECK ("rule_id">=0),
  "month_key" TEXT NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('regular','thr')),
  "posting_date" TEXT NOT NULL,
  "created_by" INTEGER NOT NULL CHECK ("created_by">=0),
  "state" TEXT NOT NULL DEFAULT 'draft' CHECK ("state" IN ('draft','verified','returned','approved','posted')),
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version">=0),
  UNIQUE ("unit_code","month_key","kind"),
  FOREIGN KEY ("rule_id") REFERENCES "payroll_rules" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("cutoff_id") REFERENCES "attendance_cutoffs" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("created_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("unit_code") REFERENCES "units" ("code") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_payroll_runs" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "cutoff_id" INTEGER NOT NULL CHECK ("cutoff_id">=0),
  "rule_id" INTEGER NOT NULL CHECK ("rule_id">=0),
  "month_key" TEXT NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('regular','thr')),
  "posting_date" TEXT NOT NULL,
  "created_by" INTEGER NOT NULL CHECK ("created_by">=0),
  "state" TEXT NOT NULL DEFAULT 'draft' CHECK ("state" IN ('draft','verified','returned','approved','posted')),
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version">=0),
  UNIQUE ("unit_code","month_key","kind")
);
--> statement-breakpoint
CREATE TABLE "posting_events" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "document_id" INTEGER CHECK ("document_id">=0),
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "purchase_id" INTEGER CHECK ("purchase_id">=0),
  "payroll_id" INTEGER CHECK ("payroll_id">=0),
  "bank_tx_id" INTEGER CHECK ("bank_tx_id">=0),
  "settlement_id" INTEGER CHECK ("settlement_id">=0),
  "production_id" INTEGER CHECK ("production_id">=0),
  "sale_id" INTEGER CHECK ("sale_id">=0),
  "hr_issue_id" INTEGER CHECK ("hr_issue_id">=0),
  "correction_id" INTEGER CHECK ("correction_id">=0),
  UNIQUE ("payroll_id"),
  UNIQUE ("bank_tx_id"),
  UNIQUE ("settlement_id"),
  UNIQUE ("production_id"),
  UNIQUE ("sale_id"),
  UNIQUE ("hr_issue_id"),
  UNIQUE ("correction_id"),
  UNIQUE ("document_id"),
  UNIQUE ("purchase_id"),
  CHECK ((`document_id` is not null) + (`purchase_id` is not null) + (`payroll_id` is not null) + (`bank_tx_id` is not null) + (`settlement_id` is not null) + (`production_id` is not null) + (`sale_id` is not null) + (`hr_issue_id` is not null) + (`correction_id` is not null) = 1),
  FOREIGN KEY ("settlement_id") REFERENCES "payment_settlements" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("sale_id") REFERENCES "sales_documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("correction_id") REFERENCES "payroll_corrections" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("purchase_id") REFERENCES "purchase_documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("bank_tx_id") REFERENCES "bank_transactions" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("production_id") REFERENCES "production_actions" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("hr_issue_id") REFERENCES "hr_records" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("document_id") REFERENCES "documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("payroll_id") REFERENCES "payroll_runs" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_posting_events" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "document_id" INTEGER CHECK ("document_id">=0),
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "purchase_id" INTEGER CHECK ("purchase_id">=0),
  "payroll_id" INTEGER CHECK ("payroll_id">=0),
  "bank_tx_id" INTEGER CHECK ("bank_tx_id">=0),
  "settlement_id" INTEGER CHECK ("settlement_id">=0),
  "production_id" INTEGER CHECK ("production_id">=0),
  "sale_id" INTEGER CHECK ("sale_id">=0),
  "hr_issue_id" INTEGER CHECK ("hr_issue_id">=0),
  "correction_id" INTEGER CHECK ("correction_id">=0),
  UNIQUE ("payroll_id"),
  UNIQUE ("bank_tx_id"),
  UNIQUE ("settlement_id"),
  UNIQUE ("production_id"),
  UNIQUE ("sale_id"),
  UNIQUE ("hr_issue_id"),
  UNIQUE ("correction_id"),
  UNIQUE ("document_id"),
  UNIQUE ("purchase_id"),
  CHECK ((`document_id` is not null) + (`purchase_id` is not null) + (`payroll_id` is not null) + (`bank_tx_id` is not null) + (`settlement_id` is not null) + (`production_id` is not null) + (`sale_id` is not null) + (`hr_issue_id` is not null) + (`correction_id` is not null) = 1)
);
--> statement-breakpoint
CREATE TABLE "ppe_items" (
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  PRIMARY KEY ("item_id"),
  FOREIGN KEY ("item_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_ppe_items" (
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  PRIMARY KEY ("item_id")
);
--> statement-breakpoint
CREATE TABLE "production_actions" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "payload_hash" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "day" TEXT NOT NULL,
  "actor_id" INTEGER NOT NULL CHECK ("actor_id">=0),
  "batch_id" INTEGER CHECK ("batch_id">=0),
  "output_id" INTEGER CHECK ("output_id">=0),
  "inspection_id" INTEGER CHECK ("inspection_id">=0),
  "quantity" NUMERIC NOT NULL DEFAULT 0.000,
  "amount" NUMERIC NOT NULL DEFAULT 0.00,
  "note" TEXT NOT NULL,
  "details" TEXT NOT NULL,
  UNIQUE ("unit_code","reference"),
  CHECK (json_valid(`details`)),
  FOREIGN KEY ("unit_code") REFERENCES "units" ("code") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("output_id") REFERENCES "production_outputs" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("actor_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("batch_id") REFERENCES "production_batches" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("inspection_id") REFERENCES "purchase_inspections" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_production_actions" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "payload_hash" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "day" TEXT NOT NULL,
  "actor_id" INTEGER NOT NULL CHECK ("actor_id">=0),
  "batch_id" INTEGER CHECK ("batch_id">=0),
  "output_id" INTEGER CHECK ("output_id">=0),
  "inspection_id" INTEGER CHECK ("inspection_id">=0),
  "quantity" NUMERIC NOT NULL DEFAULT 0.000,
  "amount" NUMERIC NOT NULL DEFAULT 0.00,
  "note" TEXT NOT NULL,
  "details" TEXT NOT NULL,
  UNIQUE ("unit_code","reference"),
  CHECK (json_valid(`details`))
);
--> statement-breakpoint
CREATE TABLE "production_batches" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "day" TEXT NOT NULL,
  "shift_name" TEXT NOT NULL,
  "shift_minutes" INTEGER NOT NULL CHECK ("shift_minutes">=0),
  "downtime" INTEGER NOT NULL CHECK ("downtime">=0),
  "material" NUMERIC NOT NULL DEFAULT 0.00,
  "labor" NUMERIC NOT NULL DEFAULT 0.00,
  "overhead" NUMERIC NOT NULL DEFAULT 0.00,
  "state" TEXT NOT NULL DEFAULT 'draft' CHECK ("state" IN ('draft','processed','submitted','returned','approved','final')),
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version">=0),
  "proposed_labor" NUMERIC NOT NULL DEFAULT 0.00,
  "proposed_overhead" NUMERIC NOT NULL DEFAULT 0.00,
  "submitted_by" INTEGER CHECK ("submitted_by">=0),
  PRIMARY KEY ("id"),
  CHECK (`shift_minutes` between 1 and 1440 and `downtime` < `shift_minutes`),
  FOREIGN KEY ("id") REFERENCES "payroll_batches" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("submitted_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_production_batches" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "day" TEXT NOT NULL,
  "shift_name" TEXT NOT NULL,
  "shift_minutes" INTEGER NOT NULL CHECK ("shift_minutes">=0),
  "downtime" INTEGER NOT NULL CHECK ("downtime">=0),
  "material" NUMERIC NOT NULL DEFAULT 0.00,
  "labor" NUMERIC NOT NULL DEFAULT 0.00,
  "overhead" NUMERIC NOT NULL DEFAULT 0.00,
  "state" TEXT NOT NULL DEFAULT 'draft' CHECK ("state" IN ('draft','processed','submitted','returned','approved','final')),
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version">=0),
  "proposed_labor" NUMERIC NOT NULL DEFAULT 0.00,
  "proposed_overhead" NUMERIC NOT NULL DEFAULT 0.00,
  "submitted_by" INTEGER CHECK ("submitted_by">=0),
  PRIMARY KEY ("id"),
  CHECK (`shift_minutes` between 1 and 1440 and `downtime` < `shift_minutes`)
);
--> statement-breakpoint
CREATE TABLE "production_cost_versions" (
  "action_id" INTEGER NOT NULL CHECK ("action_id">=0),
  "output_id" INTEGER NOT NULL CHECK ("output_id">=0),
  "previous_amount" NUMERIC NOT NULL,
  "final_amount" NUMERIC NOT NULL,
  PRIMARY KEY ("action_id","output_id"),
  FOREIGN KEY ("action_id") REFERENCES "production_actions" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("output_id") REFERENCES "production_outputs" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_production_cost_versions" (
  "action_id" INTEGER NOT NULL CHECK ("action_id">=0),
  "output_id" INTEGER NOT NULL CHECK ("output_id">=0),
  "previous_amount" NUMERIC NOT NULL,
  "final_amount" NUMERIC NOT NULL,
  PRIMARY KEY ("action_id","output_id")
);
--> statement-breakpoint
CREATE TABLE "production_inputs" (
  "batch_id" INTEGER NOT NULL CHECK ("batch_id">=0),
  "sequence" INTEGER NOT NULL CHECK ("sequence">=0),
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  "location_id" INTEGER NOT NULL CHECK ("location_id">=0),
  "lot" TEXT NOT NULL,
  "qty" NUMERIC NOT NULL,
  "amount" NUMERIC NOT NULL,
  "rework_id" INTEGER CHECK ("rework_id">=0),
  PRIMARY KEY ("batch_id","sequence"),
  CHECK (`qty` > 0 and `amount` >= 0),
  FOREIGN KEY ("item_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("rework_id") REFERENCES "production_actions" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("batch_id") REFERENCES "production_batches" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("location_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_production_inputs" (
  "batch_id" INTEGER NOT NULL CHECK ("batch_id">=0),
  "sequence" INTEGER NOT NULL CHECK ("sequence">=0),
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  "location_id" INTEGER NOT NULL CHECK ("location_id">=0),
  "lot" TEXT NOT NULL,
  "qty" NUMERIC NOT NULL,
  "amount" NUMERIC NOT NULL,
  "rework_id" INTEGER CHECK ("rework_id">=0),
  PRIMARY KEY ("batch_id","sequence"),
  CHECK (`qty` > 0 and `amount` >= 0)
);
--> statement-breakpoint
CREATE TABLE "production_outputs" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "batch_id" INTEGER NOT NULL CHECK ("batch_id">=0),
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  "qty" NUMERIC NOT NULL,
  "processed" NUMERIC NOT NULL DEFAULT 0.000,
  "amount" NUMERIC NOT NULL DEFAULT 0.00,
  "reason" TEXT NOT NULL,
  UNIQUE ("batch_id","item_id"),
  CHECK (`qty` >= 0 and `processed` between 0 and `qty` and `amount` >= 0),
  FOREIGN KEY ("item_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("batch_id") REFERENCES "production_batches" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_production_outputs" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "batch_id" INTEGER NOT NULL CHECK ("batch_id">=0),
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  "qty" NUMERIC NOT NULL,
  "processed" NUMERIC NOT NULL DEFAULT 0.000,
  "amount" NUMERIC NOT NULL DEFAULT 0.00,
  "reason" TEXT NOT NULL,
  UNIQUE ("batch_id","item_id"),
  CHECK (`qty` >= 0 and `processed` between 0 and `qty` and `amount` >= 0)
);
--> statement-breakpoint
CREATE TABLE "production_review_basis" (
  "action_id" INTEGER NOT NULL CHECK ("action_id">=0),
  "material" NUMERIC NOT NULL,
  "labor" NUMERIC NOT NULL,
  "overhead" NUMERIC NOT NULL,
  "method" TEXT NOT NULL,
  "outputs" TEXT NOT NULL,
  "payroll_sources" TEXT NOT NULL,
  PRIMARY KEY ("action_id"),
  CHECK (json_valid(`outputs`)),
  CHECK (json_valid(`payroll_sources`)),
  FOREIGN KEY ("action_id") REFERENCES "production_actions" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_production_review_basis" (
  "action_id" INTEGER NOT NULL CHECK ("action_id">=0),
  "material" NUMERIC NOT NULL,
  "labor" NUMERIC NOT NULL,
  "overhead" NUMERIC NOT NULL,
  "method" TEXT NOT NULL,
  "outputs" TEXT NOT NULL,
  "payroll_sources" TEXT NOT NULL,
  PRIMARY KEY ("action_id"),
  CHECK (json_valid(`outputs`)),
  CHECK (json_valid(`payroll_sources`))
);
--> statement-breakpoint
CREATE TABLE "production_weighing" (
  "inspection_id" INTEGER NOT NULL CHECK ("inspection_id">=0),
  "gross" NUMERIC NOT NULL,
  "tare" NUMERIC NOT NULL,
  "origin" TEXT NOT NULL,
  "vehicle" TEXT NOT NULL,
  "driver" TEXT NOT NULL,
  "weighed_at" TEXT NOT NULL,
  "bunches" INTEGER NOT NULL CHECK ("bunches">=0),
  "grade_note" TEXT NOT NULL,
  "measured_deduction" NUMERIC,
  "decision" TEXT CHECK ("decision" IN ('accept','reject')),
  "return_reference" TEXT,
  PRIMARY KEY ("inspection_id"),
  CHECK (`gross` > `tare` and `tare` >= 0 and `bunches` > 0),
  CHECK (`measured_deduction` is null or `measured_deduction` between 0 and `gross` - `tare`),
  FOREIGN KEY ("inspection_id") REFERENCES "purchase_inspections" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_production_weighing" (
  "inspection_id" INTEGER NOT NULL CHECK ("inspection_id">=0),
  "gross" NUMERIC NOT NULL,
  "tare" NUMERIC NOT NULL,
  "origin" TEXT NOT NULL,
  "vehicle" TEXT NOT NULL,
  "driver" TEXT NOT NULL,
  "weighed_at" TEXT NOT NULL,
  "bunches" INTEGER NOT NULL CHECK ("bunches">=0),
  "grade_note" TEXT NOT NULL,
  "measured_deduction" NUMERIC,
  "decision" TEXT CHECK ("decision" IN ('accept','reject')),
  "return_reference" TEXT,
  PRIMARY KEY ("inspection_id"),
  CHECK (`gross` > `tare` and `tare` >= 0 and `bunches` > 0),
  CHECK (`measured_deduction` is null or `measured_deduction` between 0 and `gross` - `tare`)
);
--> statement-breakpoint
CREATE TABLE "product_cost_flows" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "event_id" INTEGER NOT NULL CHECK ("event_id">=0),
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  "location_id" INTEGER NOT NULL CHECK ("location_id">=0),
  "lot" TEXT NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('issue','return')),
  "source_id" INTEGER CHECK ("source_id">=0),
  "qty" NUMERIC NOT NULL,
  "amount" NUMERIC NOT NULL,
  UNIQUE ("event_id","item_id","lot"),
  CHECK (`qty` > 0 and `amount` >= 0 and `kind` = 'return' = (`source_id` is not null)),
  FOREIGN KEY ("event_id") REFERENCES "posting_events" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("item_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("source_id") REFERENCES "product_cost_flows" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("location_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_product_cost_flows" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "event_id" INTEGER NOT NULL CHECK ("event_id">=0),
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  "location_id" INTEGER NOT NULL CHECK ("location_id">=0),
  "lot" TEXT NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('issue','return')),
  "source_id" INTEGER CHECK ("source_id">=0),
  "qty" NUMERIC NOT NULL,
  "amount" NUMERIC NOT NULL,
  UNIQUE ("event_id","item_id","lot"),
  CHECK (`qty` > 0 and `amount` >= 0 and `kind` = 'return' = (`source_id` is not null))
);
--> statement-breakpoint
CREATE TABLE "product_flow_adjustments" (
  "action_id" INTEGER NOT NULL CHECK ("action_id">=0),
  "flow_id" INTEGER NOT NULL CHECK ("flow_id">=0),
  "delta" NUMERIC NOT NULL,
  PRIMARY KEY ("action_id","flow_id"),
  FOREIGN KEY ("flow_id") REFERENCES "product_cost_flows" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("action_id") REFERENCES "production_actions" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_product_flow_adjustments" (
  "action_id" INTEGER NOT NULL CHECK ("action_id">=0),
  "flow_id" INTEGER NOT NULL CHECK ("flow_id">=0),
  "delta" NUMERIC NOT NULL,
  PRIMARY KEY ("action_id","flow_id")
);
--> statement-breakpoint
CREATE TABLE "profile_preferences" (
  "user_id" INTEGER NOT NULL CHECK ("user_id">=0),
  "display_name" TEXT NOT NULL,
  PRIMARY KEY ("user_id"),
  FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_profile_preferences" (
  "user_id" INTEGER NOT NULL CHECK ("user_id">=0),
  "display_name" TEXT NOT NULL,
  PRIMARY KEY ("user_id")
);
--> statement-breakpoint
CREATE TABLE "purchase_allocations" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "invoice_id" INTEGER NOT NULL CHECK ("invoice_id">=0),
  "receipt_id" INTEGER NOT NULL CHECK ("receipt_id">=0),
  "qty" NUMERIC NOT NULL,
  "price" NUMERIC NOT NULL,
  "tax" NUMERIC NOT NULL,
  "basis" NUMERIC NOT NULL DEFAULT 0.00,
  "net" NUMERIC NOT NULL DEFAULT 0.00,
  "returned_qty" NUMERIC NOT NULL DEFAULT 0.000,
  UNIQUE ("invoice_id","receipt_id"),
  CHECK (`qty` > 0),
  CHECK (`price` > 0),
  CHECK (`tax` >= 0),
  CHECK (`returned_qty` between 0 and `qty`),
  FOREIGN KEY ("receipt_id") REFERENCES "purchase_receipts" ("doc_id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("invoice_id") REFERENCES "purchase_documents" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_purchase_allocations" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "invoice_id" INTEGER NOT NULL CHECK ("invoice_id">=0),
  "receipt_id" INTEGER NOT NULL CHECK ("receipt_id">=0),
  "qty" NUMERIC NOT NULL,
  "price" NUMERIC NOT NULL,
  "tax" NUMERIC NOT NULL,
  "basis" NUMERIC NOT NULL DEFAULT 0.00,
  "net" NUMERIC NOT NULL DEFAULT 0.00,
  "returned_qty" NUMERIC NOT NULL DEFAULT 0.000,
  UNIQUE ("invoice_id","receipt_id"),
  CHECK (`qty` > 0),
  CHECK (`price` > 0),
  CHECK (`tax` >= 0),
  CHECK (`returned_qty` between 0 and `qty`)
);
--> statement-breakpoint
CREATE TABLE "purchase_budgets" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "center_id" INTEGER NOT NULL CHECK ("center_id">=0),
  "month_key" TEXT NOT NULL,
  "ceiling" NUMERIC NOT NULL,
  "committed" NUMERIC NOT NULL DEFAULT 0.00,
  "realized" NUMERIC NOT NULL DEFAULT 0.00,
  UNIQUE ("center_id","month_key"),
  CHECK (`ceiling` > 0),
  CHECK (`committed` >= 0 and `realized` >= 0 and `committed` + `realized` <= `ceiling`),
  FOREIGN KEY ("center_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_purchase_budgets" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "center_id" INTEGER NOT NULL CHECK ("center_id">=0),
  "month_key" TEXT NOT NULL,
  "ceiling" NUMERIC NOT NULL,
  "committed" NUMERIC NOT NULL DEFAULT 0.00,
  "realized" NUMERIC NOT NULL DEFAULT 0.00,
  UNIQUE ("center_id","month_key"),
  CHECK (`ceiling` > 0),
  CHECK (`committed` >= 0 and `realized` >= 0 and `committed` + `realized` <= `ceiling`)
);
--> statement-breakpoint
CREATE TABLE "purchase_commands" (
  "actor_id" INTEGER NOT NULL CHECK ("actor_id">=0),
  "command_key" TEXT NOT NULL,
  "request_hash" TEXT NOT NULL,
  "event_id" INTEGER NOT NULL CHECK ("event_id">=0),
  PRIMARY KEY ("actor_id","command_key"),
  FOREIGN KEY ("actor_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("event_id") REFERENCES "posting_events" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_purchase_commands" (
  "actor_id" INTEGER NOT NULL CHECK ("actor_id">=0),
  "command_key" TEXT NOT NULL,
  "request_hash" TEXT NOT NULL,
  "event_id" INTEGER NOT NULL CHECK ("event_id">=0),
  PRIMARY KEY ("actor_id","command_key")
);
--> statement-breakpoint
CREATE TABLE "purchase_documents" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('PR','RFQ','QUOTE','PO','BPB','INV','RET')),
  "reference" TEXT NOT NULL,
  "parent_id" INTEGER CHECK ("parent_id">=0),
  "budget_id" INTEGER CHECK ("budget_id">=0),
  "vendor_id" INTEGER CHECK ("vendor_id">=0),
  "location_id" INTEGER CHECK ("location_id">=0),
  "effective_date" TEXT NOT NULL,
  "due_date" TEXT,
  "note" TEXT NOT NULL,
  "created_by" INTEGER NOT NULL CHECK ("created_by">=0),
  "state" TEXT NOT NULL DEFAULT 'submitted' CHECK ("state" IN ('submitted','returned','approved','sent','posted','recorded')),
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version">=0),
  "scope_vendor" INTEGER GENERATED ALWAYS AS (ifnull(`vendor_id`,0)) STORED CHECK ("scope_vendor">=0),
  UNIQUE ("unit_code","kind","reference","vendor_id"),
  UNIQUE ("unit_code","kind","scope_vendor","reference"),
  FOREIGN KEY ("location_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("unit_code") REFERENCES "units" ("code") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("budget_id") REFERENCES "purchase_budgets" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("vendor_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("parent_id") REFERENCES "purchase_documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("created_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_purchase_documents" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('PR','RFQ','QUOTE','PO','BPB','INV','RET')),
  "reference" TEXT NOT NULL,
  "parent_id" INTEGER CHECK ("parent_id">=0),
  "budget_id" INTEGER CHECK ("budget_id">=0),
  "vendor_id" INTEGER CHECK ("vendor_id">=0),
  "location_id" INTEGER CHECK ("location_id">=0),
  "effective_date" TEXT NOT NULL,
  "due_date" TEXT,
  "note" TEXT NOT NULL,
  "created_by" INTEGER NOT NULL CHECK ("created_by">=0),
  "state" TEXT NOT NULL DEFAULT 'submitted' CHECK ("state" IN ('submitted','returned','approved','sent','posted','recorded')),
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version">=0),
  "scope_vendor" INTEGER GENERATED ALWAYS AS (ifnull(`vendor_id`,0)) STORED CHECK ("scope_vendor">=0),
  UNIQUE ("unit_code","kind","reference","vendor_id"),
  UNIQUE ("unit_code","kind","scope_vendor","reference")
);
--> statement-breakpoint
CREATE TABLE "purchase_history" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "doc_id" INTEGER NOT NULL CHECK ("doc_id">=0),
  "version" INTEGER NOT NULL CHECK ("version">=0),
  "actor_id" INTEGER NOT NULL CHECK ("actor_id">=0),
  "role_code" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "note" TEXT NOT NULL,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("doc_id","version"),
  FOREIGN KEY ("doc_id") REFERENCES "purchase_documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("actor_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_purchase_history" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "doc_id" INTEGER NOT NULL CHECK ("doc_id">=0),
  "version" INTEGER NOT NULL CHECK ("version">=0),
  "actor_id" INTEGER NOT NULL CHECK ("actor_id">=0),
  "role_code" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "note" TEXT NOT NULL,
  "created_at" TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("doc_id","version")
);
--> statement-breakpoint
CREATE TABLE "purchase_inspections" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "ticket" TEXT NOT NULL,
  "source_kind" TEXT NOT NULL CHECK ("source_kind" IN ('purchase','internal')),
  "vendor_id" INTEGER CHECK ("vendor_id">=0),
  "inspected_on" TEXT NOT NULL,
  "net_qty" NUMERIC NOT NULL,
  "deduction" NUMERIC NOT NULL,
  "approved_by" INTEGER NOT NULL CHECK ("approved_by">=0),
  UNIQUE ("unit_code","ticket"),
  CHECK (`net_qty` > 0 and `deduction` between 0 and `net_qty`),
  FOREIGN KEY ("vendor_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("approved_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("unit_code") REFERENCES "units" ("code") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_purchase_inspections" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "ticket" TEXT NOT NULL,
  "source_kind" TEXT NOT NULL CHECK ("source_kind" IN ('purchase','internal')),
  "vendor_id" INTEGER CHECK ("vendor_id">=0),
  "inspected_on" TEXT NOT NULL,
  "net_qty" NUMERIC NOT NULL,
  "deduction" NUMERIC NOT NULL,
  "approved_by" INTEGER NOT NULL CHECK ("approved_by">=0),
  UNIQUE ("unit_code","ticket"),
  CHECK (`net_qty` > 0 and `deduction` between 0 and `net_qty`)
);
--> statement-breakpoint
CREATE TABLE "purchase_lines" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "doc_id" INTEGER NOT NULL CHECK ("doc_id">=0),
  "parent_line" INTEGER CHECK ("parent_line">=0),
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  "qty" NUMERIC NOT NULL,
  "price" NUMERIC NOT NULL,
  "used_qty" NUMERIC NOT NULL DEFAULT 0.000,
  UNIQUE ("doc_id","parent_line"),
  CHECK (`qty` > 0),
  CHECK (`price` > 0),
  CHECK (`used_qty` >= 0 and `used_qty` <= `qty`),
  FOREIGN KEY ("parent_line") REFERENCES "purchase_lines" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("doc_id") REFERENCES "purchase_documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("item_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_purchase_lines" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "doc_id" INTEGER NOT NULL CHECK ("doc_id">=0),
  "parent_line" INTEGER CHECK ("parent_line">=0),
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  "qty" NUMERIC NOT NULL,
  "price" NUMERIC NOT NULL,
  "used_qty" NUMERIC NOT NULL DEFAULT 0.000,
  UNIQUE ("doc_id","parent_line"),
  CHECK (`qty` > 0),
  CHECK (`price` > 0),
  CHECK (`used_qty` >= 0 and `used_qty` <= `qty`)
);
--> statement-breakpoint
CREATE TABLE "purchase_receipts" (
  "doc_id" INTEGER NOT NULL CHECK ("doc_id">=0),
  "po_line" INTEGER NOT NULL CHECK ("po_line">=0),
  "inspection_id" INTEGER CHECK ("inspection_id">=0),
  "lot" TEXT NOT NULL,
  "accepted" NUMERIC NOT NULL,
  "held" NUMERIC NOT NULL,
  "rejected" NUMERIC NOT NULL,
  "accrual" NUMERIC NOT NULL DEFAULT 0.00,
  "billed" NUMERIC NOT NULL DEFAULT 0.000,
  "returned_unbilled" NUMERIC NOT NULL DEFAULT 0.000,
  "hold_source_id" INTEGER CHECK ("hold_source_id">=0),
  "hold_resolved" NUMERIC NOT NULL DEFAULT 0.000,
  PRIMARY KEY ("doc_id"),
  CHECK (`accepted` >= 0 and `held` >= 0 and `rejected` >= 0 and `accepted` + `held` + `rejected` > 0),
  CHECK (`billed` >= 0 and `returned_unbilled` >= 0 and `billed` + `returned_unbilled` <= `accepted`),
  CHECK (`hold_resolved` between 0 and `held`),
  FOREIGN KEY ("po_line") REFERENCES "purchase_lines" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("hold_source_id") REFERENCES "purchase_receipts" ("doc_id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("doc_id") REFERENCES "purchase_documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("inspection_id") REFERENCES "purchase_inspections" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_purchase_receipts" (
  "doc_id" INTEGER NOT NULL CHECK ("doc_id">=0),
  "po_line" INTEGER NOT NULL CHECK ("po_line">=0),
  "inspection_id" INTEGER CHECK ("inspection_id">=0),
  "lot" TEXT NOT NULL,
  "accepted" NUMERIC NOT NULL,
  "held" NUMERIC NOT NULL,
  "rejected" NUMERIC NOT NULL,
  "accrual" NUMERIC NOT NULL DEFAULT 0.00,
  "billed" NUMERIC NOT NULL DEFAULT 0.000,
  "returned_unbilled" NUMERIC NOT NULL DEFAULT 0.000,
  "hold_source_id" INTEGER CHECK ("hold_source_id">=0),
  "hold_resolved" NUMERIC NOT NULL DEFAULT 0.000,
  PRIMARY KEY ("doc_id"),
  CHECK (`accepted` >= 0 and `held` >= 0 and `rejected` >= 0 and `accepted` + `held` + `rejected` > 0),
  CHECK (`billed` >= 0 and `returned_unbilled` >= 0 and `billed` + `returned_unbilled` <= `accepted`),
  CHECK (`hold_resolved` between 0 and `held`)
);
--> statement-breakpoint
CREATE TABLE "purchase_returns" (
  "doc_id" INTEGER NOT NULL CHECK ("doc_id">=0),
  "receipt_id" INTEGER NOT NULL CHECK ("receipt_id">=0),
  "allocation_id" INTEGER CHECK ("allocation_id">=0),
  "qty" NUMERIC NOT NULL,
  PRIMARY KEY ("doc_id"),
  CHECK (`qty` > 0),
  FOREIGN KEY ("receipt_id") REFERENCES "purchase_receipts" ("doc_id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("doc_id") REFERENCES "purchase_documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("allocation_id") REFERENCES "purchase_allocations" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_purchase_returns" (
  "doc_id" INTEGER NOT NULL CHECK ("doc_id">=0),
  "receipt_id" INTEGER NOT NULL CHECK ("receipt_id">=0),
  "allocation_id" INTEGER CHECK ("allocation_id">=0),
  "qty" NUMERIC NOT NULL,
  PRIMARY KEY ("doc_id"),
  CHECK (`qty` > 0)
);
--> statement-breakpoint
CREATE TABLE "roles" (
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  PRIMARY KEY ("code")
);
--> statement-breakpoint
CREATE TABLE "role_permissions" (
  "role_code" TEXT NOT NULL,
  "permission" TEXT NOT NULL,
  PRIMARY KEY ("role_code","permission"),
  FOREIGN KEY ("role_code") REFERENCES "roles" ("code") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "sales_allocations" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "invoice_id" INTEGER NOT NULL CHECK ("invoice_id">=0),
  "fund_id" INTEGER NOT NULL CHECK ("fund_id">=0),
  "amount" NUMERIC NOT NULL,
  "reversed_by" INTEGER CHECK ("reversed_by">=0),
  PRIMARY KEY ("id"),
  UNIQUE ("reversed_by"),
  FOREIGN KEY ("fund_id") REFERENCES "sales_funds" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("reversed_by") REFERENCES "sales_documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("id") REFERENCES "sales_documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("invoice_id") REFERENCES "sales_invoices" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_sales_allocations" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "invoice_id" INTEGER NOT NULL CHECK ("invoice_id">=0),
  "fund_id" INTEGER NOT NULL CHECK ("fund_id">=0),
  "amount" NUMERIC NOT NULL,
  "reversed_by" INTEGER CHECK ("reversed_by">=0),
  PRIMARY KEY ("id"),
  UNIQUE ("reversed_by")
);
--> statement-breakpoint
CREATE TABLE "sales_ar_changes" (
  "doc_id" INTEGER NOT NULL CHECK ("doc_id">=0),
  "invoice_id" INTEGER NOT NULL CHECK ("invoice_id">=0),
  "delta" NUMERIC NOT NULL,
  PRIMARY KEY ("doc_id","invoice_id"),
  FOREIGN KEY ("invoice_id") REFERENCES "sales_invoices" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("doc_id") REFERENCES "sales_documents" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_sales_ar_changes" (
  "doc_id" INTEGER NOT NULL CHECK ("doc_id">=0),
  "invoice_id" INTEGER NOT NULL CHECK ("invoice_id">=0),
  "delta" NUMERIC NOT NULL,
  PRIMARY KEY ("doc_id","invoice_id")
);
--> statement-breakpoint
CREATE TABLE "sales_contracts" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "customer_id" INTEGER NOT NULL CHECK ("customer_id">=0),
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  "agreement" TEXT NOT NULL,
  "revision" INTEGER NOT NULL CHECK ("revision">=0),
  "price" NUMERIC NOT NULL,
  "tax_bps" INTEGER NOT NULL CHECK ("tax_bps">=0),
  "grade" TEXT NOT NULL,
  "control_point" TEXT NOT NULL CHECK ("control_point" IN ('dispatch','delivery')),
  "billing_right" TEXT NOT NULL CHECK ("billing_right" IN ('conditional','unconditional','advance')),
  "term_days" INTEGER NOT NULL CHECK ("term_days">=0),
  "deposit" NUMERIC NOT NULL,
  "delivery_place" TEXT NOT NULL,
  PRIMARY KEY ("id"),
  UNIQUE ("customer_id","agreement","revision"),
  FOREIGN KEY ("id") REFERENCES "sales_documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("item_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("customer_id") REFERENCES "sales_customers" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_sales_contracts" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "customer_id" INTEGER NOT NULL CHECK ("customer_id">=0),
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  "agreement" TEXT NOT NULL,
  "revision" INTEGER NOT NULL CHECK ("revision">=0),
  "price" NUMERIC NOT NULL,
  "tax_bps" INTEGER NOT NULL CHECK ("tax_bps">=0),
  "grade" TEXT NOT NULL,
  "control_point" TEXT NOT NULL CHECK ("control_point" IN ('dispatch','delivery')),
  "billing_right" TEXT NOT NULL CHECK ("billing_right" IN ('conditional','unconditional','advance')),
  "term_days" INTEGER NOT NULL CHECK ("term_days">=0),
  "deposit" NUMERIC NOT NULL,
  "delivery_place" TEXT NOT NULL,
  PRIMARY KEY ("id"),
  UNIQUE ("customer_id","agreement","revision")
);
--> statement-breakpoint
CREATE TABLE "sales_controls" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "shipment_id" INTEGER NOT NULL CHECK ("shipment_id">=0),
  "qty" NUMERIC NOT NULL,
  "net" NUMERIC NOT NULL,
  "pre_qty" NUMERIC NOT NULL,
  "pre_net" NUMERIC NOT NULL,
  "billed_qty" NUMERIC NOT NULL DEFAULT 0.000,
  "returned_qty" NUMERIC NOT NULL DEFAULT 0.000,
  "flow_id" INTEGER NOT NULL CHECK ("flow_id">=0),
  UNIQUE ("flow_id"),
  PRIMARY KEY ("id"),
  CHECK (`billed_qty` + `pre_qty` <= `qty` and `returned_qty` <= `qty`),
  FOREIGN KEY ("id") REFERENCES "sales_documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("flow_id") REFERENCES "product_cost_flows" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("shipment_id") REFERENCES "sales_shipments" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_sales_controls" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "shipment_id" INTEGER NOT NULL CHECK ("shipment_id">=0),
  "qty" NUMERIC NOT NULL,
  "net" NUMERIC NOT NULL,
  "pre_qty" NUMERIC NOT NULL,
  "pre_net" NUMERIC NOT NULL,
  "billed_qty" NUMERIC NOT NULL DEFAULT 0.000,
  "returned_qty" NUMERIC NOT NULL DEFAULT 0.000,
  "flow_id" INTEGER NOT NULL CHECK ("flow_id">=0),
  UNIQUE ("flow_id"),
  PRIMARY KEY ("id"),
  CHECK (`billed_qty` + `pre_qty` <= `qty` and `returned_qty` <= `qty`)
);
--> statement-breakpoint
CREATE TABLE "sales_credit_notes" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "invoice_line_id" INTEGER NOT NULL CHECK ("invoice_line_id">=0),
  "return_id" INTEGER CHECK ("return_id">=0),
  "net" NUMERIC NOT NULL,
  "tax" NUMERIC NOT NULL,
  "approved_doc" INTEGER CHECK ("approved_doc">=0),
  PRIMARY KEY ("id"),
  UNIQUE ("approved_doc"),
  FOREIGN KEY ("return_id") REFERENCES "sales_returns" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("invoice_line_id") REFERENCES "sales_invoice_lines" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("approved_doc") REFERENCES "sales_documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("id") REFERENCES "sales_documents" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_sales_credit_notes" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "invoice_line_id" INTEGER NOT NULL CHECK ("invoice_line_id">=0),
  "return_id" INTEGER CHECK ("return_id">=0),
  "net" NUMERIC NOT NULL,
  "tax" NUMERIC NOT NULL,
  "approved_doc" INTEGER CHECK ("approved_doc">=0),
  PRIMARY KEY ("id"),
  UNIQUE ("approved_doc")
);
--> statement-breakpoint
CREATE TABLE "sales_customers" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "name" TEXT NOT NULL,
  "credit_limit" NUMERIC NOT NULL,
  "destination" TEXT NOT NULL,
  PRIMARY KEY ("id"),
  FOREIGN KEY ("id") REFERENCES "sales_documents" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_sales_customers" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "name" TEXT NOT NULL,
  "credit_limit" NUMERIC NOT NULL,
  "destination" TEXT NOT NULL,
  PRIMARY KEY ("id")
);
--> statement-breakpoint
CREATE TABLE "sales_delivery_evidence" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "shipment_id" INTEGER NOT NULL CHECK ("shipment_id">=0),
  "accepted" NUMERIC NOT NULL,
  "disputed" NUMERIC NOT NULL,
  PRIMARY KEY ("id"),
  CHECK (`accepted` + `disputed` > 0),
  FOREIGN KEY ("shipment_id") REFERENCES "sales_shipments" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("id") REFERENCES "sales_documents" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_sales_delivery_evidence" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "shipment_id" INTEGER NOT NULL CHECK ("shipment_id">=0),
  "accepted" NUMERIC NOT NULL,
  "disputed" NUMERIC NOT NULL,
  PRIMARY KEY ("id"),
  CHECK (`accepted` + `disputed` > 0)
);
--> statement-breakpoint
CREATE TABLE "sales_documents" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "day" TEXT NOT NULL,
  "actor_id" INTEGER NOT NULL CHECK ("actor_id">=0),
  "payload_hash" TEXT NOT NULL,
  "details" TEXT NOT NULL,
  UNIQUE ("unit_code","kind","reference"),
  CHECK (json_valid(`details`)),
  FOREIGN KEY ("unit_code") REFERENCES "units" ("code") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("actor_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_sales_documents" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "unit_code" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "day" TEXT NOT NULL,
  "actor_id" INTEGER NOT NULL CHECK ("actor_id">=0),
  "payload_hash" TEXT NOT NULL,
  "details" TEXT NOT NULL,
  UNIQUE ("unit_code","kind","reference"),
  CHECK (json_valid(`details`))
);
--> statement-breakpoint
CREATE TABLE "sales_fulfillment_history" (
  "doc_id" INTEGER NOT NULL CHECK ("doc_id">=0),
  "line_id" INTEGER NOT NULL CHECK ("line_id">=0),
  "reserved" NUMERIC NOT NULL,
  "pending_delivery" NUMERIC NOT NULL,
  "disputed" NUMERIC NOT NULL,
  "controlled" NUMERIC NOT NULL,
  "cancelled" NUMERIC NOT NULL,
  "billed" NUMERIC NOT NULL,
  PRIMARY KEY ("line_id","doc_id"),
  FOREIGN KEY ("line_id") REFERENCES "sales_lines" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("doc_id") REFERENCES "sales_documents" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_sales_fulfillment_history" (
  "doc_id" INTEGER NOT NULL CHECK ("doc_id">=0),
  "line_id" INTEGER NOT NULL CHECK ("line_id">=0),
  "reserved" NUMERIC NOT NULL,
  "pending_delivery" NUMERIC NOT NULL,
  "disputed" NUMERIC NOT NULL,
  "controlled" NUMERIC NOT NULL,
  "cancelled" NUMERIC NOT NULL,
  "billed" NUMERIC NOT NULL,
  PRIMARY KEY ("line_id","doc_id")
);
--> statement-breakpoint
CREATE TABLE "sales_funds" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "customer_id" INTEGER CHECK ("customer_id">=0),
  "order_id" INTEGER CHECK ("order_id">=0),
  "bank_tx_id" INTEGER CHECK ("bank_tx_id">=0),
  "kind" TEXT NOT NULL CHECK ("kind" IN ('unknown','deposit','credit')),
  "amount" NUMERIC NOT NULL,
  "remaining" NUMERIC NOT NULL,
  PRIMARY KEY ("id"),
  UNIQUE ("bank_tx_id"),
  CHECK (`remaining` between 0 and `amount`),
  FOREIGN KEY ("customer_id") REFERENCES "sales_customers" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("bank_tx_id") REFERENCES "bank_transactions" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("id") REFERENCES "sales_documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("order_id") REFERENCES "sales_orders" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_sales_funds" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "customer_id" INTEGER CHECK ("customer_id">=0),
  "order_id" INTEGER CHECK ("order_id">=0),
  "bank_tx_id" INTEGER CHECK ("bank_tx_id">=0),
  "kind" TEXT NOT NULL CHECK ("kind" IN ('unknown','deposit','credit')),
  "amount" NUMERIC NOT NULL,
  "remaining" NUMERIC NOT NULL,
  PRIMARY KEY ("id"),
  UNIQUE ("bank_tx_id"),
  CHECK (`remaining` between 0 and `amount`)
);
--> statement-breakpoint
CREATE TABLE "sales_fund_changes" (
  "doc_id" INTEGER NOT NULL CHECK ("doc_id">=0),
  "fund_id" INTEGER NOT NULL CHECK ("fund_id">=0),
  "delta" NUMERIC NOT NULL,
  PRIMARY KEY ("doc_id","fund_id"),
  FOREIGN KEY ("doc_id") REFERENCES "sales_documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("fund_id") REFERENCES "sales_funds" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_sales_fund_changes" (
  "doc_id" INTEGER NOT NULL CHECK ("doc_id">=0),
  "fund_id" INTEGER NOT NULL CHECK ("fund_id">=0),
  "delta" NUMERIC NOT NULL,
  PRIMARY KEY ("doc_id","fund_id")
);
--> statement-breakpoint
CREATE TABLE "sales_invoices" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "customer_id" INTEGER NOT NULL CHECK ("customer_id">=0),
  "open_item_id" INTEGER NOT NULL CHECK ("open_item_id">=0),
  "due" TEXT NOT NULL,
  "net" NUMERIC NOT NULL,
  "tax" NUMERIC NOT NULL,
  PRIMARY KEY ("id"),
  UNIQUE ("open_item_id"),
  FOREIGN KEY ("id") REFERENCES "sales_documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("open_item_id") REFERENCES "open_items" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("customer_id") REFERENCES "sales_customers" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_sales_invoices" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "customer_id" INTEGER NOT NULL CHECK ("customer_id">=0),
  "open_item_id" INTEGER NOT NULL CHECK ("open_item_id">=0),
  "due" TEXT NOT NULL,
  "net" NUMERIC NOT NULL,
  "tax" NUMERIC NOT NULL,
  PRIMARY KEY ("id"),
  UNIQUE ("open_item_id")
);
--> statement-breakpoint
CREATE TABLE "sales_invoice_lines" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "invoice_id" INTEGER NOT NULL CHECK ("invoice_id">=0),
  "line_id" INTEGER NOT NULL CHECK ("line_id">=0),
  "control_id" INTEGER CHECK ("control_id">=0),
  "qty" NUMERIC NOT NULL,
  "net" NUMERIC NOT NULL,
  "tax" NUMERIC NOT NULL,
  "credited_net" NUMERIC NOT NULL DEFAULT 0.00,
  "credited_tax" NUMERIC NOT NULL DEFAULT 0.00,
  CHECK (`credited_net` <= `net` and `credited_tax` <= `tax`),
  FOREIGN KEY ("line_id") REFERENCES "sales_lines" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("invoice_id") REFERENCES "sales_invoices" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("control_id") REFERENCES "sales_controls" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_sales_invoice_lines" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "invoice_id" INTEGER NOT NULL CHECK ("invoice_id">=0),
  "line_id" INTEGER NOT NULL CHECK ("line_id">=0),
  "control_id" INTEGER CHECK ("control_id">=0),
  "qty" NUMERIC NOT NULL,
  "net" NUMERIC NOT NULL,
  "tax" NUMERIC NOT NULL,
  "credited_net" NUMERIC NOT NULL DEFAULT 0.00,
  "credited_tax" NUMERIC NOT NULL DEFAULT 0.00,
  CHECK (`credited_net` <= `net` and `credited_tax` <= `tax`)
);
--> statement-breakpoint
CREATE TABLE "sales_lines" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "order_id" INTEGER NOT NULL CHECK ("order_id">=0),
  "contract_id" INTEGER NOT NULL CHECK ("contract_id">=0),
  "qty" NUMERIC NOT NULL,
  "cancelled" NUMERIC NOT NULL DEFAULT 0.000,
  "controlled" NUMERIC NOT NULL DEFAULT 0.000,
  "advance_qty" NUMERIC NOT NULL DEFAULT 0.000,
  "billed" NUMERIC NOT NULL DEFAULT 0.00,
  CHECK (`qty` > 0 and `cancelled` + `controlled` <= `qty` and `advance_qty` <= `qty` - `cancelled`),
  FOREIGN KEY ("contract_id") REFERENCES "sales_contracts" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("order_id") REFERENCES "sales_orders" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_sales_lines" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "order_id" INTEGER NOT NULL CHECK ("order_id">=0),
  "contract_id" INTEGER NOT NULL CHECK ("contract_id">=0),
  "qty" NUMERIC NOT NULL,
  "cancelled" NUMERIC NOT NULL DEFAULT 0.000,
  "controlled" NUMERIC NOT NULL DEFAULT 0.000,
  "advance_qty" NUMERIC NOT NULL DEFAULT 0.000,
  "billed" NUMERIC NOT NULL DEFAULT 0.00,
  CHECK (`qty` > 0 and `cancelled` + `controlled` <= `qty` and `advance_qty` <= `qty` - `cancelled`)
);
--> statement-breakpoint
CREATE TABLE "sales_orders" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "customer_id" INTEGER NOT NULL CHECK ("customer_id">=0),
  "approved_by" INTEGER CHECK ("approved_by">=0),
  "last_day" TEXT NOT NULL,
  PRIMARY KEY ("id"),
  FOREIGN KEY ("customer_id") REFERENCES "sales_customers" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("id") REFERENCES "sales_documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("approved_by") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_sales_orders" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "customer_id" INTEGER NOT NULL CHECK ("customer_id">=0),
  "approved_by" INTEGER CHECK ("approved_by">=0),
  "last_day" TEXT NOT NULL,
  PRIMARY KEY ("id")
);
--> statement-breakpoint
CREATE TABLE "sales_order_checks" (
  "line_id" INTEGER NOT NULL CHECK ("line_id">=0),
  "approval_id" INTEGER NOT NULL CHECK ("approval_id">=0),
  "available_qty" NUMERIC NOT NULL,
  "uncovered_qty" NUMERIC NOT NULL,
  "exposure" NUMERIC NOT NULL,
  "credit_limit" NUMERIC NOT NULL,
  PRIMARY KEY ("line_id"),
  FOREIGN KEY ("approval_id") REFERENCES "sales_documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("line_id") REFERENCES "sales_lines" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_sales_order_checks" (
  "line_id" INTEGER NOT NULL CHECK ("line_id">=0),
  "approval_id" INTEGER NOT NULL CHECK ("approval_id">=0),
  "available_qty" NUMERIC NOT NULL,
  "uncovered_qty" NUMERIC NOT NULL,
  "exposure" NUMERIC NOT NULL,
  "credit_limit" NUMERIC NOT NULL,
  PRIMARY KEY ("line_id")
);
--> statement-breakpoint
CREATE TABLE "sales_quotes" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "contract_id" INTEGER NOT NULL CHECK ("contract_id">=0),
  "qty" NUMERIC NOT NULL,
  "valid_until" TEXT NOT NULL,
  "accepted_order" INTEGER CHECK ("accepted_order">=0),
  PRIMARY KEY ("id"),
  FOREIGN KEY ("contract_id") REFERENCES "sales_contracts" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("id") REFERENCES "sales_documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("accepted_order") REFERENCES "sales_orders" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_sales_quotes" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "contract_id" INTEGER NOT NULL CHECK ("contract_id">=0),
  "qty" NUMERIC NOT NULL,
  "valid_until" TEXT NOT NULL,
  "accepted_order" INTEGER CHECK ("accepted_order">=0),
  PRIMARY KEY ("id")
);
--> statement-breakpoint
CREATE TABLE "sales_refunds" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "fund_id" INTEGER NOT NULL CHECK ("fund_id">=0),
  "bank_id" INTEGER NOT NULL CHECK ("bank_id">=0),
  "amount" NUMERIC NOT NULL,
  "destination" TEXT NOT NULL,
  "paid_tx" INTEGER CHECK ("paid_tx">=0),
  "approved_doc" INTEGER CHECK ("approved_doc">=0),
  PRIMARY KEY ("id"),
  UNIQUE ("paid_tx"),
  UNIQUE ("approved_doc"),
  FOREIGN KEY ("bank_id") REFERENCES "bank_accounts" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("approved_doc") REFERENCES "sales_documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("fund_id") REFERENCES "sales_funds" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("paid_tx") REFERENCES "bank_transactions" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("id") REFERENCES "sales_documents" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_sales_refunds" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "fund_id" INTEGER NOT NULL CHECK ("fund_id">=0),
  "bank_id" INTEGER NOT NULL CHECK ("bank_id">=0),
  "amount" NUMERIC NOT NULL,
  "destination" TEXT NOT NULL,
  "paid_tx" INTEGER CHECK ("paid_tx">=0),
  "approved_doc" INTEGER CHECK ("approved_doc">=0),
  PRIMARY KEY ("id"),
  UNIQUE ("paid_tx"),
  UNIQUE ("approved_doc")
);
--> statement-breakpoint
CREATE TABLE "sales_release_lots" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "return_id" INTEGER NOT NULL CHECK ("return_id">=0),
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  "location_id" INTEGER NOT NULL CHECK ("location_id">=0),
  "grade" TEXT NOT NULL,
  PRIMARY KEY ("id"),
  FOREIGN KEY ("id") REFERENCES "sales_documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("item_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("return_id") REFERENCES "sales_returns" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("location_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_sales_release_lots" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "return_id" INTEGER NOT NULL CHECK ("return_id">=0),
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  "location_id" INTEGER NOT NULL CHECK ("location_id">=0),
  "grade" TEXT NOT NULL,
  PRIMARY KEY ("id")
);
--> statement-breakpoint
CREATE TABLE "sales_reservations" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "line_id" INTEGER NOT NULL CHECK ("line_id">=0),
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  "location_id" INTEGER NOT NULL CHECK ("location_id">=0),
  "lot" TEXT NOT NULL,
  "qty" NUMERIC NOT NULL,
  "remaining" NUMERIC NOT NULL,
  PRIMARY KEY ("id"),
  CHECK (`remaining` between 0 and `qty`),
  FOREIGN KEY ("id") REFERENCES "sales_documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("item_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("line_id") REFERENCES "sales_lines" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("location_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_sales_reservations" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "line_id" INTEGER NOT NULL CHECK ("line_id">=0),
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  "location_id" INTEGER NOT NULL CHECK ("location_id">=0),
  "lot" TEXT NOT NULL,
  "qty" NUMERIC NOT NULL,
  "remaining" NUMERIC NOT NULL,
  PRIMARY KEY ("id"),
  CHECK (`remaining` between 0 and `qty`)
);
--> statement-breakpoint
CREATE TABLE "sales_returns" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "shipment_id" INTEGER NOT NULL CHECK ("shipment_id">=0),
  "control_id" INTEGER CHECK ("control_id">=0),
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  "qty" NUMERIC NOT NULL,
  "remaining" NUMERIC NOT NULL,
  "grade" TEXT NOT NULL,
  PRIMARY KEY ("id"),
  CHECK (`remaining` between 0 and `qty`),
  FOREIGN KEY ("control_id") REFERENCES "sales_controls" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("shipment_id") REFERENCES "sales_shipments" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("item_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("id") REFERENCES "sales_documents" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_sales_returns" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "shipment_id" INTEGER NOT NULL CHECK ("shipment_id">=0),
  "control_id" INTEGER CHECK ("control_id">=0),
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  "qty" NUMERIC NOT NULL,
  "remaining" NUMERIC NOT NULL,
  "grade" TEXT NOT NULL,
  PRIMARY KEY ("id"),
  CHECK (`remaining` between 0 and `qty`)
);
--> statement-breakpoint
CREATE TABLE "sales_shipments" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "reservation_id" INTEGER NOT NULL CHECK ("reservation_id">=0),
  "qty" NUMERIC NOT NULL,
  "pending" NUMERIC NOT NULL,
  "disputed" NUMERIC NOT NULL DEFAULT 0.000,
  "proof_id" INTEGER CHECK ("proof_id">=0),
  UNIQUE ("proof_id"),
  PRIMARY KEY ("id"),
  CHECK (`pending` >= 0 and `disputed` >= 0 and `pending` + `disputed` <= `qty`),
  FOREIGN KEY ("id") REFERENCES "sales_documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("proof_id") REFERENCES "sales_documents" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("reservation_id") REFERENCES "sales_reservations" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_sales_shipments" (
  "id" INTEGER NOT NULL CHECK ("id">=0),
  "reservation_id" INTEGER NOT NULL CHECK ("reservation_id">=0),
  "qty" NUMERIC NOT NULL,
  "pending" NUMERIC NOT NULL,
  "disputed" NUMERIC NOT NULL DEFAULT 0.000,
  "proof_id" INTEGER CHECK ("proof_id">=0),
  UNIQUE ("proof_id"),
  PRIMARY KEY ("id"),
  CHECK (`pending` >= 0 and `disputed` >= 0 and `pending` + `disputed` <= `qty`)
);
--> statement-breakpoint
CREATE TABLE "sales_transfers" (
  "event_id" INTEGER NOT NULL CHECK ("event_id">=0),
  "line_no" INTEGER NOT NULL CHECK ("line_no">=0),
  PRIMARY KEY ("event_id","line_no"),
  FOREIGN KEY ("event_id","line_no") REFERENCES "stock_movements" ("event_id","line_no") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_sales_transfers" (
  "event_id" INTEGER NOT NULL CHECK ("event_id">=0),
  "line_no" INTEGER NOT NULL CHECK ("line_no">=0),
  PRIMARY KEY ("event_id","line_no")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
  "token_hash" TEXT NOT NULL,
  "user_id" INTEGER NOT NULL CHECK ("user_id">=0),
  "role_code" TEXT NOT NULL,
  "unit_code" TEXT NOT NULL,
  "expires_at" TEXT NOT NULL,
  "revoked" INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY ("token_hash"),
  FOREIGN KEY ("user_id","role_code","unit_code") REFERENCES "user_roles" ("user_id","role_code","unit_code") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stock_balances" (
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  "location_id" INTEGER NOT NULL CHECK ("location_id">=0),
  "lot" TEXT NOT NULL,
  "qty" NUMERIC NOT NULL,
  "amount" NUMERIC NOT NULL,
  PRIMARY KEY ("item_id","location_id","lot"),
  CHECK (`qty` >= 0),
  FOREIGN KEY ("location_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("item_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_stock_balances" (
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  "location_id" INTEGER NOT NULL CHECK ("location_id">=0),
  "lot" TEXT NOT NULL,
  "qty" NUMERIC NOT NULL,
  "amount" NUMERIC NOT NULL,
  PRIMARY KEY ("item_id","location_id","lot"),
  CHECK (`qty` >= 0)
);
--> statement-breakpoint
CREATE TABLE "stock_movements" (
  "event_id" INTEGER NOT NULL CHECK ("event_id">=0),
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  "location_id" INTEGER NOT NULL CHECK ("location_id">=0),
  "lot" TEXT NOT NULL,
  "qty" NUMERIC NOT NULL,
  "amount" NUMERIC NOT NULL,
  "line_no" INTEGER NOT NULL DEFAULT 1 CHECK ("line_no">=0),
  PRIMARY KEY ("event_id","line_no"),
  FOREIGN KEY ("location_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("item_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("event_id") REFERENCES "posting_events" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_stock_movements" (
  "event_id" INTEGER NOT NULL CHECK ("event_id">=0),
  "item_id" INTEGER NOT NULL CHECK ("item_id">=0),
  "location_id" INTEGER NOT NULL CHECK ("location_id">=0),
  "lot" TEXT NOT NULL,
  "qty" NUMERIC NOT NULL,
  "amount" NUMERIC NOT NULL,
  "line_no" INTEGER NOT NULL DEFAULT 1 CHECK ("line_no">=0),
  PRIMARY KEY ("event_id","line_no")
);
--> statement-breakpoint
CREATE TABLE "supplier_credit_notes" (
  "vendor_code" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "return_id" INTEGER NOT NULL CHECK ("return_id">=0),
  PRIMARY KEY ("vendor_code","reference"),
  UNIQUE ("return_id"),
  FOREIGN KEY ("return_id") REFERENCES "purchase_returns" ("doc_id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_supplier_credit_notes" (
  "vendor_code" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "return_id" INTEGER NOT NULL CHECK ("return_id">=0),
  PRIMARY KEY ("vendor_code","reference"),
  UNIQUE ("return_id")
);
--> statement-breakpoint
CREATE TABLE "supplier_invoice_keys" (
  "vendor_code" TEXT NOT NULL,
  "invoice_number" TEXT NOT NULL,
  "invoice_id" INTEGER NOT NULL CHECK ("invoice_id">=0),
  UNIQUE ("invoice_id"),
  PRIMARY KEY ("vendor_code","invoice_number"),
  FOREIGN KEY ("invoice_id") REFERENCES "purchase_documents" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_supplier_invoice_keys" (
  "vendor_code" TEXT NOT NULL,
  "invoice_number" TEXT NOT NULL,
  "invoice_id" INTEGER NOT NULL CHECK ("invoice_id">=0),
  UNIQUE ("invoice_id"),
  PRIMARY KEY ("vendor_code","invoice_number")
);
--> statement-breakpoint
CREATE TABLE "tbs_receipt_claims" (
  "inspection_id" INTEGER NOT NULL CHECK ("inspection_id">=0),
  "event_id" INTEGER NOT NULL CHECK ("event_id">=0),
  PRIMARY KEY ("inspection_id"),
  UNIQUE ("event_id"),
  FOREIGN KEY ("inspection_id") REFERENCES "purchase_inspections" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("event_id") REFERENCES "posting_events" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_tbs_receipt_claims" (
  "inspection_id" INTEGER NOT NULL CHECK ("inspection_id">=0),
  "event_id" INTEGER NOT NULL CHECK ("event_id">=0),
  PRIMARY KEY ("inspection_id"),
  UNIQUE ("event_id")
);
--> statement-breakpoint
CREATE TABLE "units" (
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  PRIMARY KEY ("code")
);
--> statement-breakpoint
CREATE TABLE "users" (
  "id" INTEGER PRIMARY KEY CHECK ("id">=0),
  "email" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "active" INTEGER NOT NULL DEFAULT 1,
  UNIQUE ("email")
);
--> statement-breakpoint
CREATE TABLE "user_roles" (
  "user_id" INTEGER NOT NULL CHECK ("user_id">=0),
  "role_code" TEXT NOT NULL,
  "unit_code" TEXT NOT NULL,
  PRIMARY KEY ("user_id","role_code","unit_code"),
  FOREIGN KEY ("role_code") REFERENCES "roles" ("code") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("user_id") REFERENCES "users" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("unit_code") REFERENCES "units" ("code") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "vendor_credits" (
  "event_id" INTEGER NOT NULL CHECK ("event_id">=0),
  "vendor_id" INTEGER NOT NULL CHECK ("vendor_id">=0),
  "amount" NUMERIC NOT NULL,
  "outstanding" NUMERIC NOT NULL,
  PRIMARY KEY ("event_id"),
  CHECK (`amount` > 0),
  CHECK (`outstanding` between 0 and `amount`),
  FOREIGN KEY ("event_id") REFERENCES "posting_events" ("id") DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY ("vendor_id") REFERENCES "master_records" ("id") DEFERRABLE INITIALLY DEFERRED
);
--> statement-breakpoint
CREATE TABLE "stage_vendor_credits" (
  "event_id" INTEGER NOT NULL CHECK ("event_id">=0),
  "vendor_id" INTEGER NOT NULL CHECK ("vendor_id">=0),
  "amount" NUMERIC NOT NULL,
  "outstanding" NUMERIC NOT NULL,
  PRIMARY KEY ("event_id"),
  CHECK (`amount` > 0),
  CHECK (`outstanding` between 0 and `amount`)
);
