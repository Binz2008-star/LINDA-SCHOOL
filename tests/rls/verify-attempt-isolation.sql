-- Run only as linda_app against the empty dedicated education test DB.
-- All synthetic fixtures are rolled back. Never run against production.
DO $check$
DECLARE
  p1 uuid := 'd6110000-0000-4000-8000-000000000001';
  p2 uuid := 'd6110000-0000-4000-8000-000000000002';
  c1 uuid := 'd6110000-0000-4000-8000-000000000003';
  c2 uuid := 'd6110000-0000-4000-8000-000000000004';
  a1 uuid := 'd6110000-0000-4000-8000-000000000005';
  a2 uuid := 'd6110000-0000-4000-8000-000000000006';
BEGIN
  BEGIN
    INSERT INTO linda_school.accounts(id,username,nickname,password_hash,role)
      VALUES (p1,'rls_guardian_one','Synthetic A','fixture','parent'), (p2,'rls_guardian_two','Synthetic B','fixture','parent');
    INSERT INTO linda_school.accounts(id,username,nickname,password_hash,role,parent_id,learning_level)
      VALUES (c1,'rls_learner_one','Synthetic child A','fixture','child',p1,'primary'),
             (c2,'rls_learner_two','Synthetic child B','fixture','child',p2,'primary');
    PERFORM set_config('linda_school.actor_id',c1::text,true);
    INSERT INTO linda_school.lesson_attempts(child_id,attempt_id,lesson_id,correct,total) VALUES(c1,a1,'math-v1',1,2);
    PERFORM set_config('linda_school.actor_id',c2::text,true);
    INSERT INTO linda_school.lesson_attempts(child_id,attempt_id,lesson_id,correct,total) VALUES(c2,a2,'math-v1',2,2);
    PERFORM set_config('linda_school.actor_id','',true);
    IF current_user <> 'linda_app' THEN RAISE EXCEPTION 'wrong role'; END IF;
    IF (SELECT count(*) FROM linda_school.lesson_attempts) <> 0 THEN RAISE EXCEPTION 'no context must deny'; END IF;
    PERFORM set_config('linda_school.actor_id',p1::text,true);
    IF (SELECT count(*) FROM linda_school.lesson_attempts) <> 1 OR EXISTS(SELECT 1 FROM linda_school.lesson_attempts WHERE child_id=c2) THEN RAISE EXCEPTION 'guardian isolation failed'; END IF;
    PERFORM set_config('linda_school.actor_id',c1::text,true);
    IF (SELECT count(*) FROM linda_school.lesson_attempts) <> 1 OR EXISTS(SELECT 1 FROM linda_school.lesson_attempts WHERE child_id=c2) THEN RAISE EXCEPTION 'child isolation failed'; END IF;
    BEGIN
      INSERT INTO linda_school.lesson_attempts(child_id,attempt_id,lesson_id,correct,total)
        VALUES(c2,a1,'math-v1',1,2);
      RAISE EXCEPTION 'cross child insertion unexpectedly succeeded';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    INSERT INTO linda_school.lesson_attempts(child_id,attempt_id,lesson_id,correct,total)
      VALUES(c1,a2,'math-v1',2,2);
    IF (SELECT count(*) FROM linda_school.lesson_attempts) <> 2 THEN RAISE EXCEPTION 'own insertion failed'; END IF;
    PERFORM set_config('linda_school.actor_id',p1::text,true);
    BEGIN
      INSERT INTO linda_school.lesson_attempts(child_id,attempt_id,lesson_id,correct,total)
        VALUES(c1,'d6110000-0000-4000-8000-000000000007','math-v1',1,2);
      RAISE EXCEPTION 'guardian insertion unexpectedly succeeded';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    PERFORM set_config('linda_school.actor_id',p2::text,true);
    IF (SELECT count(*) FROM linda_school.lesson_attempts) <> 1 OR EXISTS(SELECT 1 FROM linda_school.lesson_attempts WHERE child_id=c1) THEN RAISE EXCEPTION 'second guardian isolation failed'; END IF;
    RAISE SQLSTATE 'ZX001' USING MESSAGE = 'rollback synthetic fixtures';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
  END;
END $check$;