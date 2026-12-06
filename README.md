# 💬 Threadly: Community Discussion Forum with Real-Time Chat

> A full-stack community platform for thoughtful discussions, threaded replies, and real-time conversations, built with Next.js, NestJS, PostgreSQL, Redis, and Socket.IO.

---

## 👨‍💻 Author

**Adarsh Srivastav**<br>
Computer Science and Engineering (CSE) Student<br>
Full-Stack Development | Web Applications | Realtime Systems

---

## 📌 Project Overview

**Threadly** brings long-form community discussions and quick real-time conversations together in one responsive web application.

Members can publish categorized posts, reply in nested threads, vote, save discussions, search across posts and replies, maintain a public profile, and chat in public channels or private direct messages. Moderation tools, live notifications, file uploads, scheduled digests, and health checks support the wider platform.

The web application is built with **Next.js and React**. A **NestJS REST API** backed by **PostgreSQL and Prisma** manages application data, while **Socket.IO and Redis** power real-time communication. **Meilisearch** provides fast discovery, with a PostgreSQL fallback when search results are unavailable or the index is empty.

---

## 🎯 Objectives

- Provide a polished, responsive home for community discussions.
- Support registration and sign-in using an email address or username.
- Organize posts with categories and tags.
- Enable threaded comments, voting, and bookmarks.
- Offer new, hot, and top post feeds.
- Support public profiles and user-controlled profile settings.
- Deliver live channel and direct-message chat.
- Track unread messages and communicate read receipts.
- Search posts and replies with category/tag filters.
- Provide moderation reports, queue management, account bans, and triage.
- Support file attachments through local or S3-compatible storage.
- Document repeatable local development, testing, and Docker workflows.

---

## ✨ Key Features

### 🗣️ Community Discussions

- Create, edit, and delete posts.
- Browse by category and tag.
- Sort discussions by latest, hot, or top.
- Upvote or downvote posts and comments.
- Save posts to a personal bookmarks list.
- Write nested replies up to six levels deep.
- Soft-delete comments while preserving their replies in the thread.
- View public profiles with recent posts and activity counts.

### 🔎 Search and Discovery

- Search-as-you-type for posts and replies.
- Filter results by category and tag.
- Safely render highlighted matching text.
- Use Meilisearch when available and PostgreSQL fallback search otherwise.
- Display search engine and timing metadata in the API response.

### 💬 Real-Time Chat

- Public channels and member-only direct messages.
- Persistent chat history with cursor-based pagination.
- Typing indicators with automatic expiry.
- Online presence updates.
- Unread message counts and room read timestamps.
- Read-receipt updates for direct messages.
- Optimistic message sending with duplicate-safe client IDs.
- File and image attachments.
- Socket authentication, message rate limits, and session revocation for banned users.

### 🛡️ Moderation and Notifications

- Report posts and comments.
- Review reports by status and view moderation statistics.
- Estimate a content risk score and run automated triage.
- Hide removed content and notify its author.
- Ban and unban accounts according to moderator/admin permissions.
- Deliver live in-app notifications for supported activity.
- Manage signed webhooks for post, comment, message, and flag events.
- Send a scheduled in-app community digest to opted-in users.

### 👤 Profiles and Preferences

- Public profile pages with display name, avatar, bio, and recent posts.
- Update profile details and daily digest preference.
- Browse saved discussions in a dedicated bookmarks page.

### 📎 File Uploads

- Upload images and common document/archive formats up to 8 MiB.
- Store uploads on persistent local disk by default.
- Optionally configure an S3-compatible service such as MinIO.

---

## 🏗️ System Architecture

```text
                         COMMONS COMMUNITY PLATFORM
                                      │
                                      ▼
                         ┌────────────────────────┐
                         │ Browser / Next.js Web  │
                         │ Discussions, Chat, UI  │
                         └───────────┬────────────┘
                                     │ REST /api/*
                                     ▼
                         ┌────────────────────────┐
                         │    NestJS REST API     │
                         │ Auth, Forum, Files,    │
                         │ Search, Moderation     │
                         └──────┬──────┬─────┬─────┘
                                │      │     │
             ┌──────────────────┘      │     └──────────────────┐
             ▼                         ▼                        ▼
      ┌──────────────┐          ┌──────────────┐        ┌────────────────┐
      │ PostgreSQL   │          │ Redis        │        │ Meilisearch    │
      │ Prisma data  │          │ Pub/sub/jobs │        │ Search index   │
      └──────────────┘          └──────┬───────┘        └────────────────┘
                                       │
                            ┌──────────▼──────────┐
                            │ Socket.IO Gateway   │
                            │ Presence, Chat,     │
                            │ Read Receipts       │
                            └─────────────────────┘

                         Local disk or S3-compatible
                              file storage
```

### Main Application Layers

| Layer | Technology | Responsibility |
|---|---|---|
| Web | Next.js 14, React 18, Tailwind CSS | Responsive interface and API proxy |
| REST API | NestJS 10, TypeScript | Authentication, forum, profiles, moderation, uploads |
| Data | PostgreSQL, Prisma | Persistent users, posts, comments, chat, and notifications |
| Realtime | Socket.IO, Redis adapter | Chat delivery, presence, typing, read receipts |
| Search | Meilisearch, PostgreSQL fallback | Post and reply search |
| Jobs | BullMQ, Redis, timer fallback | Daily digests and moderation triage |
| File storage | Local disk or S3-compatible storage | Uploaded attachments |

---

## 🔄 Core Workflows

### Publishing a Discussion

```text
Member signs in
      ↓
Creates a post with category and tags
      ↓
NestJS validates the request and stores it in PostgreSQL
      ↓
Search, moderation, mentions, and webhooks are updated
      ↓
The post appears in feeds, search, and the author's profile
```

### Sending a Chat Message

```text
Browser connects to Socket.IO with a JWT
      ↓
Gateway verifies the identity and checks room membership through the API
      ↓
Message is persisted in PostgreSQL with an optional client ID
      ↓
Gateway broadcasts the saved message to the room
      ↓
Unread counts, notifications, and read receipts stay synchronized
```

### Searching

```text
User enters a search query
      ↓
Web UI debounces input and requests posts and replies
      ↓
Meilisearch returns indexed matches when available
      ↓
PostgreSQL fallback serves results for empty/unavailable search indexes
      ↓
UI renders safe highlighted matches and filter controls
```

---

## 🧰 Software and Tools

- **Languages:** TypeScript, JavaScript, SQL
- **Frontend:** Next.js 14 App Router, React 18, Tailwind CSS
- **Backend:** NestJS 10, Node.js, REST API
- **Database:** PostgreSQL, Prisma ORM
- **Realtime:** Socket.IO, Redis adapter
- **Search:** Meilisearch
- **Jobs:** BullMQ
- **Storage:** Local filesystem or S3-compatible object storage
- **Validation:** class-validator and NestJS ValidationPipe
- **Testing:** Jest, Supertest, Playwright
- **Containers:** Docker and Docker Compose
- **CI:** GitHub Actions

---

## 📁 Project Structure

```text
Community Discussion Forum with Real-Time Chat/
│
├── .env.example
├── README.md
├── package.json
├── package-lock.json
│
├── .github/
│   └── workflows/
│       └── ci.yml
│
├── apps/
│   ├── api/
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   └── seed.ts
│   │   ├── src/
│   │   │   ├── auth/
│   │   │   ├── chat/
│   │   │   ├── comments/
│   │   │   ├── files/
│   │   │   ├── health/
│   │   │   ├── jobs/
│   │   │   ├── moderation/
│   │   │   ├── notify/
│   │   │   ├── posts/
│   │   │   ├── search/
│   │   │   ├── users/
│   │   │   └── votes/
│   │   └── test/
│   │
│   ├── ws/
│   │   └── src/
│   │       └── server.ts
│   │
│   └── web/
│       ├── app/
│       │   ├── bookmarks/
│       │   ├── chat/
│       │   ├── mod/
│       │   ├── notifications/
│       │   ├── post/[id]/
│       │   ├── settings/
│       │   └── u/[username]/
│       ├── components/
│       ├── e2e/
│       ├── lib/
│       └── public/
│
└── infra/
    └── docker-compose.yml
```

---

## 🔐 Authentication and Permissions

- Passwords are hashed before storage.
- API requests use bearer JWTs.
- Chat sockets authenticate with a JWT; the server derives the user identity from the verified token.
- Public channels are available to signed-in users; direct-message rooms require membership.
- Moderator and administrator endpoints enforce role checks.
- User ban status is rechecked by API guards, and active sockets are revoked through Redis.

> **Development note:** The demo seed accounts and Compose secrets are for local development only. Replace default passwords and `JWT_SECRET` before deployment.

---

## ▶️ How to Run the Project

### Prerequisites

- Node.js 20 or a compatible version supported by the installed dependencies
- npm
- Docker and Docker Compose for local PostgreSQL, Redis, and Meilisearch

### Option A: Run the application with Docker

Start the core services (local disk is the default upload backend):

```bash
docker compose -f infra/docker-compose.yml up --build -d db redis meili api ws web
```

Open the application:

```text
http://localhost:3000
```

The API container applies the Prisma schema and seeds demo data when it starts. Compose persists database, search-index, and local-upload data in named volumes.

The optional MinIO service is not required for the default local-storage setup. To use S3-compatible storage, configure `STORAGE_DRIVER=s3`, `S3_ENDPOINT`, and `S3_PUBLIC_ENDPOINT` for the API, start MinIO, and initialize the upload bucket. In Docker, the internal endpoint should use `http://minio:9000`; the public endpoint must be reachable by the browser.

### Option B: Run apps locally with infrastructure in Docker

Start the database, Redis, and search service:

```bash
docker compose -f infra/docker-compose.yml up -d db redis meili
```

Install dependencies and configure environment files:

```powershell
npm ci
Copy-Item .env.example apps\api\.env
Copy-Item .env.example apps\ws\.env
Copy-Item .env.example apps\web\.env.local
```

Review the environment values, then initialize the database:

```bash
npm run db:push
npm run db:seed
```

Start each application in a separate terminal:

```bash
npm run dev:api
npm run dev:ws
npm run dev:web
```

The local services use these default ports:

| Service | URL |
|---|---|
| Web | `http://localhost:3000` |
| API | `http://localhost:3001/api` |
| WebSocket health | `http://localhost:4001/health` |
| PostgreSQL | `localhost:5432` |
| Redis | `localhost:6379` |
| Meilisearch | `http://localhost:7700` |

> **Port conflict:** Do not run local `npm run dev:ws` while the Compose `ws` service is already listening on port 4001. Choose either the Compose gateway or the local gateway. If you use another port, set `WS_PORT` and update `NEXT_PUBLIC_WS` for the web app to match.

### Demo Accounts

The development seed creates the following accounts. The default password is `password123`.

| Account | Role |
|---|---|
| `admin@example.com` | ADMIN |
| `mod@example.com` | MOD |
| `alice@example.com` | MEMBER |

Change these credentials before making a deployment accessible outside local development.

---

## 🧪 Testing and Validation

Run API unit and Nest application smoke tests:

```bash
npm test -w apps/api -- --runInBand
```

Build the applications:

```bash
npm run build -w apps/api
npm run build -w apps/ws
npm run build -w apps/web
```

Run the browser end-to-end flow with the full stack running:

```bash
npx playwright install chromium
npm run e2e -w apps/web
```

The Playwright flow covers account creation, post publishing, replying, and voting. GitHub Actions runs Prisma client generation, application builds, and API tests on pushes and pull requests.

### Health Checks

- API: `GET /api/health`
- WebSocket gateway: `GET /health`

The API health response reports PostgreSQL, Redis, Meilisearch availability, the active search/storage backend, and the job runner.

---

## 🔌 REST API Overview

All REST endpoints use the `/api` prefix.

| Area | Main endpoints |
|---|---|
| Authentication | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `POST /auth/refresh` |
| Users | `GET /users?q=`, `GET /users/me`, `GET /users/:username`, `PATCH /users/me`, `GET /users/me/bookmarks` |
| Categories and tags | `GET /categories`, admin `POST /categories`, `GET /tags` |
| Posts | `GET /posts?page=&tag=&category=&sort=new\|hot\|top`, `POST /posts`, `GET/PATCH/DELETE /posts/:id`, `POST /posts/:id/vote`, `POST /posts/:id/bookmark` |
| Comments | `GET /comments?postId=`, `POST /comments`, `DELETE /comments/:id` |
| Votes | `POST /votes` with `postId` or `commentId` and `type: UP\|DOWN` |
| Chat | `GET /chat/rooms`, `GET /chat/rooms/:id/messages?before=`, `POST /chat/rooms/:id/read`, `POST /chat/rooms/:id/messages`, `POST /chat/dm`, moderator `POST /chat/channels` |
| Search | `GET /search?q=&category=&tag=`, `GET /search/posts`, `GET /search/comments`, admin `POST /search/reindex` |
| Notifications | `GET /notify`, `GET /notify/unread-count`, `POST /notify/read-all`, `POST /notify/:id/seen` |
| Moderation | `POST /moderation/flag`, `GET /moderation/queue?status=`, `GET /moderation/stats`, `POST /moderation/score`, resolve/ban/unban routes |
| Jobs | Admin `GET /jobs`, `POST /jobs/digest/run`, `POST /jobs/triage/run` |
| Files | `POST /files` multipart upload, `GET /files/:id/raw`, `POST /files/presign`, `POST /files/sign-download` |
| Webhooks | Admin `POST/GET /webhooks`, `PATCH/DELETE /webhooks/:id` |

Chat history returns `{ items, nextCursor }`. Search returns `posts`, `comments`, `degraded`, `engine`, and `tookMs`. Multipart uploads are limited to 8 MiB; JSON request bodies are limited to 1 MiB.

---

## 📡 Real-Time Events

### Client to server

- `room:join` — request access and join a channel or DM.
- `room:leave` — leave a room.
- `typing` — publish typing state for a joined room.
- `message:send` — persist and send a message; supports a client ID for duplicate-safe retries.

### Server to client

- `message:new` — a persisted message was delivered.
- `presence:update` — online users in a room changed.
- `typing` — another member started or stopped typing.
- `message:read` — a room member updated their read position.
- `notification` — an in-app notification was received.
- `session:revoked` — the account session was revoked, for example after a ban.

Redis pub/sub and the Socket.IO Redis adapter allow API and WebSocket services to coordinate events.

---

## 🛡️ Moderation and Webhook Semantics

- Members can flag exactly one post or comment at a time.
- **Keep content** (`APPROVED`) dismisses pending reports and leaves the content visible.
- **Remove content** (`REJECTED`) hides the content, removes it from search, and notifies the author.
- Automated triage is a queue-assistance tool; the current content-risk scorer is a lightweight heuristic based on configured terms, link volume, and shouting.
- Moderators can ban members. Only administrators can ban staff accounts.
- Webhook requests include an HMAC signature in `X-Forum-Signature`; supported events include `post.created`, `comment.created`, `message.created`, and `flag.created`.

The toxicity scorer is a demonstration stub, not a production safety classifier. Webhook URLs should be restricted and reviewed before production use.

---

## ✅ Results

Threadly provides an integrated application for:

- Publishing and discovering categorized community discussions.
- Maintaining threaded conversations and personal bookmarks.
- Finding matching posts and replies through search.
- Communicating in real-time channels and direct messages.
- Tracking presence, unread state, and direct-message read receipts.
- Managing reports, account bans, notifications, and digest preferences.
- Uploading supported attachments through local or S3-compatible storage.

---

## 🌐 Potential Applications

- Student and alumni communities
- Product support and user communities
- Internal team discussion spaces
- Open-source project forums
- Interest-based groups and clubs
- Community Q&A and knowledge sharing

---

## ⚠️ Limitations and Production Notes

- The content-risk scorer is a simple heuristic and can produce false positives or miss harmful content.
- Digest delivery is in-app notification delivery; email delivery is not implemented.
- Local storage is suitable for development and single-instance use; production deployments should use properly secured object storage.
- The Compose file contains development secrets and demo accounts; replace them before deployment.
- JWTs are stored in browser local storage in this demo implementation.
- Production deployments should use database migrations, secret management, HTTPS, and a private storage bucket.
- Webhook delivery needs an outbound-host policy to prevent requests to untrusted or internal destinations.
- No mobile native application or online payment integration is included.

---

## 🚀 Future Scope

- Replace the heuristic moderation scorer with a maintainable review/classification workflow.
- Add email delivery and configurable digest schedules per user.
- Add richer admin tools for webhooks, audit history, and community analytics.
- Add user-level notification preferences and channel controls.
- Add scalable object-storage lifecycle management and attachment scanning.
- Improve automated end-to-end coverage for chat, moderation, and uploads.
- Add optional mobile clients and push notifications.

---

## 🎓 Skills Demonstrated

### Frontend

- React and Next.js App Router
- Responsive component design with Tailwind CSS
- Client-side state, forms, and API integration
- Accessibility-oriented labels and interface states

### Backend

- NestJS modules, controllers, services, guards, and DTO validation
- REST API design and role-based access control
- Prisma data modeling and PostgreSQL queries
- JWT authentication and rate limiting

### Realtime and Infrastructure

- Socket.IO events and room access control
- Redis pub/sub and Socket.IO scaling adapter
- BullMQ jobs with timer fallback
- Docker Compose service orchestration
- GitHub Actions CI

### Search and Testing

- Meilisearch indexing and PostgreSQL fallback
- Jest and Supertest API tests
- Playwright end-to-end test workflow
- Health checks and service verification

---

## 📚 Documentation and Configuration

- `README.md` — project overview, architecture, development, and API references.
- `.env.example` — environment variable template; copy it to the relevant app-specific environment files.
- `apps/api/prisma/schema.prisma` — database models and relations.
- `apps/api/test/` — API smoke and unit tests.
- `apps/web/e2e/` — browser end-to-end flow.
- `infra/docker-compose.yml` — local infrastructure and application services.
- `.github/workflows/ci.yml` — automated build and test workflow.

---

## 🔬 Project Status

### ✅ Functional Full-Stack Application

The project includes a responsive web application, authenticated API, persistent PostgreSQL data, real-time chat, search, moderation, file upload support, scheduled jobs, and automated build/test workflows.

The Docker Compose setup runs the web app, API, WebSocket gateway, PostgreSQL, Redis, and Meilisearch. Local-disk uploads are the default; MinIO/S3-compatible storage is optional and requires its own configuration.

---

## ⭐ Conclusion

**Threadly** combines community publishing, threaded discussion, discovery, and real-time messaging in one full-stack project. Its modular web, API, data, search, and realtime layers provide a foundation that can be extended with stronger moderation, production storage, email delivery, and additional community features.

```text
DISCUSS
   ↓
REPLY
   ↓
DISCOVER
   ↓
CONNECT IN REAL TIME
   ↓
MODERATE AND GROW THE COMMUNITY
```

---

## ⭐ Project Highlights

```text
Next.js 14 + React 18
NestJS 10 + TypeScript
PostgreSQL + Prisma
Redis + Socket.IO
Meilisearch + PostgreSQL Fallback
BullMQ Digests and Moderation Triage
Public Profiles + Bookmarks
Threaded Discussions + Voting
Channels + Direct Messages
Read Receipts + Presence + Typing
Local or S3-Compatible File Storage
Docker Compose + GitHub Actions CI
Jest + Supertest + Playwright
```

---

**Project Status: ✅ Functional Full-Stack Community Forum and Real-Time Chat**
