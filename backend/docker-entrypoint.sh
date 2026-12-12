#!/bin/sh
# Apply migrations, then replace this shell with the server so it receives stop signals.
set -e

alembic upgrade head

exec "$@"
