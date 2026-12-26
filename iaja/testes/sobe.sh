#!/bin/bash
# Sobe banco, login, IAs e Asaas de mentira, e o site em http://localhost:3100. Precisa de Postgres 16 e de `npm install`.
set -e; cd "$(dirname "$0")/.."; PG=$(ls -d /usr/lib/postgresql/*/bin | tail -1); D=/tmp/iaja-pg
if [ -f $D/postmaster.pid ]; then su postgres -c "$PG/pg_ctl -D $D stop -m immediate" >/dev/null || true; fi
for p in /tmp/iaja-*.pid; do [ -f "$p" ] && kill "$(cat "$p")" 2>/dev/null || true; done
rm -rf $D; mkdir $D; chown postgres $D
su postgres -c "$PG/initdb -D $D -U postgres -A trust >/dev/null && $PG/pg_ctl -D $D -o '-p 5499 -k /tmp -c listen_addresses= -c fsync=off' -l /tmp/iaja-pg.log -w start >/dev/null"
P="psql -h /tmp -p 5499 -U postgres -qAtX -v ON_ERROR_STOP=1"; $P -c 'create database iaja'
$P -d iaja -f testes/base.sql; # "junto": põe antes o banco inteiro do SistemaJá, para provar que os dois convivem
[ "$1" = junto ] && for f in ../supabase/migrations/*.sql; do $P -d iaja -f "$f" >/dev/null; done
for f in supabase/migrations/*.sql; do $P -d iaja -f "$f" >/dev/null; done
node testes/supabase-falso.js >/tmp/iaja-supabase.log 2>&1 & echo $! >/tmp/iaja-supabase.pid
node testes/ias-falsas.js >/tmp/iaja-ias.log 2>&1 & echo $! >/tmp/iaja-ias.pid
export ASAAS_API_URL=http://127.0.0.1:4020 ASAAS_API_KEY=teste-asaas ASAAS_WEBHOOK_TOKEN=senha-dos-avisos-de-teste-com-mais-de-32
node testes/asaas-falso.js >/tmp/iaja-asaas.log 2>&1 & echo $! >/tmp/iaja-asaas.pid
mapfile -t K < <(node testes/supabase-falso.js chaves)
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${K[0]} SUPABASE_SECRET_KEY=${K[1]} NEXT_PUBLIC_SITE_URL=http://localhost:3100 DOLAR=5.60 IA_TESTE_URL=http://127.0.0.1:4010
export OPENAI_API_KEY=teste-openai ANTHROPIC_API_KEY=teste-anthropic GEMINI_API_KEY=teste-google XAI_API_KEY=teste-xai DEEPSEEK_API_KEY=teste-deepseek FAL_KEY=teste-fal
[ "$1" = "so-banco" ] && exit 0
npx next build >/tmp/iaja-build.log 2>&1 || { tail -40 /tmp/iaja-build.log; exit 1; }
cp -r .next/static .next/standalone/.next/static; cp -r public .next/standalone/public
PORT=3100 HOSTNAME=localhost node .next/standalone/server.js >/tmp/iaja-site.log 2>&1 & echo $! >/tmp/iaja-site.pid
for i in $(seq 40); do curl -s -o /dev/null http://localhost:3100/ && break; sleep .5; done; echo pronto
