# Running ClearHeart with Docker

ClearHeart uses a multi-stage Alpine Linux [Dockerfile](Dockerfile) (`oven/bun:1-alpine`, non-root `bun` user) and [docker-compose.yml](docker-compose.yml) with SQLite persisted to `./data/clearheart.sqlite`.

---

## Quick Start (Docker Hub Image)

Create the local `data` directory first so it is owned by your user and writable by the container, then start `silvercottage/clearheart:latest`:

```bash
mkdir -p data
docker run -d \
  --name clearheart \
  -p 3000:3000 \
  -v "$(pwd)/data:/app/data" \
  --restart unless-stopped \
  silvercottage/clearheart:latest
```

Open **http://localhost:3000** in your browser.

---

## Using Docker Compose

[docker-compose.yml](docker-compose.yml) defines a named volume `clearheart_data` configured as a local bind mount (`driver: local`, `type: none`, `o: bind`, `device: ./data`).

Because `device: ./data` must exist on the host before Docker mounts it, create `./data` first:

```bash
mkdir -p data
docker compose up -d --build
```

Useful Compose commands:

```bash
# View container logs
docker compose logs -f clearheart

# Stop the container (SQLite data stays in ./data/clearheart.sqlite)
docker compose down
```

To expose a different host port:

```bash
PORT=8080 docker compose up -d
```

> **Permissions note:** The container runs as the `bun` user (UID `1000`). If your host user has a different UID and SQLite reports a read-only database error on startup, run `chown 1000:1000 data`.

---

## Building Locally

```bash
docker build -t silvercottage/clearheart:latest .
```

The [Dockerfile](Dockerfile) runs two stages on `oven/bun:1-alpine`:
1. **Builder**: runs `bun install --frozen-lockfile` and `bun run build` to compile the Vite/Svelte bundle into `dist/`.
2. **Runner**: runs `bun install --frozen-lockfile --production`, copies `dist/`, `server.ts`, `server/`, `src/types/`, and server-shared `src/utils/` files, creates `/app/data` owned by `bun:bun`, and starts the server as `USER bun`.

---

## Configuration & Persistence

| Setting | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port inside the container |
| `NODE_ENV` | `production` | Serves the compiled `dist/` bundle and SQLite API |
| Volume `clearheart_data` | `./data` → `/app/data` | Named volume bind-mounted to `./data/` so `data/clearheart.sqlite` and WAL files stay on the host |

### Health Check

`GET /api/health` returns `{"ok":true,"engine":"bun:sqlite"}`. The image includes a 30-second `HEALTHCHECK` against this endpoint.

### Backup & Restore

- **From the UI**: Open **Doctor Report → Backup JSON** to export a full JSON archive, or **Import CSV / JSON** to restore one.
- **From disk**: Stop the container (`docker compose down`) and copy `./data/clearheart.sqlite`.

---

## GitHub Actions CI/CD

[.github/workflows/ci-docker.yml](.github/workflows/ci-docker.yml):
- Runs `bun run lint` and `bun run build` on pushes and pull requests targeting `main` and `develop`, as well as `v*.*.*-release` tags (other tags are ignored).
- Builds the Alpine image on every run, and pushes multi-arch (`linux/amd64`, `linux/arm64`) images to `silvercottage/clearheart` on `v*.*.*-release` tags (for example `v0.1.0-release`).

### Required Repository Secret

Add this secret under **GitHub → Settings → Secrets and variables → Actions**:

| Secret | Value |
| --- | --- |
| `DOCKER_API_KEY` | Docker Hub access token for user `sgkens` |
