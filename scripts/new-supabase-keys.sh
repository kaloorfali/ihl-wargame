#!/usr/bin/env bash
# Prepares new keys for a self-hosted Supabase. Run it on the server.
#
#   bash new-supabase-keys.sh [path to the .env file of Supabase]
#
# It backs up the database and writes a copy of the .env file with a new JWT secret and
# the two keys that belong to it. Nothing that is running changes, and no secret is printed.
set -euo pipefail
umask 077

fail() { echo "Stopped: $1" >&2; exit 1; }
command -v openssl >/dev/null || fail "openssl is missing."

env_file="${1:-}"
auth_container=""
if command -v docker >/dev/null; then
    auth_container="$(docker ps --format '{{.ID}} {{.Image}}' | awk '!found && $2 ~ /supabase\/gotrue/ { print $1; found = 1 }')"
fi
if [ -z "$env_file" ] && [ -n "$auth_container" ]; then
    folder="$(docker inspect -f '{{ index .Config.Labels "com.docker.compose.project.working_dir" }}' "$auth_container")"
    env_file="$folder/.env"
    # Supabase can have been started with another file: docker compose --env-file ...
    used="$(docker inspect -f '{{ index .Config.Labels "com.docker.compose.project.environment_file" }}' "$auth_container")"
    if [ -n "$used" ] && [ -f "$used" ]; then env_file="$used"; fi
fi
[ -n "$env_file" ] && [ -f "$env_file" ] || fail "no .env file found. Give its path: bash $0 /path/to/.env"
for name in JWT_SECRET ANON_KEY SERVICE_ROLE_KEY; do
    grep -q "^$name=" "$env_file" || fail "$env_file has no $name, so it is not the .env file of Supabase."
done

target="$PWD/supabase-keys-$(date +%Y%m%d-%H%M%S)"
mkdir "$target"
echo "Uses $env_file"

if [ -n "$auth_container" ]; then
    project="$(docker inspect -f '{{ index .Config.Labels "com.docker.compose.project" }}' "$auth_container")"
    database="$(docker ps --filter "label=com.docker.compose.project=$project" --format '{{.ID}} {{.Image}}' | awk '!found && $2 ~ /supabase\/postgres(:|$)/ { print $1; found = 1 }')"
    [ -n "$database" ] || fail "the database container was not found, so no backup could be made."
    echo "Backing up the database ..."
    # The internal database can hold many gigabytes of old log lines, which are left out.
    docker exec "$database" pg_dumpall -U supabase_admin --exclude-database=_supabase | gzip > "$target/database.sql.gz"
    if docker exec "$database" psql -U supabase_admin -d postgres -Atc "select 1 from pg_database where datname = '_supabase'" | grep -q 1; then
        docker exec "$database" pg_dump -U supabase_admin -d _supabase --exclude-table-data='_analytics.log_events*' | gzip > "$target/database-internal.sql.gz"
    fi
    du -h "$target"/database*.sql.gz | sed 's/^/  /'
else
    echo "Supabase does not run on this machine: NO backup of the database was made."
fi

base64url() { openssl base64 -A | tr '+/' '-_' | tr -d '='; }
secret="$(openssl rand -hex 32)"
issued="$(date +%s)"
expires=$((issued + 10 * 365 * 24 * 3600))
make_key() {
    local content
    content="$(printf '{"alg":"HS256","typ":"JWT"}' | base64url).$(printf '{"role":"%s","iss":"supabase","iat":%s,"exp":%s}' "$1" "$issued" "$expires" | base64url)"
    printf '%s.%s' "$content" "$(printf '%s' "$content" | openssl dgst -sha256 -hmac "$secret" -binary | base64url)"
}
anon="$(make_key anon)"
service="$(make_key service_role)"

while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in
        JWT_SECRET=*) echo "JWT_SECRET=$secret" ;;
        ANON_KEY=*) echo "ANON_KEY=$anon" ;;
        SERVICE_ROLE_KEY=*) echo "SERVICE_ROLE_KEY=$service" ;;
        *) printf '%s\n' "$line" ;;
    esac
done < "$env_file" > "$target/supabase.env"
printf 'NEXT_PUBLIC_SUPABASE_ANON_KEY=%s\nSUPABASE_ANON_KEY=%s\n' "$anon" "$anon" > "$target/app.env"
printf 'SUPABASE_SERVICE_ROLE_KEY=%s\nSUPABASE_ANON_KEY=%s\n' "$service" "$anon" > "$target/mcp.env"
cp "$env_file" "$target/supabase-before.env"

echo
echo "New files, readable only by you:"
echo "  $target/supabase.env   the whole environment of Supabase"
echo "  $target/app.env        the key for the web app"
echo "  $target/mcp.env        the keys for the MCP server"

known='^(POSTGRES_PASSWORD=your-super-secret-and-long-postgres-password|DASHBOARD_PASSWORD=(this_password_is_insecure_and_should_be_updated|supabase)|SECRET_KEY_BASE=UpNVntn3cDxHJpq99YMc1T1AQgQpc8kfYTuRgBiYa15BLrx8etQoXz3gZv1/u2oq|VAULT_ENC_KEY=your-encryption-key-32-chars-min|PG_META_CRYPTO_KEY=your-encryption-key-32-chars-min|LOGFLARE_[A-Z_]*=your-super-secret-and-long-logflare-key.*)'
if left="$(grep -oE "$known" "$env_file" | cut -d= -f1)" && [ -n "$left" ]; then
    echo
    echo "These still have the public example value and should be changed too:"
    echo "$left" | sed 's/^/  /'
fi
echo
echo "Nothing that is running has changed yet. Delete the folder when everything works."
