-- Only reverse an unused installation. Never discard account data during a rollback.
LOCK TABLE "user", "session", account, verification, project IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
  IF EXISTS (SELECT FROM "user") OR EXISTS (SELECT FROM verification)
     OR EXISTS (SELECT FROM "session") OR EXISTS (SELECT FROM account)
     OR EXISTS (SELECT FROM project) THEN
    RAISE EXCEPTION 'Account tables contain data';
  END IF;
END $$;
DROP TABLE project, verification, account, "session", "user";
