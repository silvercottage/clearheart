# ClearHeart

**ClearHeart** is a calm, senior-friendly daily blood pressure and heart medication tracker built with **Bun**, **Svelte 5**, **TypeScript**, **Tailwind CSS v4**, **ApexCharts**, **`@staticcanvas/sentinel`**, and **SQLite**.

Designed so an older adult can check off daily pills and log readings effortlessly, while giving family caregivers and doctors clear clinical trends, medication-change impact analysis, and exportable appointment reports.

---

## Features

- **Simple Daily Tracking (`Today`)**:
  - Mobile-first layout places the **Latest Reading** snapshot at the top on phones for immediate visibility, paired side-by-side with **Today's Heart Medications** on desktop.
  - Large, high-contrast 3-digit blood pressure & pulse entry modal with tactile `−5 / −1 / +1 / +5` steppers, instant AHA category classification, and pre-filled arm/posture defaults.
  - One-tap daily medication check-offs with gentle overdue dose reminders and 14-day adherence tracking.
- **Stateful Medication Management (`Medications`)**:
  - Add, **Edit**, pause/resume, or remove daily heart and blood pressure medications and reminder times.
  - **Record Dosage Changes** (increased, decreased, schedule changed, switched, or stopped) with effective dates and clinical notes — automatically plotted on trend charts with **14-day Before vs. After BP impact**.
- **Interactive Clinical Trends (`Trends`)**:
  - Powered by **ApexCharts** with four focused views: **BP Timeline**, **Morning vs. Evening**, **Pulse & Vascular (HR, Pulse Pressure, MAP)**, and **AHA Zones**.
  - Interactive circular-checkbox toggles for individual series, goal lines, and medication event markers.
  - Custom **From / To** historical date range scoping plus quick presets (`7d`, `14d`, `30d`, `90d`, `All`) and `Previous / Next` period stepping.
- **User & Blood Pressure Monitor Settings (`Settings`)**:
  - Configure home blood pressure monitor type (Upper Arm Automatic, Upper Arm Manual, Wrist Monitor, Smartwatch/Optical, Clinic/Pharmacy Kiosk), brand & model, cuff size, default arm & posture, and last accuracy check date.
  - Personalize patient & physician details, BP target goals, **Large Text Mode**, and **Dark Mode**.
- **Doctor Reports & Data Portability (`Doctor Report` & `Import`)**:
  - One-click **Doctor PDF** (clinical summary, active meds, dosage change impact, monitor details, and readings log), **CSV spreadsheet export**, and clean light-paper **Print** layout.
  - **CSV & JSON Import** with live preview, duplicate detection, merge/replace modes, and full SQLite JSON backup/restore.
- **Scroll-Reactive Experience (`@staticcanvas/sentinel`)**:
  - Smooth compositor-only reactive scroll transitions, staggered metric & timeline scenes, sticky header elevation, and automatic reading history pagination — fully respecting `prefers-reduced-motion` and print stylesheets.
- **Local-First SQLite Persistence**:
  - Runs natively on `bun:sqlite` (with automatic `node:sqlite` fallback on Node 22+) in WAL mode with zero external cloud dependencies.

---

## Tech Stack

- **Runtime & Server**: [Bun](https://bun.sh/) + Express + `bun:sqlite` (Node 22+ `node:sqlite` compatible)
- **Frontend**: [Svelte 5](https://svelte.dev/) (Runes) + TypeScript + Vite 8
- **Styling**: Tailwind CSS v4 (Light & Dark Mode, Large Text accessibility mode)
- **Charts & Motion**: ApexCharts + `@staticcanvas/sentinel`
- **Reports**: `jspdf` + `jspdf-autotable`

---

## Quick Start (Local Development)

### Prerequisites

- [Bun](https://bun.sh/) `>= 1.1` (recommended)

### Install & Run

```bash
# Install dependencies
bun install

# Start the development server (Express API + Vite middleware on port 3000)
bun run dev
```

Open **http://localhost:3000** in your browser. On first launch, ClearHeart automatically creates `data/clearheart.sqlite` with a clean empty log. If you want to explore charts and reports with sample data, you can load a 28-day sample dataset anytime under **Doctor Report → Load Sample Data**.

### Available Scripts

| Command | Description |
| --- | --- |
| `bun run dev` | Run the Bun + Express + Vite dev server on port `3000` |
| `bun run build` | Build the production Svelte bundle into `dist/` |
| `bun run lint` | Run `svelte-check` TypeScript and Svelte diagnostics |
| `NODE_ENV=production bun run server.ts` | Serve the built `dist/` app and SQLite API in production |

---

## Running with Docker

ClearHeart ships with a multi-stage `Dockerfile` (`oven/bun:1-alpine`, non-root `bun` user) and `docker-compose.yml` with a persistent volume for the SQLite database.

### Using Docker Compose (Recommended)

```bash
# Build and start in the background (persists SQLite to ./data/clearheart.sqlite)
mkdir -p data
docker compose up -d --build

# View logs
docker compose logs -f clearheart

# Stop the container (SQLite data remains safely stored in ./data/)
docker compose down
```

ClearHeart will be available at **http://localhost:3000** (override the host port with `PORT=8080 docker compose up -d`).

### Using Plain Docker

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

### Backing Up Your SQLite Data

- **In the UI**: Go to **Doctor Report → Backup JSON** to download a complete JSON archive, or **Import CSV / JSON** to restore it later.
- **From Docker**: The SQLite database is bind-mounted on the host at `./data/clearheart.sqlite`.

---

## API Overview

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Server health check & active SQLite engine |
| `GET` | `/api/state` | Fetch profile, readings, medications, change history, and dose logs |
| `POST` / `PUT` / `DELETE` | `/api/readings` · `/api/readings/:id` | Create, edit, or delete a blood pressure reading |
| `POST` | `/api/readings/import` | Bulk import validated CSV/JSON readings (`merge` or `replace`) |
| `POST` / `PUT` / `DELETE` | `/api/medications` · `/api/medications/:id` | Add, edit, or remove a medication |
| `POST` | `/api/medications/:id/change` | Record a dosage/schedule/switch/stop change atomically |
| `DELETE` | `/api/medication-changes/:id` | Remove a medication change entry |
| `POST` | `/api/dose-logs/toggle` | Check or uncheck a scheduled daily dose |
| `PUT` | `/api/profile` | Update user settings, monitor details, doctor info, and preferences |
| `POST` | `/api/import` · `/api/reset` | Restore a full JSON backup or reset to empty/sample state |

---

## Project Structure

```text
.
├── Dockerfile               # Multi-stage Bun production image (non-root)
├── docker-compose.yml       # Single-command deployment with SQLite volume
├── server.ts                # Express REST API + Vite/static serving
├── server/
│   └── db.ts                # Dual-runtime SQLite adapter (bun:sqlite / node:sqlite) & migrations
├── src/
│   ├── App.svelte           # Root shell, utility bar, global modals, scroll anchor
│   ├── components/          # TodayView, TrendsView, MedicationsView, DoctorReportView, Modals
│   ├── types/health.ts      # Shared TypeScript interfaces
│   └── utils/               # clinical.ts, api.ts, sentinel.ts, exportReport.ts, importParser.ts
└── data/                    # Local SQLite database directory (gitignored)
```

---

## Medical Disclaimer

ClearHeart is a personal tracking and organization tool intended to help record home blood pressure measurements and prepare summaries for medical appointments. It is not a medical device and does not provide medical advice — always consult a qualified physician before changing any medication or treatment plan.
