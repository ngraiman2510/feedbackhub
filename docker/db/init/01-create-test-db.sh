#!/bin/sh
# Create the test database (<POSTGRES_DB>_test).
# The postgres image runs this once, when the data volume is first set up.
set -e

psql -v ON_ERROR_STOP=1 -v test_db="${POSTGRES_DB}_test" \
    --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
CREATE DATABASE :"test_db";
SQL
