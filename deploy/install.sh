#!/usr/bin/env bash
# Instala o SistemaJá num VPS Ubuntu. Uso: sudo bash install.sh
set -euo pipefail

if ss -ltn | grep -qE ':(80|443)\s'; then
  echo "As portas 80/443 já estão em uso neste servidor. Não vou instalar por cima. Veja o que usa: ss -ltnp | grep -E ':(80|443)\s'"
  exit 1
fi

if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi

mkdir -p /opt/sistemaja && cd /opt/sistemaja
if [ ! -d repo ]; then git clone --depth 1 https://github.com/kaiquelenza94-dot/sistemaja repo; else git -C repo pull; fi
cd repo/deploy

if [ ! -f .env ]; then
  cp ../.env.example .env
  echo
  echo ">>> Edite o arquivo /opt/sistemaja/repo/deploy/.env com suas chaves e rode este script de novo."
  echo "    nano /opt/sistemaja/repo/deploy/.env"
  exit 0
fi

docker compose --env-file .env up -d --build
echo "Pronto. Confira: docker compose ps"
