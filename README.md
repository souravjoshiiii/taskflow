# TaskFlow

TaskFlow is a full-stack team project manager for organizing projects, assigning tasks, tracking progress, and keeping team activity visible in one place. It includes secure authentication, role-based access, PostgreSQL persistence, project membership, task filtering, overdue highlighting, audit activity, and a responsive dashboard.

## Tech Stack

- Node.js + Express REST API
- PostgreSQL with parameterized SQL queries
- JWT authentication with bcrypt password hashing
- Role-based access control for Admin and Member users
- Vanilla HTML/CSS/JS frontend served by Express
- Railway-ready `Procfile` and `railway.json`

## Features

- Signup and login with JWT
- httpOnly cookie auth, password reset, email verification hooks, Google OAuth integration point, and 2FA setup/verify endpoints
- Admin and Member roles
- Admin project create, edit, delete, and member invite flows
- Project archiving and Kanban/List view metadata
- Members see projects they belong to
- Admin task create, edit, assign, status update, and delete
- Subtasks, threaded comments, S3 attachment metadata, labels, full-text search, and task history endpoints under `/api/v1`
- Members can update the status of tasks assigned to them
- Dashboard cards for total, completed, in progress, overdue, and due-today work
- Project progress indicators
- Task search and filters by status, priority, and assignee
- Overdue task highlighting
- In-app activity notification panel
- Audit log entries for project and task changes
- Queue-backed notification jobs, mention extraction, optional Socket.io realtime hooks, optional Sentry logging

## Folder Structure

```text
/backend
  server.js
  /controllers
  /db
    schema.sql
  /middleware
  /models
  /routes
  .env.example
/frontend
  index.html
  /css
  /js
/tests
README.md
Procfile
railway.json
package.json
```

## Local Setup

1. Install dependencies:

```bash
npm install
```

2. Create a PostgreSQL database.

3. Copy the environment file:

```bash
cp backend/.env.example backend/.env
```

4. Update `backend/.env`:

```env
NODE_ENV=development
PORT=3000
HOST=0.0.0.0
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/team_task_manager
JWT_SECRET=use-a-long-random-secret
JWT_EXPIRES_IN=7d
CORS_ORIGIN=http://localhost:3000
FRONTEND_URL=http://localhost:3000
COOKIE_SECRET=use-another-long-random-secret
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
SMTP_FROM=
```

5. Run the schema:

```bash
npm run db:migrate
```

6. Start the app:

```bash
npm run dev
```

Open `http://localhost:3000`.

Run the automated test suite:

```bash
npm test
```

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `JWT_SECRET` | Yes | Secret used to sign JWTs |
| `JWT_EXPIRES_IN` | No | Token lifetime, defaults to `7d` |
| `PORT` | No | Server port, defaults to `3000` |
| `HOST` | No | Bind address, defaults to `0.0.0.0` |
| `NODE_ENV` | No | Use `production` on Railway |
| `CORS_ORIGIN` | No | Comma-separated allowed origins |
| `FRONTEND_URL` | No | Public frontend URL used for CSRF origin checks and password reset links |
| `COOKIE_SECRET` | No | Reserved for signed-cookie deployments |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | No | SMTP settings for password reset emails |
| `SENTRY_DSN`, `SENTRY_TRACES_SAMPLE_RATE` | No | Optional Sentry logging settings |
| `GOOGLE_CLIENT_ID` | No | Google OAuth client identifier |
| `AWS_REGION`, `AWS_S3_BUCKET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | No | S3 attachment storage settings |
| `BACKUP_RETENTION_DAYS` | No | Backup retention metadata for scheduled backup jobs |

## API Docs

Authentication is stored in an httpOnly `token` cookie set by signup/login. Browser requests should use `credentials: "include"`.

### Auth

| Method | Path | Access | Body |
| --- | --- | --- | --- |
| `POST` | `/api/auth/signup` | Public | `{ "name", "email", "password", "role" }` |
| `POST` | `/api/auth/login` | Public | `{ "email", "password" }` |
| `POST` | `/api/auth/logout` | Authenticated | none |
| `POST` | `/api/auth/forgot-password` | Public | `{ "email" }` |
| `POST` | `/api/auth/reset-password` | Public | `{ "token", "newPassword" }` |
| `GET` | `/api/auth/me` | Authenticated | none |

### Users

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/users` | Authenticated | List users for assignment/invites |

### Projects

| Method | Path | Access | Body |
| --- | --- | --- | --- |
| `GET` | `/api/projects` | Authenticated | none |
| `GET` | `/api/projects/:id` | Authenticated | none |
| `POST` | `/api/projects` | Admin | `{ "name", "description" }` |
| `PUT` | `/api/projects/:id` | Admin | `{ "name", "description" }` |
| `DELETE` | `/api/projects/:id` | Admin | none |
| `POST` | `/api/projects/:id/members` | Admin | `{ "userId", "role" }` |
| `DELETE` | `/api/projects/:id/members/:userId` | Admin | none |

### Tasks

| Method | Path | Access | Body / Query |
| --- | --- | --- | --- |
| `GET` | `/api/tasks` | Authenticated | `?status=&priority=&assignedTo=&projectId=&search=` |
| `GET` | `/api/tasks/dashboard` | Authenticated | none |
| `POST` | `/api/tasks` | Admin | `{ "projectId", "title", "description", "assignedTo", "status", "priority", "dueDate" }` |
| `PUT` | `/api/tasks/:id` | Admin | Full task payload |
| `PATCH` | `/api/tasks/:id/status` | Admin or assigned member | `{ "status" }` |
| `DELETE` | `/api/tasks/:id` | Admin | none |

### API v1 Additions

All `/api/v1/*` routes use the same httpOnly auth cookie.

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/api/v1/auth/email-verification` | Queue email verification link |
| `POST` | `/api/v1/auth/verify-email` | Verify email token |
| `POST` | `/api/v1/auth/oauth/google` | Google OAuth integration point |
| `POST` | `/api/v1/auth/oauth/github` | GitHub OAuth integration point |
| `POST` | `/api/v1/auth/2fa/setup` | Create TOTP secret |
| `POST` | `/api/v1/auth/2fa/verify` | Enable 2FA after code verification |
| `POST` | `/api/v1/auth/2fa/confirm` | Complete a 2FA-protected login |
| `GET/DELETE` | `/api/v1/auth/sessions` | Session list and session revocation |
| `POST` | `/api/v1/projects/:id/archive` | Archive project |
| `POST` | `/api/v1/projects/:id/restore` | Restore archived project |
| `POST` | `/api/v1/projects/:id/duplicate` | Clone project with reset tasks |
| `GET/POST` | `/api/v1/projects/:id/milestones` | Milestone list and creation |
| `GET` | `/api/v1/projects/:id/stats` | Project analytics |
| `GET` | `/api/v1/projects/:id/workload` | Workload by assignee/status |
| `GET` | `/api/v1/projects/views` | Kanban/List view metadata |
| `POST` | `/api/v1/tasks/comments` | Create threaded task comment with mention parsing |
| `GET` | `/api/v1/tasks/:taskId/comments` | Paginated task comments |
| `POST` | `/api/v1/tasks/attachments` | Register S3 attachment metadata |
| `POST` | `/api/v1/tasks/labels` | Create/update project label |
| `GET` | `/api/v1/tasks/:taskId/history` | Paginated task history |
| `GET/POST/PATCH/DELETE` | `/api/v1/tasks/:id/checklist` | Task checklist CRUD and reorder |
| `GET/POST` | `/api/v1/tasks/:id/dependencies` | Dependency chain with circular checks |
| `GET/POST` | `/api/v1/tasks/:id/time/*` | Time tracking start/stop/manual logs |
| `POST` | `/api/v1/tasks/bulk` | Bulk status, assignee, priority, and delete actions |
| `GET` | `/api/v1/search?q=` | Full-text global task search |
| `GET` | `/api/v1/activity` | Paginated activity feed |
| `PUT` | `/api/v1/activity/:id/read` | Mark activity read |
| `PUT` | `/api/v1/activity/read-all` | Mark all activity read |
| `GET/PATCH` | `/api/v1/notifications` | In-app notification center and read actions |
| `GET/PUT` | `/api/v1/notifications/preferences` | Notification preference matrix |
| `POST` | `/api/v1/notifications/process` | Admin queue processor hook |
| `GET` | `/api/v1/reports/overdue` | Overdue tasks report |
| `POST/DELETE` | `/api/v1/account` | GDPR export request and account anonymization |

Example frontend helpers live in `frontend/js/integration-points.js`.

## Database Schema

The schema lives in `backend/db/schema.sql` and creates:

- `users`
- `projects`
- `project_members`
- `tasks`
- `activity_logs`

It also adds indexes and a trigger to maintain `tasks.updated_at`.

## Railway Deployment

1. Push this repository to GitHub.
2. In Railway, create a new project from the GitHub repo.
3. Add a PostgreSQL service in the same Railway project.
4. In the app service variables, set:

```env
NODE_ENV=production
JWT_SECRET=<long-random-secret>
JWT_EXPIRES_IN=7d
CORS_ORIGIN=https://<your-railway-domain>
```

Railway will provide `DATABASE_URL` automatically if the PostgreSQL service is connected.

5. Open the Railway shell or run locally against the Railway database:

```bash
npm run db:migrate
```

6. Deploy. Railway uses `Procfile` / `railway.json` to run:

```bash
node backend/server.js
```

The frontend is served from the same Express app, so no separate static hosting service is required.

## Production Notes

- Passwords are hashed with bcrypt.
- SQL calls are parameterized through `pg`.
- Validation uses `express-validator`.
- Helmet, CORS, and API rate limiting are configured.
- Errors return consistent JSON with safe production output.
- Members cannot edit arbitrary tasks; they can only update their own assigned task status.
