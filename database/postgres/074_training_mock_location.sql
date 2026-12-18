BEGIN;
-- Extend only the two existing signal-kind / evidence-minimum checks.
DO $$
DECLARE c record;
BEGIN
 FOR c IN SELECT conname FROM pg_constraint
 WHERE conrelid='sb78.training_integrity_signals'::regclass
   AND contype='c' AND pg_get_constraintdef(oid) LIKE '%location_conflict%'
 LOOP
  EXECUTE format('ALTER TABLE sb78.training_integrity_signals DROP CONSTRAINT %I',c.conname);
 END LOOP;
END $$;
ALTER TABLE sb78.training_integrity_signals
 ADD CONSTRAINT training_integrity_signal_kind_allowed CHECK(kind IN ('location_conflict','mock_location','repeated_solo','repeated_pair')),
 ADD CONSTRAINT training_integrity_signal_evidence_min CHECK(kind IN ('location_conflict','mock_location') OR evidence_count>=5);
COMMIT;
