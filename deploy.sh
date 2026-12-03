#!/bin/bash
set -e

cd /home/profuso-astro

echo "📥 Bajando cambios..."
git pull origin main

echo "🛑 Deteniendo contenedor..."
docker compose down app

echo "🔨 Reconstruyendo imagen..."
docker compose build --no-cache app

echo "🚀 Desplegando..."
docker compose up -d app

echo "🧹 Limpiando imágenes viejas..."
docker image prune -f
docker system prune -f

echo "✅ Deploy completado!"
docker compose ps