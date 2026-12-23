# Production Docker images

The development stack (`docker-compose.yml`, `backend/Dockerfile`) is unchanged and is still the
daily workflow. This guide covers the production images and `docker-compose.prod.yml`.

| Image | Dockerfile | Base | Runs as | Size (measured) |
|-------|-----------|------|---------|-----------------|
| `hrms-backend:prod` | `backend/Dockerfile.prod` | `node:20-alpine` | `node` (uid 1000) | 345 MB |
| `hrms-frontend:prod` | `frontend/Dockerfile.prod` | `nginxinc/nginx-unprivileged:alpine` | `nginx` (uid 101) | 93 MB |

Sizes as reported by `docker image ls` on Docker Desktop (Windows).

## How the images work

**Backend** (multi-stage): the build stage runs `npm ci` and `npm run build`; the runtime stage keeps
only production dependencies (`npm ci --omit=dev`) and `dist`, with `NODE_ENV=production`.
`docker-entrypoint.sh` (started through `tini`, so `docker stop` shuts node down cleanly):

1. waits until the database accepts connections (`DB_WAIT_RETRIES` attempts, 2 s apart);
2. runs the pending migrations from the compiled code (`npm run migration:run:prod`);
3. runs the seed (`node dist/database/seed.js`) only when `RUN_SEED=true`;
4. starts the API with `exec node dist/main.js`.

The image health check calls `GET /api/health` with node.

**Frontend** (multi-stage): the build stage runs `npm ci` and `npm run build`; nginx serves `dist`.
The app calls the API on the same origin under `/api`, and nginx forwards `/api/` to `BACKEND_URL`.
`frontend/nginx.conf.template` is filled in from the environment when the container starts
(listen port `PORT`, upstream `BACKEND_URL`). It serves the SPA (`try_files $uri /index.html`),
enables gzip, caches `/assets/` (hashed files) for one year, sends `index.html` with `no-cache`, and adds
security headers (CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`).

Neither image contains a `.env` file or any secret; everything is passed at run time.

## Run the production stack locally

```bash
cp .env.example .env            # then set real values (at least DB_PASSWORD and JWT_SECRET)
docker compose -f docker-compose.prod.yml up --build -d
```

- App: http://localhost:8080 (`FRONTEND_HOST_PORT`); API through nginx: http://localhost:8080/api/health
- The backend and the database are not published on the host.
- Container and volume names (`*_HRMS_PROD`, `hrms_prod_db_data`) differ from the development stack,
  so both can exist together.

First start on an empty database: set `RUN_SEED=true` once to create the departments and the three
seed users, then set it back to `false`. The seed is idempotent; existing rows are kept.

Run migrations or the seed by hand in the running container:

```bash
docker compose -f docker-compose.prod.yml exec backend npm run migration:run:prod
docker compose -f docker-compose.prod.yml exec backend node dist/database/seed.js
```

Stop with `docker compose -f docker-compose.prod.yml down` (add `-v` to delete the database volume).

Run the Postman collection against it:

```bash
npx --yes newman@6 run docs/postman/HRMS.postman_collection.json \
  -e docs/postman/HRMS.local.postman_environment.json --env-var baseUrl=http://localhost:8080
```

## Environment variables

| Variable | Used by | Secret | Default | Meaning |
|----------|---------|--------|---------|---------|
| `DB_PASSWORD` | db, backend | yes | (required) | MySQL root password |
| `JWT_SECRET` | backend | yes | (required) | Key that signs the JWTs; long and random |
| `SEED_ADMIN_PASSWORD`, `SEED_MANAGER_PASSWORD`, `SEED_EMPLOYEE_PASSWORD` | backend | yes | empty | Seed user passwords (only with `RUN_SEED=true`) |
| `DB_USER` | backend | no | (required) | Database user (`root` with the bundled MySQL) |
| `DB_NAME` | db, backend | no | (required) | Database name |
| `DB_HOST`, `DB_PORT` | backend | no | `db`, `3306` in compose | Database address (set them on a cloud host) |
| `JWT_EXPIRES_IN` | backend | no | `1h` | Token lifetime |
| `PORT` | backend | no | `3000` | Port the API listens on |
| `TZ` | db, backend | no | `Asia/Hebron` | Server timezone for attendance dates and times |
| `RUN_SEED` | backend | no | `false` | Run the seed at start-up |
| `DB_WAIT_RETRIES` | backend | no | `30` | Connection attempts before the backend gives up |
| `SEED_*_EMAIL` | backend | no | empty | Seed user e-mails (only with `RUN_SEED=true`) |
| `FRONTEND_HOST_PORT` | compose | no | `8080` | Host port of the frontend |
| `PORT` (frontend container) | frontend | no | `8080` | Port nginx listens on |
| `BACKEND_URL` | frontend | no | `http://backend:3000` | Where nginx forwards `/api/` (compose sets `http://backend:<PORT>`) |

## Using the same images on a cloud host

The images are environment-driven, so they run unchanged on any container host:

- **Backend**: set `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `JWT_SECRET`
  (and `JWT_EXPIRES_IN`, `TZ`) in the host's secret or variable settings. The host's injected `PORT`
  is used automatically. The entrypoint waits for the database and runs the migrations on every start;
  set `RUN_SEED=true` only for the first deployment.
- **Frontend**: set `BACKEND_URL` to the backend's address (for example `https://hrms-api.example.com`,
  without a trailing slash). The host's injected `PORT` is used automatically. The browser only talks to
  the frontend origin, so no CORS setting is needed.
- **Database**: any MySQL 8 instance; the backend creates the tables through the migrations.
