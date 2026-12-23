.PHONY: help dev dev-backend dev-frontend test test-backend test-frontend lint seed train build docker-up docker-down

help:
	@echo "MediAssist AI - Available Commands:"
	@echo "  make dev            - Run backend and frontend concurrently"
	@echo "  make dev-backend    - Start FastAPI uvicorn dev server"
	@echo "  make dev-frontend   - Start Vite frontend dev server"
	@echo "  make test           - Run all backend and frontend tests"
	@echo "  make test-backend   - Run pytest test suite"
	@echo "  make test-frontend  - Run Vitest component tests"
	@echo "  make lint           - Run ruff on backend and eslint on frontend"
	@echo "  make seed           - Seed database with synthetic hospital data"
	@echo "  make train          - Train disease, no-show, and intent ML models"
	@echo "  make docker-up      - Build and spin up containers via docker-compose"
	@echo "  make docker-down    - Stop running docker containers"

dev-backend:
	cd backend && uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

dev-frontend:
	cd frontend && npm run dev

dev:
	@echo "Starting MediAssist AI in development mode..."
	python -m scripts.run_dev

test-backend:
	cd backend && pytest -v --tb=short

test-frontend:
	cd frontend && npm test

test: test-backend test-frontend

lint:
	ruff check backend/
	cd frontend && npm run lint

seed:
	python scripts/seed_db.py

train:
	python backend/ml/train_noshow.py
	python backend/ml/train_disease.py
	python backend/ml/train_intent.py

build:
	cd frontend && npm run build

docker-up:
	docker compose up --build

docker-down:
	docker compose down
