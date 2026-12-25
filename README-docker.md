# Running ClearHeart with Docker

ClearHeart ships with a multi-stage Alpine Linux [Dockerfile](Dockerfile) (`oven/bun:1-alpine`, non-root `bun` user) and [docker-compose.yml](docker-compose.yml) with persistent SQLite storage.

---

## Quick Start (Docker Hub Image)

Pull and run the published image (`sgkens/clearheart`):

```bash
mkdir -p data
docker run -d \
  --name clearheart \
  -p 3000:3000 \
  -v "$(pwd)/data:/app/data" \
  --restart unless-stopped \
  sgkens/clearheart:latest
```

Open **http://localhost:3000** in your browser.

---

## Using Docker Compose (Build from Source)

```bash
# Build and start in the background (persists SQLite to ./data/clearheart.sqlite)
mkdir -p data
docker compose up -d --build

# View container logs
docker compose logs -f clearheart

# Stop the container (SQLite data remains in ./data/)
docker compose down
```

Override the host port if needed:

```bash
PORT=8080 docker compose up -d
```

---

## Building Locally

```bash
docker build -t sgkens/clearheart:latest .
```

The `Dockerfile` uses two stages on `oven/bun:1-alpine`:
1. **Builder**: installs dependencies with `bun install --frozen-lockfile` and builds the Vite/Svelte production bundle into `dist/`.
2. **Runner**: installs production dependencies only (`--production`), copies `dist/`, `server.ts`, `server/`, and shared types/helpers, creates `/app/data` owned by `bun:bun`, and runs as the non-root `bun` user.

---

## Configuration & Persistence

| Setting | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port inside the container |
| `NODE_ENV` | `production` | Serves the compiled `dist/` bundle and SQLite API |
| Volume `/app/data` | `./data:/app/data` | Bind-mounts local `./data/` so `data/clearheart.sqlite` (and WAL files) persist on the host |

### Health Check

The container exposes `GET /api/health` and includes a built-in `HEALTHCHECK` every 30s (`{"ok":true,"engine":"bun:sqlite"}`).

### Backup & Restore

- **In the UI**: Go to **Doctor Report → Backup JSON** to export a full JSON archive, or **Import CSV / JSON** to restore it.
- **Volume backup**: Copy `./data/clearheart.sqlite` directly from your local `./data/` directory while the container is stopped.

---

## GitHub Actions CI/CD

The workflow in [.github/workflows/ci-docker.yml](.github/workflows/ci-docker.yml):
- Runs `bun run lint` and `bun run build` on pushes and pull requests to `main` and `develop`.
- Builds the Alpine Docker image for every run, and pushes multi-arch (`linux/amd64`, `linux/arm64`) images to `sgkens/clearheart` on pushes to `main` or `v*` tags.

### Required Repository Secret

Configure the following secret in **GitHub → Settings → Secrets and variables → Actions**:

| Secret | Value |
| --- | --- |
| `DOCKER_API_KEY` | Docker Hub access token for user `sgkens` |
