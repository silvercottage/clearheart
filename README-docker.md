# Running ClearHeart with Docker

ClearHeart uses a multi-stage Alpine Linux [Dockerfile](Dockerfile) (`oven/bun:1-alpine`, non-root `bun` user), a prebuilt Docker Hub Compose file at [docker/compose.yml](docker/compose.yml), and a local-build Compose file at [docker-compose-build.yml](docker-compose-build.yml) with SQLite persisted to `./data/clearheart.sqlite`.

---

## Quick Start (Docker Hub Image)

Create the local `data` directory first so it is owned by your user and writable by the container, then pull and start `silvercottage/clearheart:latest` (or pin `silvercottage/clearheart:v0.2.1`):

```bash
docker pull silvercottage/clearheart:latest
# or pin a specific release:
# docker pull silvercottage/clearheart:v0.2.1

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

### Prebuilt Image (`docker/compose.yml`)

[docker/compose.yml](docker/compose.yml) pulls `silvercottage/clearheart:latest` from Docker Hub and defines a named volume `clearheart_data` configured as a local bind mount (`driver: local`, `type: none`, `o: bind`, `device: ./data`).

Because `device: ./data` must exist on the host before Docker mounts it, create `data` inside `docker/` (or alongside `compose.yml` if copied standalone) first:

```bash
mkdir -p docker/data
docker compose -f docker/compose.yml up -d
```

### Build from Source (`docker-compose-build.yml`)

[docker-compose-build.yml](docker-compose-build.yml) builds the image locally from [Dockerfile](Dockerfile) and binds `./data` at the repository root:

```bash
mkdir -p data
docker compose -f docker-compose-build.yml up -d --build
```

Useful Compose commands (substitute `-f docker/compose.yml` or `-f docker-compose-build.yml`):

```bash
# View container logs
docker compose -f docker/compose.yml logs -f clearheart

# Stop the container (SQLite data stays in ./data/clearheart.sqlite)
docker compose -f docker/compose.yml down
```

To expose a different host port:

```bash
PORT=8080 docker compose -f docker/compose.yml up -d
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

| Setting                  | Default                | Description                                                                                       |
| ------------------------ | ---------------------- | ------------------------------------------------------------------------------------------------- |
| `PORT`                   | `3000`                 | HTTP port inside the container                                                                    |
| `NODE_ENV`               | `production`           | Serves the compiled `dist/` bundle and SQLite API                                                 |
| Volume `clearheart_data` | `./data` → `/app/data` | Named volume bind-mounted to `./data/` so `data/clearheart.sqlite` and WAL files stay on the host |

### Health Check

`GET /api/health` returns `{"ok":true,"engine":"bun:sqlite"}`. The image includes a 30-second `HEALTHCHECK` against this endpoint.

### Backup & Restore

- **From the UI**: Open **Doctor Report → Backup JSON** to export a full JSON archive, or **Import CSV / JSON** to restore one.
- **From disk**: Stop the container (`docker compose down`) and copy `./data/clearheart.sqlite`.
