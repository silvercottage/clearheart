# Changelog

<!-- gx:unreleased:start -->

## Unreleased

> 2026-12-26

### Features
- feat(import): extract medication name and dosage from CSV/JSON imports ([2763b15](https://github.com/silvercottage/clearheart/commit/2763b1582562daa5adb585845dadb88ab3377cec) — [@sgkens](https://github.com/sgkens))
- feat(core): adding 0.1.0 concept ([d183b7d](https://github.com/silvercottage/clearheart/commit/d183b7de55d1ebefc05f13459788ab49edcd680e) — [@sgkens](https://github.com/sgkens))

### Documentation
- docs: audit README.md and README-docker.md in Silver Cottage voice ([81dfffd](https://github.com/silvercottage/clearheart/commit/81dfffd392e711160193e7a359a859ab7b8d74fe) — [@sgkens](https://github.com/sgkens))

### Other
- ci(docker): update Docker namespace to silvercottage/clearheart ([dddc9f4](https://github.com/silvercottage/clearheart/commit/dddc9f4797086272142745a46f0ea5256c838d88) — [@sgkens](https://github.com/sgkens))
- chore(license): add MIT license and shields.io badges ([3319bf7](https://github.com/silvercottage/clearheart/commit/3319bf75ca79ec27b91f71d37cc7bb65da5453af) — [@sgkens](https://github.com/sgkens))
- chore(docker): map clearheart_data named volume to ./data ([cbd27c4](https://github.com/silvercottage/clearheart/commit/cbd27c4f3b06aecbcb01f9a13d386e5e852bcd62) — [@sgkens](https://github.com/sgkens))
- chore(docker): use local ./data bind mount for SQLite persistence ([b367374](https://github.com/silvercottage/clearheart/commit/b367374b6870ef9f788447bb9f624d542cfdc160) — [@sgkens](https://github.com/sgkens))
- ci(docker): add GitHub Actions workflow and README-docker.md ([48eebda](https://github.com/silvercottage/clearheart/commit/48eebda10a969d7e6853bffb06780be83fa17a8d) — [@sgkens](https://github.com/sgkens))
- chore(release): prepare ClearHeart 0.1.0 for release ([e26c30d](https://github.com/silvercottage/clearheart/commit/e26c30de75fc8918d205ff8a09315b9e6f2df237) — [@sgkens](https://github.com/sgkens))
- chore: update env and bun lock ([2fc306f](https://github.com/silvercottage/clearheart/commit/2fc306f8e7ac3df3d2e44055d790ee309f134daf) — [@sgkens](https://github.com/sgkens))

<!-- gx:unreleased:end -->
All notable changes to **ClearHeart** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-26

### Added
- **Daily Tracking (`Today`)**: Senior-friendly blood pressure and pulse logging modal with `−5 / −1 / +1 / +5` steppers, instant AHA category classification, symptom tags, and one-tap daily medication dose check-offs.
- **Medication & Dosage Change Tracking (`Medications`)**: Full CRUD for heart and blood pressure medications, plus atomic dosage/schedule/switch/stop change logging with 14-day before-and-after BP impact analysis.
- **Interactive Clinical Trends (`Trends`)**: ApexCharts-powered BP Timeline, Morning vs. Evening comparison, Pulse & Vascular (HR, Pulse Pressure, MAP), and AHA Zones views with custom date range filtering and medication event markers.
- **Doctor Reports & Data Portability (`Doctor Report` & `Import`)**: Exportable Doctor PDF (`jspdf` + `jspdf-autotable`), CSV export, print-friendly light-paper layout, full JSON backup/restore, and CSV/JSON reading import with duplicate detection.
- **Settings & Accessibility (`Settings`)**: Patient and physician profile, BP target goals, blood pressure monitor configuration (type, model, cuff size, default arm/posture, calibration date), Large Text Mode, and System/Light/Dark appearance (follows OS `prefers-color-scheme` by default).
- **Local-First SQLite Persistence**: Dual-runtime SQLite adapter (`bun:sqlite` with `node:sqlite` fallback) in WAL mode with automatic schema migrations.
- **Docker Support**: Multi-stage `Dockerfile` (`oven/bun:1-alpine`, non-root `bun` user) and `docker-compose.yml` with persistent `clearheart_data` volume.

### Changed
- Initialized fresh databases with a clean empty state instead of auto-seeding sample patient data on first launch (optional 28-day sample dataset remains available on demand under **Doctor Report → Load Sample Data**).
- Cleaned up package metadata, Vite configuration (`import.meta.dirname`), and unused template dependencies for release.
