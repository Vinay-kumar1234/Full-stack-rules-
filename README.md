# Full-Stack Enterprise Starter Guide

This workspace contains a production-ready checklist, sample architectures, and runnable starter commands for a full-stack (Node.js + React) project.

## Quick Start (Local)

```bash
# Backend (Express + TypeScript)
npx degit srt/ts-express-starter backend
cd backend
cp .env.example .env  # set DATABASE_URL, REDIS_URL, JWT_SECRET
npm install
npm run db:migrate
npm run dev  # default http://localhost:3001

# Frontend (Next.js + TypeScript)
cd ..
npx create-next-app@latest frontend --ts --eslint --app
cd frontend
npm install
npm run dev  # http://localhost:3000
```

## Where Things Live
- Backend: /backend/src/controllers, /backend/src/services, /backend/src/repositories, /backend/src/middleware
- Frontend: /frontend/app (or /pages), /frontend/components, /frontend/lib, /frontend/styles
- Tests: /backend/tests/unit, /backend/tests/integration, /backend/tests/e2e and /frontend/__tests__
- Database: /backend/migrations, ORM schema if used (Prisma/Drizzle)
- DevOps: /.github/workflows, /k8s, Dockerfile, docker-compose.yml
- Docs: /docs/openapi.yaml, README.md

## Coding Rules
- Functions camelCase; classes/types PascalCase; constants/env UPPER_SNAKE_CASE
- Controllers stay thin; services hold business logic; repositories own persistence
- Validate inputs at edges (Joi/Zod); use centralized error handling and structured logging
- Favor async/await; keep functions small and composable; avoid boilerplate via shared helpers

## Testing
- Unit: services/utils with mocks
- Integration: API + database (use docker-compose for Postgres/Redis)
- E2E: user journeys with Playwright or Cypress
- Coverage goal: >80% meaningful lines, focused on critical paths

## Deployment
- Build image: `docker build -t your/app .`
- Local stack: `docker-compose up -d`
- CI flow: lint → type-check → test → build → push image → deploy
- Kubernetes: apply manifests in /k8s with readiness/liveness probes and resource limits

## Observability & Security
- Endpoints: /health, /ready, /metrics
- Security: rate limiting, Helmet, parameterized queries, secrets in vault, JWT + refresh + RBAC

## Notes
- Replace placeholder migration DDL with your real schema before deploying.
- Ensure docker-compose service names align with DATABASE_URL and REDIS_URL.
