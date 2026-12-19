-- Run with the migration connection, never with application credentials.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_roles
    WHERE rolname = current_user AND (rolsuper OR rolbypassrls)
  ) THEN
    RAISE EXCEPTION 'The migration owner needs BYPASSRLS for security-definer functions on forced-RLS tables';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_roles
    WHERE rolname = 'razona_runtime' AND rolcanlogin
      AND NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication OR rolinherit)
      AND NOT EXISTS (SELECT FROM pg_auth_members WHERE member = pg_roles.oid)
  ) OR has_schema_privilege('razona_runtime', 'public', 'CREATE') THEN
    RAISE EXCEPTION 'Provision a separate, restricted razona_runtime SQL login before migration';
  END IF;
END
$$;
