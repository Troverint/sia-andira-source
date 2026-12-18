-- Demo accounts remain passwordless. Existing users and posted records are preserved.
ALTER TABLE users ADD COLUMN password_hash TEXT;
--> statement-breakpoint
ALTER TABLE employees ADD COLUMN user_id INTEGER REFERENCES users(id);
--> statement-breakpoint
CREATE UNIQUE INDEX idx_employees_user_id ON employees(user_id);
--> statement-breakpoint
ALTER TABLE stage_employees ADD COLUMN user_id INTEGER;
--> statement-breakpoint
CREATE UNIQUE INDEX idx_stage_employees_user_id ON stage_employees(user_id);
--> statement-breakpoint
ALTER TABLE payroll_runs ADD COLUMN verified_by INTEGER REFERENCES users(id);
--> statement-breakpoint
ALTER TABLE stage_payroll_runs ADD COLUMN verified_by INTEGER;
--> statement-breakpoint
-- Limit backfill to this training account, already assigned to PKS.
INSERT INTO user_roles(user_id,role_code,unit_code)
 SELECT u.id,'akuntansi','KEBUN' FROM users u
 JOIN user_roles g ON g.user_id=u.id AND g.role_code='akuntansi' AND g.unit_code='PKS'
 WHERE u.email='akuntansi@andira.test' AND EXISTS (SELECT 1 FROM units WHERE code='KEBUN')
 AND NOT EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id=u.id AND r.role_code='akuntansi' AND r.unit_code='KEBUN');
