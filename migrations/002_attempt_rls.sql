-- Phase 3: defense in depth on learning attempts. App connections must be
-- non-owner and NOBYPASSRLS. Identity is set only in the server transaction.
BEGIN;
ALTER TABLE linda_school.lesson_attempts ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='linda_school' AND tablename='lesson_attempts' AND policyname='family_attempt_read') THEN
    CREATE POLICY family_attempt_read ON linda_school.lesson_attempts FOR SELECT
      USING (EXISTS (
        SELECT 1 FROM linda_school.accounts learner
        WHERE learner.id=child_id AND learner.role='child' AND
          (learner.id::text=nullif(current_setting('linda_school.actor_id',true),'')
          OR learner.parent_id::text=nullif(current_setting('linda_school.actor_id',true),''))
      ));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='linda_school' AND tablename='lesson_attempts' AND policyname='family_attempt_insert') THEN
    CREATE POLICY family_attempt_insert ON linda_school.lesson_attempts FOR INSERT
      WITH CHECK (child_id::text=nullif(current_setting('linda_school.actor_id',true),''));
  END IF;
END $$;
COMMIT;
