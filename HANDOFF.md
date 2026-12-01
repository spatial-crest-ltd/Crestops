# CrestOps — Handover: from summit demo to live data

This repo contains a working end-to-end demonstrator: a FastAPI + PostgreSQL/PostGIS backend and a Next.js frontend. The demo runs on a **fictional solar facility with synthetic telemetry**. This document covers:

1. what exists today,
2. how to run it,
3. exactly what to change to run on **live data**,
4. what is still to build.

Read alongside `docs/BACKEND.md` (API, rules, endpoints) and the original brief (`CrestOps_Concept_and_Development_Brief.pdf`).

---

## 1. What exists

| Area | State |
|---|---|
| **Auth** | Email + password, server-side sessions (HttpOnly cookie), scrypt hashes, lockout after 5 failures, forced password change, roles: proprietor / supervisor / operator / technician. Permission matrix in `server/app/permissions.py` (mirrored in `client/src/stores/session.ts`, which only hides UI). |
| **Team** | Proprietor-only staff list: create users (one-time temporary password), change role, reset password, deactivate. Everything is audited in the `audit_log` table. |
| **IFC pipeline** | Upload `.ifc` → IfcOpenShell extracts GlobalIds, classes, property sets → auto-maps elements to assets by GlobalId → generates a GLB → a supervisor or proprietor **publishes** the revision → the viewer loads it. Source files are kept in `server/storage/models/`. |
| **Telemetry** | `POST /telemetry` validates the channel, unit, registered source, event time and range, stores immutable readings, runs threshold rules, raises alerts and streams over `WS /ws`. |
| **Records** | Field reports (idempotent via `client_report_id`, original never edited), supervisor reviews, work orders (assign → start → complete → close, role-gated), and one event log (`events` table) that feeds every asset timeline. |
| **Frontend** | Role dashboards, digital twin (GLB or placeholder scene), live monitoring with freshness, alerts, reports (mobile form + offline queue), maintenance board, IFC models page, team page. |

**Tests:** `server/tests/test_workflow.py` is end-to-end against a running API. ⚠️ **It resets the operational data.** Never point it at a database people are using.

---

## 2. Run it locally

```bash
docker compose up -d                              # PostgreSQL 16 + PostGIS on :5432

cd server
python -m venv .venv && .venv\Scripts\activate    # Python 3.12+ (developed on 3.14)
pip install -r requirements.txt
copy .env.example .env
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
# API docs: http://127.0.0.1:8000/docs

cd ../client
npm install
copy .env.example .env.local
npm run dev                                       # http://localhost:3000  (production: npm run build && npm start)
```

Two Windows notes:
- Use `127.0.0.1`, not `localhost`, in scripts. `localhost` tries IPv6 first and stalls about 2 s.
- `uvicorn --reload` sometimes misses edits on this machine, so restart after backend changes.

The frontend calls the API at `<page host>:8000`, which works from phones on the LAN. Override it with `NEXT_PUBLIC_API_URL`. Setting `NEXT_PUBLIC_API_MODE=mock` runs an in-browser fake backend (no server needed); it's only useful for UI work.

---

## 3. Switching to live data — checklist

Work through these in order. Every item names the file or setting involved.

### 3.1 Stop generating synthetic data
- [ ] **Turn the simulator off:** set `SIMULATOR_ENABLED=false` in `server/.env`. Without this the simulator writes fake readings into the live `readings` table every 2 s.
- [ ] **Remove the demo controls from the UI:** the flask menu in the top bar (`client/src/components/shell/topbar.tsx`, `SimulatorMenu`) and the `SYNTHETIC DEMO DATA` badge in the same file. Also delete or restrict `GET/PATCH /sim` and `POST /sim/reset` in `server/app/api.py`. **`/sim/reset` truncates every operational table.**
- [ ] **Remove the demo coupling in `server/app/services.py`:** `complete_work_order` contains a demo-only branch for `SOL-INV-001` that switches off the simulator's overheat scenario.

### 3.2 Don't seed the fictional facility
- [ ] On first start, `server/app/main.py` calls `seed()` when the facility doesn't exist yet (`server/app/seed.py`, `server/app/seed_data.py`). That inserts the fictional **Crestfield Solar Park** with 10 assets, 22 channels, and fake alerts, reports, work orders and timeline events.
  - **For live use:** replace `seed()` with a seed that creates only the organisation, the real facility and its zones. Or create them through new admin endpoints (see 4.1) and remove the call.
  - The organisation and facility IDs the app uses come from `ORGANISATION_ID` and `FACILITY_ID` in `server/app/config.py` (env-overridable).
- [ ] **Start from an empty database** rather than deleting rows by hand: `docker compose down -v` removes the volume. Back up first if anything in it matters.

### 3.3 Accounts
- [ ] **Remove the demo accounts from `USERS` in `server/app/seed_data.py`.** ⚠️ `ensure_accounts()` runs on **every** start and re-creates any listed account that's missing, so deleting a demo user in the UI isn't enough while it's still in that list.
  - Keep only the first proprietor, and take their email and initial password from environment variables, not the code.
  - The initial passwords currently in that file (`CrestOps-Demo-2026` and the proprietor's first-sign-in password) are in git history. Treat them as public and make sure every real account has changed its password.
- [ ] After go-live, create real staff from **Team & access** (proprietor only).

### 3.4 Connect real sensors and equipment
- [ ] **Define real channels** (the `channels` table): `channel_id`, `asset_id`, unit, `expected_interval_s` (drives Live/Stale/Offline), thresholds `warn_high` / `alarm_high` / `warn_low`, valid range, and `source_id`. There's no admin UI yet (see 4.1), so use SQL or a small script for now.
- [ ] **Device authentication — must build.** `POST /telemetry` currently requires a *user* session cookie, and gateways can't sign in. Add per-gateway API keys:
  - a `devices` table with hashed keys
  - a header such as `Authorization: Bearer <key>`
  - a dependency on `/telemetry` that checks the key, and that the gateway is allowed to write to each channel's `source_id`
- [ ] **Ingestion contract** (already implemented):

  ```http
  POST /telemetry
  [{ "channel_id": "INV-07.temperature", "value": 61.4, "unit": "°C",
     "event_time": "2026-12-05T09:15:02Z", "source_id": "gw-north-01" }]
  ```

  | Check | Result if it fails |
  |---|---|
  | Unknown channel | 422 |
  | Wrong unit | 422 |
  | Unregistered `source_id` | 422 |
  | `event_time` more than 60 s in the future | 422 |
  | Value out of range | stored with `quality=bad`, rules skipped |

  Rules raise and escalate alerts automatically, and every reading is pushed to connected browsers.
- [ ] **Adapters:** SCADA, OPC-UA, MQTT and Modbus aren't built. The intended pattern is an adapter service per protocol that batches readings into `POST /telemetry`. It must keep the original `event_time` from the device and not substitute the time it was received.

### 3.5 The real IFC model
- [ ] Upload the delivered IFC (IFC4 / IFC4.3) on **IFC Models**, check the processing summary (elements extracted and matched), then **Publish**. The viewer automatically switches from the placeholder scene to the GLB.
- [ ] **Asset ↔ element mapping:** today this happens automatically only when an asset's `global_id` equals an element's GlobalId. With real models you'll need the mapping endpoints described in 4.1.
- [ ] **Large models:** processing runs in-process (FastAPI `BackgroundTasks`). For big files, move it to a worker queue (RQ, Celery or Arq). The viewer loads one GLB: plan LOD or tiling, and fit the shadow-camera bounds in `client/src/components/viewer/facility-canvas.tsx` to the site (currently sized for about 180 × 140 m).

### 3.6 Remove demo-specific hardcoding in the frontend
These assume the fictional plant and must be replaced with data-driven values or removed:

| File | What's hardcoded |
|---|---|
| `client/src/lib/analytics.ts` | **Synthetic** "energy today / availability / incident impact" from a clear-sky curve, `PLANT_AC_KW = 1000`, `SOL-INV-001`. Replace with a backend analytics endpoint over stored readings (see 4.1). |
| `client/src/app/(ops)/overview/overview-view.tsx`, `components/home/operator-home.tsx`, `components/home/proprietor-home.tsx` | Plant output = `SOL-INV-001.ac_power` + `SOL-INV-002.ac_power`; irradiance `WS-001.irradiance`; SoC `BESS-001.soc`. Make these configurable "KPI channels" per facility. |
| `client/src/components/shell/topbar.tsx` | Subtitle "Crestfield Solar Park · Operations" and the synthetic badge. Use the facility from `GET /facility`. |
| `client/src/components/viewer/placeholder-scene.tsx` | The generated solar layout. It's only shown when no published revision has geometry; once a real model is published you can delete it. |
| `client/src/components/auth/auth-layout.tsx` | "Demo data is synthetic" line on the sign-in page. |
| `client/src/lib/mock/*` | In-browser mock backend and seed (only used with `NEXT_PUBLIC_API_MODE=mock`). Safe to delete when no longer useful. |

### 3.7 Production hardening (before real users or real plant data)
- [ ] **HTTPS.** Then set `secure=True` on the session cookie (`server/app/auth.py`, `_set_cookie`) and tighten `CORS_ORIGIN_REGEX` (`server/app/config.py`) to the real domain. It currently allows any `localhost`, `10.*` or `192.168.*` origin.
- [ ] **Secrets.** The DB credentials in `docker-compose.yml` (`crestops/crestops`) and `server/.env` are demo values. Use a secret store or environment.
- [ ] **Migrations.** The schema is created with `create_all` plus idempotent `ALTER`s in `server/app/seed.py` (`MIGRATIONS`). Introduce **Alembic** before the first schema change on a shared database.
- [ ] **Telemetry volume.** At 2-second intervals each channel writes about 43k rows a day. Add retention and downsampling, or move `readings` to TimescaleDB (hypertable + continuous aggregates), as the brief suggests.
- [ ] **File storage.** Attachments and IFC/GLB files are on local disk (`server/storage/`, git-ignored). Move them to S3-compatible object storage.
- [ ] **Backups, logging, monitoring and deployment.** Dockerfiles for API and client, a production compose or orchestration setup, DB backups, and log shipping. None of these exist yet.
- [ ] **Login lockout.** It's in-memory per process. Move it to Redis or the DB if you run several API workers.

---

## 4. What's still to build (from the brief)

### 4.1 Needed for live operation
1. **Device API keys** for `/telemetry` (see 3.4).
2. **Analytics endpoint** computing energy, availability, downtime and incident impact from stored readings and alerts. This replaces `client/src/lib/analytics.ts`.
3. **Element ↔ asset mapping:** endpoints and UI to map an IFC element to an existing asset or register a new asset from an element (brief §5.2–5.3).
4. **Admin CRUD** for assets (classification, criticality, external IDs), channels (units, intervals, thresholds) and alert rules. These are seed-only today.
5. **Alembic migrations** and a **separate test database** for `server/tests`.

### 4.2 Remaining brief scope
- Alert **assignment and escalation**, and a first-class **incident** entity. Today a shared `correlation_id` links alert → report → work order.
- **Correction events** for readings and reports (brief §6 and §7.3). Records are append-only, but there's no correction flow yet.
- **Planned / recurring maintenance** (only reactive work orders exist).
- **Audit log viewer**: the data exists in `audit_log`, but there's no endpoint or UI.
- **Spatial hierarchy tree and layer toggles** in the viewer.
- **Multiple organisations and facilities** with per-user scoping (the app assumes one facility from config).
- Later: SSO (OIDC), password-reset email, model revision comparison, predictive analytics, the industrial model pack.

---

## 5. Where things live

```
server/app/
  main.py            startup: schema, seed, accounts, simulator
  config.py          env settings
  models.py          SQLAlchemy schema
  auth.py            login, sessions, /auth/*, /team, /users
  permissions.py     role matrix (single source of truth)
  api.py             REST + WS
  services.py        rules, ingestion, workflows, event log
  ifc_processing.py  IfcOpenShell pipeline
  simulator.py       synthetic telemetry (demo)
  seed.py            schema migrations, seeding
  seed_data.py       demo facility + initial accounts
client/src/
  app/               routes: (ops)/* signed-in pages, login, change-password
  lib/               api.ts (picks backend), http-backend.ts, queries.ts, analytics.ts (synthetic)
  components/        viewer/ (three.js), shell/, home/ (role dashboards), …
  stores/            session.ts (user + permission mirror), live.ts, viewer.ts
docs/BACKEND.md      API, rules, endpoints, accounts
```
