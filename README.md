# ClearHeart

[![CI & Docker Release](https://github.com/silvercottage/clearheart/actions/workflows/ci-docker.yml/badge.svg)](https://github.com/silvercottage/clearheart/actions/workflows/ci-docker.yml)
[![Version](https://img.shields.io/badge/version-0.2.1-0F5C6E)](CHANGELOG.md)
[![Docker](https://img.shields.io/badge/docker-silvercottage%2Fclearheart-2496ED?logo=docker&logoColor=white)](README-docker.md)
[![Runtime: Bun](https://img.shields.io/badge/runtime-Bun-000000?logo=bun&logoColor=white)](https://bun.sh/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**ClearHeart** is a local-first daily blood pressure and heart medication tracker built with **Bun**, **Svelte 5**, **TypeScript**, **Tailwind CSS v4**, **ApexCharts**, **`@staticcanvas/sentinel`**, and **SQLite**.

It gives patients a high-contrast log for daily pills and readings, while giving family carers and clinicians trend charts, dosage-change impact comparisons, and printable appointment reports.

---

## What It Does

- **Daily Log (`Today`)**:
    - Places the **Latest Reading** snapshot first on mobile screens and side-by-side with **Today's Heart Medications** on desktop.
    - Logs systolic, diastolic, and pulse values with `−5 / −1 / +1 / +5` steppers, automatic AHA category classification, symptom tags, and saved arm/posture defaults.
    - Records daily medication check-offs with overdue dose reminders and 14-day adherence counts.
- **Medications & Dosage History (`Medications`)**:
    - Add, edit, pause/resume, or remove daily medications and scheduled reminder times.
    - Record dosage, schedule, switch, or stop changes with effective dates and notes. Changes appear as markers on trend charts alongside **14-day Before vs. After BP impact**.
- **Trend Charts (`Trends`)**:
    - Four **ApexCharts** views: **BP Timeline**, **Morning vs. Evening**, **Pulse & Vascular (HR, Pulse Pressure, MAP)**, and **AHA Zones**.
    - Toggle individual series, target goal lines, and medication event markers.
    - Filter by custom **From / To** dates, presets (`7d`, `14d`, `30d`, `90d`, `All`), or `Previous / Next` period stepping.
- **Settings & Appearance (`Settings`)**:
    - Store home blood pressure monitor type (Upper Arm Automatic, Upper Arm Manual, Wrist Monitor, Smartwatch/Optical, Clinic/Pharmacy Kiosk), brand and model, cuff size, default arm and posture, and last accuracy check date.
    - Configure patient and physician details, BP target goals, **Large Text Mode**, and **System / Light / Dark** appearance (follows your OS `prefers-color-scheme` by default).
- **Doctor Reports & Data Import (`Doctor Report` & `Import`)**:
    - Export a **Doctor PDF** (clinical summary, active medications, dosage-change impact, monitor details, and readings log), export **CSV**, or print the light-paper report layout.
    - Import **CSV** or **JSON** files with live preview, duplicate skipping, merge/replace modes, automatic extraction of medication names and dosages (`Medication` / `Dosage` columns or JSON fields), and full SQLite JSON backup/restore.
- **Local-First SQLite Storage**:
    - Persists to `data/clearheart.sqlite` in WAL mode via `bun:sqlite` (with `node:sqlite` fallback on Node 22+) and no external cloud dependencies.

---

## Tech Stack

- **Runtime & Server**: [Bun](https://bun.sh/) + Express + `bun:sqlite` (Node 22+ `node:sqlite` compatible)
- **Frontend**: [Svelte 5](https://svelte.dev/) (Runes) + TypeScript + Vite 8
- **Styling**: Tailwind CSS v4 (System/Light/Dark appearance, Large Text mode)
- **Charts & Scroll Motion**: ApexCharts + `@staticcanvas/sentinel` (respects `prefers-reduced-motion`)
- **PDF Reports**: `jspdf` + `jspdf-autotable`

---

## Quick Start (Local Development)

### Prerequisites

- [Bun](https://bun.sh/) `>= 1.1`

### Install & Run

```bash
bun install
bun run dev
```

Open **http://localhost:3000**. On first launch, ClearHeart creates `data/clearheart.sqlite` with an empty log. To explore charts with sample data, open **Doctor Report → Load Sample Data**.

### Available Scripts

| Command         | Description                                                              |
| --------------- | ------------------------------------------------------------------------ |
| `bun run dev`   | Run the Bun + Express + Vite dev server on port `3000`                   |
| `bun run build` | Build the production Svelte bundle into `dist/`                          |
| `bun run lint`  | Run `svelte-check` TypeScript and Svelte diagnostics                     |
| `bun run start` | Serve the built `dist/` bundle and SQLite API with `NODE_ENV=production` |

---

## Running with Docker

ClearHeart includes a multi-stage Alpine [Dockerfile](Dockerfile), a prebuilt Docker Hub Compose file at [docker/compose.yml](docker/compose.yml), and a local-build Compose file at [docker-compose-build.yml](docker-compose-build.yml) mapping the `clearheart_data` volume to `./data`. See [README-docker.md](README-docker.md) for full details and CI/CD setup.

### Docker Hub (Prebuilt Image)

Pull the `:latest` stream or pin the current release (`v0.2.1`):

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

### Docker Compose (Build from Source)

Create `./data` before starting so the bind-mounted `clearheart_data` volume has a host directory to attach to:

```bash
mkdir -p data
docker compose -f docker-compose-build.yml up -d --build

# uncompose

docker compose -f docker-compose-build.yml down -v
```

Open **http://localhost:3000** (override the host port with `PORT=8080 docker compose -f docker-compose-build.yml up -d`).

```bash
# View logs
docker compose -f docker-compose-build.yml logs -f clearheart

# Stop the container (SQLite data stays in ./data/clearheart.sqlite)
docker compose -f docker-compose-build.yml down
```

### Plain Docker

```bash
mkdir -p data
docker build -t clearheart .
docker run -d \
  --name clearheart \
  -p 3000:3000 \
  -v "$(pwd)/data:/app/data" \
  --restart unless-stopped \
  clearheart
```

### Backing Up Your Data

- **From the UI**: Open **Doctor Report → Backup JSON** to download a full JSON archive, or **Import CSV / JSON** to restore one.
- **From disk**: Copy `./data/clearheart.sqlite` while the container or server is stopped.

---

## API Overview

| Method                    | Endpoint                                    | Purpose                                                                                  |
| ------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `GET`                     | `/api/health`                               | Server health check & active SQLite engine                                               |
| `GET`                     | `/api/state`                                | Fetch profile, readings, medications, change history, and dose logs                      |
| `POST` / `PUT` / `DELETE` | `/api/readings` · `/api/readings/:id`       | Create, edit, or delete a blood pressure reading                                         |
| `POST`                    | `/api/readings/import`                      | Bulk import validated CSV/JSON readings and extracted medications (`merge` or `replace`) |
| `POST` / `PUT` / `DELETE` | `/api/medications` · `/api/medications/:id` | Add, edit, or remove a medication                                                        |
| `POST`                    | `/api/medications/:id/change`               | Record a dosage/schedule/switch/stop change atomically                                   |
| `DELETE`                  | `/api/medication-changes/:id`               | Remove a medication change entry                                                         |
| `POST`                    | `/api/dose-logs/toggle`                     | Check or uncheck a scheduled daily dose                                                  |
| `PUT`                     | `/api/profile`                              | Update user settings, monitor details, doctor info, and preferences                      |
| `POST`                    | `/api/import` · `/api/reset`                | Restore a full JSON backup or reset to empty/sample state                                |

---

## Project Structure

```text
.
├── .github/workflows/ci-docker.yml  # Lint, build, and multi-arch Docker publish
├── Dockerfile                       # Multi-stage oven/bun:1-alpine image (non-root)
├── docker/
│   └── compose.yml                  # Compose config pulling silvercottage/clearheart:latest
├── docker-compose-build.yml         # Local-build Compose config with clearheart_data -> ./data bind mount
├── CHANGELOG.md                     # Release history
├── README-docker.md                 # Docker & CI/CD guide
├── server.ts                        # Express REST API + Vite/static serving
├── server/
│   └── db.ts                        # Dual-runtime SQLite adapter (bun:sqlite / node:sqlite) & migrations
├── src/
│   ├── App.svelte                   # Root shell, utility bar, global modals, scroll anchor
│   ├── components/                  # TodayView, TrendsView, MedicationsView, DoctorReportView, Modals
│   ├── types/health.ts              # Shared TypeScript interfaces
│   └── utils/                       # clinical.ts, api.ts, sentinel.ts, exportReport.ts, importParser.ts
└── data/                            # Local SQLite database directory (gitignored)
```

---

## Medical Disclaimer

ClearHeart is a personal tracking and organisation tool for recording home blood pressure measurements and preparing appointment summaries. It is not a medical device and does not provide medical advice — consult a qualified physician before changing any medication or treatment plan.

---

## License

[MIT](LICENSE) © 2026 Garvey K. Snow
