#!/usr/bin/env bash
set -euo pipefail

: "${POSTGRES_DB:?POSTGRES_DB is required}"
: "${POSTGRES_USER:?POSTGRES_USER is required}"
: "${APP_DB_PASSWORD:?APP_DB_PASSWORD is required}"
: "${BACKUP_DB_PASSWORD:?BACKUP_DB_PASSWORD is required}"

psql \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" \
  --set=app_password="$APP_DB_PASSWORD" \
  --set=backup_password="$BACKUP_DB_PASSWORD" \
  --set=database_name="$POSTGRES_DB" \
  --set=owner_role="$POSTGRES_USER" <<'EOSQL'
\set ON_ERROR_STOP on

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'changemappers_app') THEN
    CREATE ROLE changemappers_app LOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'changemappers_backup') THEN
    CREATE ROLE changemappers_backup LOGIN;
  END IF;
END
$$;

ALTER ROLE changemappers_app WITH PASSWORD :'app_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
ALTER ROLE changemappers_backup WITH PASSWORD :'backup_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;

GRANT CONNECT ON DATABASE :database_name TO changemappers_app, changemappers_backup;
GRANT USAGE ON SCHEMA public TO changemappers_app, changemappers_backup;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM changemappers_app;
REVOKE CREATE ON SCHEMA public FROM changemappers_backup;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO changemappers_app;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO changemappers_app;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO changemappers_backup;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO changemappers_backup;

ALTER DEFAULT PRIVILEGES FOR ROLE :owner_role IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO changemappers_app;
ALTER DEFAULT PRIVILEGES FOR ROLE :owner_role IN SCHEMA public
  GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO changemappers_app;
ALTER DEFAULT PRIVILEGES FOR ROLE :owner_role IN SCHEMA public
  GRANT SELECT ON TABLES TO changemappers_backup;
ALTER DEFAULT PRIVILEGES FOR ROLE :owner_role IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO changemappers_backup;
EOSQL
