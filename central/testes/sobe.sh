#!/bin/bash
# Sobe banco, login e Asaas de mentira, e a central em http://localhost:3200. Precisa de Postgres e de `npm install`.
set -e; cd "$(dirname "$0")/.."; PG=$(ls -d /usr/lib/postgresql/*/bin | tail -1); D=/tmp/central-pg; R=${PGRST:-/tmp/pgrst/postgrest}
[ -x "$R" ] || { mkdir -p "$(dirname "$R")"; curl -sSfL https://github.com/PostgREST/postgrest/releases/download/v12.2.3/postgrest-v12.2.3-linux-static-x64.tar.xz | tar xJ -C "$(dirname "$R")"; }
if [ -f $D/postmaster.pid ]; then su postgres -c "$PG/pg_ctl -D $D stop -m immediate" >/dev/null || true; fi
for p in /tmp/central-*.pid; do [ -f "$p" ] && kill "$(cat "$p")" 2>/dev/null || true; done
rm -rf $D; mkdir $D; chown postgres $D
su postgres -c "$PG/initdb -D $D -U postgres -A trust >/dev/null && $PG/pg_ctl -D $D -o '-p 5498 -k /tmp -c listen_addresses= -c fsync=off' -l /tmp/central-pg.log -w start >/dev/null"
P="psql -h /tmp -p 5498 -U postgres -qAtX -v ON_ERROR_STOP=1"; $P -c 'create database central'
$P -d central -f testes/base.sql; for f in supabase/migrations/*.sql; do $P -d central -f "$f" >/dev/null; done
PGRST_DB_URI="postgres://authenticator@/central?host=/tmp&port=5498" PGRST_DB_SCHEMAS=public,central PGRST_DB_ANON_ROLE=anon PGRST_JWT_SECRET=segredo-local-de-teste-com-mais-de-32-letras PGRST_SERVER_PORT=3098 "$R" >/tmp/central-rest.log 2>&1 & echo $! >/tmp/central-rest.pid
export ASAAS_API_URL=http://127.0.0.1:4021 ASAAS_API_KEY=teste-asaas ASAAS_WEBHOOK_TOKEN=senha-dos-avisos-de-teste-com-mais-de-32 CRON_SECRET=segredo-do-agendador COFRE_SEGREDO=cofre-de-teste-com-mais-de-trinta-e-duas-letras
node testes/supabase-falso.js >/tmp/central-supabase.log 2>&1 & echo $! >/tmp/central-supabase.pid
node testes/asaas-falso.js >/tmp/central-asaas.log 2>&1 & echo $! >/tmp/central-asaas.pid
mapfile -t K < <(node testes/supabase-falso.js chaves)
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54331 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${K[0]} SUPABASE_SECRET_KEY=${K[1]} NEXT_PUBLIC_SITE_URL=http://localhost:3200
npx next build >/tmp/central-build.log 2>&1 || { tail -40 /tmp/central-build.log; exit 1; }
cp -r .next/static .next/standalone/.next/static
PORT=3200 HOSTNAME=localhost node .next/standalone/server.js >/tmp/central-site.log 2>&1 & echo $! >/tmp/central-site.pid
for i in $(seq 40); do curl -s -o /dev/null http://localhost:3200/entrar && break; sleep .5; done; echo pronto
