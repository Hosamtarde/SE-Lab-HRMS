# Deployment

The system is deployed to [Railway](https://railway.com) from the production images described in
[DOCKER.md](DOCKER.md). Every merge to `main` that passes CI is deployed automatically by
`.github/workflows/deploy.yml`.

## Architecture

```
                    Browser
                       | HTTPS (public URL, e.g. https://hrms.up.railway.app)
                       v
  +-------------------------------------------+
  | frontend service (frontend/Dockerfile.prod) |
  | nginx: serves the React build,              |
  | forwards /api/* to BACKEND_URL              |
  +-------------------------------------------+
                       | HTTPS (backend public domain)
                       v
  +-------------------------------------------+
  | backend service (backend/Dockerfile.prod)   |
  | NestJS API under /api; on every start:      |
  | wait for DB -> run migrations -> start      |
  +-------------------------------------------+
                       | private network (MySQL protocol)
                       v
  +-------------------------------------------+
  | MySQL service (Railway MySQL 8 template)    |
  | data on a Railway volume                    |
  +-------------------------------------------+
```

- The three services live in one Railway project, in the `production` environment.
- The browser only talks to the frontend origin, so no CORS setting is needed.
- Railway builds each image from its `Dockerfile.prod`. `backend/railway.json` and `frontend/railway.json`
  select the Dockerfile and set the health check Railway waits for before it switches traffic to a new
  release (`/api/health` for the backend, `/` for the frontend). If a new release never becomes healthy,
  the previous one keeps serving.

## Pipeline

```
push to main -> CI (ci.yml) --success--> Deploy (deploy.yml)
                                           1. Deploy backend   (railway up backend  --ci)
                                           2. Deploy frontend  (railway up frontend --ci)
                                           3. Smoke tests on PUBLIC_URL
```

- **Trigger**: `workflow_run` after the `CI` workflow completes on `main`. The deployment runs only
  when CI succeeded on a push (not on a pull request). It deploys exactly the commit CI tested.
- **Manual run**: Actions tab -> *Deploy* -> *Run workflow* on `main`. It deploys the head of `main`
  without waiting for CI, so use it to redeploy a commit that already passed CI.
- **One at a time**: a second deployment waits for the running one to finish; it never cancels it.
- **Deploy steps**: the Railway CLI (pinned version) uploads the `backend/` or `frontend/` folder,
  and `--ci` streams the build log and fails the job when the build fails. The frontend is
  deployed only after the backend build succeeded.
- **Smoke tests** (against the public frontend URL, so they also check the nginx forwarding):

  | # | Request | Expected |
  |---|---------|----------|
  | 1 | `GET /api/health` (retried for up to 5 minutes) | `200` with `{"status":"ok"}` |
  | 2 | `GET /` | `200` with the React root element |
  | 3 | `GET /api/docs` and `GET /api/docs-json` | `200`, and an OpenAPI document |
  | 4 | `POST /api/auth/login` with unknown credentials | `401` |

  The retries cover the time the new release needs to pass its health check and a sleeping service
  needs to wake up. The smoke tests cannot tell an old release from a new one; when a release fails
  its health check, Railway keeps the old one running, so also check the service's *Deployments* tab.

## Secrets and variables

Nothing sensitive is in the repository. GitHub only holds the deployment token; the application secrets
live in Railway.

GitHub: *Settings -> Environments -> `production`* (create it; the workflow jobs use it).

| Name | Kind | Value |
|------|------|-------|
| `RAILWAY_TOKEN` | secret | Railway **project token** of the `production` environment |
| `PUBLIC_URL` | variable | Public URL of the frontend, e.g. `https://hrms.up.railway.app` |
| `RAILWAY_BACKEND_SERVICE` | variable (optional) | Railway service name of the backend (default `backend`) |
| `RAILWAY_FRONTEND_SERVICE` | variable (optional) | Railway service name of the frontend (default `frontend`) |

A project token can only deploy to the one project and environment it was created for, which is the
smallest access the pipeline needs. Optionally add *required reviewers* to the `production` environment
to approve each deployment by hand.

## One-time setup

1. **Railway project**: create a project (*New Project -> Empty Project*). Its default environment is
   `production`.
2. **Database**: *Create -> Database -> MySQL*. Railway creates the service (named `MySQL`) with a
   volume and the variables `MYSQLHOST`, `MYSQLPORT`, `MYSQLUSER`, `MYSQLPASSWORD`, `MYSQLDATABASE`.
3. **Backend service**: *Create -> Empty Service*, name it `backend`. Add the variables from
   [Backend variables](#backend-variables), with `RUN_SEED=true` for the first deployment.
   *Settings -> Networking -> Generate Domain* with target port `3000`.
4. **Frontend service**: *Create -> Empty Service*, name it `frontend`. Add the variables from
   [Frontend variables](#frontend-variables). *Settings -> Networking -> Generate Domain* with target
   port `8080`. This domain is the public URL of the system.
5. **Token**: *Project Settings -> Tokens -> Create* a project token for `production`.
6. **GitHub**: create the `production` environment and set `RAILWAY_TOKEN` and `PUBLIC_URL`
   (see [Secrets and variables](#secrets-and-variables)).
7. **First deployment**: Actions -> *Deploy* -> *Run workflow*. The backend runs the migrations and,
   because `RUN_SEED=true`, the seed (departments, the three seed users and their demo payslips).
   For a demonstration, also set `RUN_DEMO_SEED=true` to add the [demo data](#demo-data).
8. **After the first deployment**: set `RUN_SEED=false` and `RUN_DEMO_SEED=false` on the backend (the
   seeds are idempotent, but there is no reason to run them on every start), sign in with the HR Admin seed account and check the dashboard.

The services are created empty and are not connected to the GitHub repository in Railway: only the
pipeline deploys, so nothing reaches production without passing CI.

## Backend variables

`${{MySQL.X}}` is a Railway reference variable; Railway fills in the value of the MySQL service.

| Variable | Value | Secret |
|----------|-------|--------|
| `DB_HOST` | `${{MySQL.MYSQLHOST}}` | no |
| `DB_PORT` | `${{MySQL.MYSQLPORT}}` | no |
| `DB_USER` | `${{MySQL.MYSQLUSER}}` | no |
| `DB_PASSWORD` | `${{MySQL.MYSQLPASSWORD}}` | yes |
| `DB_NAME` | `${{MySQL.MYSQLDATABASE}}` | no |
| `JWT_SECRET` | long random string, e.g. the output of `openssl rand -hex 32` | yes |
| `JWT_EXPIRES_IN` | `1h` | no |
| `PORT` | `3000` (must match the domain's target port) | no |
| `TZ` | `Asia/Hebron` | no |
| `RUN_SEED` | `true` for the first deployment, then `false` | no |
| `RUN_DEMO_SEED` | `false`; `true` together with `RUN_SEED=true` to add the [demo data](#demo-data) | no |
| `DB_WAIT_RETRIES` | `30` | no |
| `SEED_ADMIN_EMAIL`, `SEED_MANAGER_EMAIL`, `SEED_EMPLOYEE_EMAIL` | seed account e-mails | no |
| `SEED_ADMIN_PASSWORD`, `SEED_MANAGER_PASSWORD`, `SEED_EMPLOYEE_PASSWORD` | strong passwords, never the development ones from `.env.example` | yes |

`SWAGGER_ENABLED` is left unset (docs on), because the smoke tests check `/api/docs`.

## Demo data

For a demonstration the backend can add a believable company on top of the seed data: the demo
seed `backend/src/database/seeds/03-demo.seed.ts`. It runs only when **both** `RUN_SEED=true` and
`RUN_DEMO_SEED=true` are set (`RUN_DEMO_SEED` defaults to `false`), after the core and payroll
seeds. It needs the three seed users, so the `SEED_*` variables must be set as above.

- **Turn it on (Railway)**: backend service -> *Variables*: set `RUN_SEED=true` and
  `RUN_DEMO_SEED=true`, then redeploy or restart the backend. The deploy log shows
  `Seed executed: 03-demo.seed.js`.
- **Turn it off**: set `RUN_DEMO_SEED=false` (and `RUN_SEED=false`) and redeploy. The demo rows
  stay; the seed only stops adding new ones.

What it adds:

| Data | Content |
|------|---------|
| Employees | 14 more people in the four departments: 16 active employees in total with the three seed users, and 1 inactive one. Each has a job title, a manager and a hire date. Two more Managers (Finance and Sales); the seed Manager's team has 5 people, including the seed Employee. Their e-mails end in `@hrms.local`. |
| Attendance | The last 14 working days (Friday and Saturday are the weekend) and today up to the current time, for every active employee: mostly on time, some late check-ins and early check-outs, a few absences, approved leave and permissions respected, and two old days without a check-out. The three seed users have no record today, so the check-in can be shown live. |
| Requests | 25 leave, loan and permission requests around today: 10 Pending, 11 Approved and 4 Rejected, each decision recorded by the employee's manager or the HR Admin. |
| Notifications | The notifications the system writes for these decisions and for the payslips; older ones are read, some recent ones unread. |
| Payroll | Payslips for the last three full months for every active employee (salary by job title, a few bonuses and deductions, net salary calculated like the API). The two older months are Paid, the last one partly Unpaid. The current month has no payslips, so HR can run it. |

- **Logins**: only the three seed accounts (`SEED_*_EMAIL` and `SEED_*_PASSWORD`) can log in.
  Every other demo employee gets a random password that is hashed at once and never shown or
  stored, so nobody can log in as them.
- **Dates** are relative to the day the seed runs, so the history always ends today. A fixed
  pseudo-random seed makes two environments seeded on the same day show the same data.
- **Idempotent**: it only adds what is missing (users by e-mail, attendance by user and day,
  payslips by user and month, requests by user, type and reason) and never changes or deletes a
  row. Running it again on the same day adds nothing; on a later day it only adds the new days of
  attendance. It runs in one transaction, so a failure adds nothing.
- Use it on a demonstration database only, never on one with real employees.

## Frontend variables

| Variable | Value | Secret |
|----------|-------|--------|
| `PORT` | `8080` (must match the domain's target port) | no |
| `BACKEND_URL` | `https://${{backend.RAILWAY_PUBLIC_DOMAIN}}` (no trailing slash) | no |

nginx forwards `/api/*` to `BACKEND_URL` over HTTPS (`proxy_ssl_server_name on` in
`frontend/nginx.conf.template`).

## Troubleshooting

| Symptom | What to do |
|---------|------------|
| Backend log repeats `Database not ready (attempt n/30)` and the frontend answers `502` | Read the `Attempt n failed: ...` line above it in the backend logs. It shows the error code and message (for example `ENOTFOUND`: wrong `DB_HOST` or the services are not in the same project and environment; `ECONNREFUSED`/`ETIMEDOUT`: wrong `DB_PORT` or MySQL not started; `ER_ACCESS_DENIED_ERROR`: wrong `DB_USER`/`DB_PASSWORD`) and the host, port, user and database in use, and whether the password is set. Fix the backend variable it points to and redeploy. |

## Rollback

- **Fastest (Railway)**: open the service -> *Deployments*, pick the last good deployment ->
  *Redeploy* (*Rollback*). Roll back the backend and the frontend separately if both changed.
  The rollback stays until the next deployment from the pipeline.
- **Permanent (Git)**: open a pull request that reverts the bad commit
  (`git revert <sha>` on a `feature/HRMS-<number>-...` branch). After it is merged, CI and the
  pipeline deploy the reverted code.
- **Database**: a rollback does not undo migrations. If the bad release added a migration that the
  older code cannot work with, revert it in the backend container (*service -> ... -> SSH*, or
  `railway ssh --service backend`):
  `npx typeorm -d dist/database/data-source.js migration:revert`, once per migration, **before**
  rolling the code back.

## Free plan limits

Railway's plans change; check the live [pricing page](https://railway.com/pricing) and
[plan limits](https://docs.railway.com/pricing/plans) before relying on these figures.

- **Monthly credit**: usage (CPU, RAM, egress, volume) is paid from a small monthly credit. When it is used
  up, the services stop until the next month. Three always-on services can use it up, so check the
  *Usage* page.
- **Resources per service**: about 1 vCPU and 0.5 GB RAM. MySQL 8 fits but with little headroom; fine
  for a demo with a few users, not for load testing.
- **Storage**: one volume of 0.5 GB (enough for the MySQL data of this project).
- **Sleeping**: idle services may sleep and wake on the next request; the first request then takes a few
  seconds (the smoke tests retry for this reason).
- **Backups**: do not count on volume backups on the free plan; export the data (`mysqldump`) before
  risky migrations.
- **Domains**: `*.up.railway.app` domains with HTTPS are included.
