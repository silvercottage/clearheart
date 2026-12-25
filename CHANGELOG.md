# Changelog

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
