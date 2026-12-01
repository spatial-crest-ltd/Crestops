# CrestOps — Backend

FastAPI service in `server/` that owns every operational record: IFC model revisions, assets, telemetry, alerts, reports, work orders and the event log. The frontend talks to it over REST and one WebSocket.

## Run it

```powershell
# from CrestOps/
docker compose up -d                       # PostgreSQL 16 + PostGIS 3.4 on :5432

# from CrestOps/server
.venv\Scripts\python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

On the first start the server creates the schema, seeds the fictional Crestfield Solar Park and starts the sensor simulator. Interactive API docs are at `http://127.0.0.1:8000/docs`.

- **Frontend:** `NEXT_PUBLIC_API_MODE=http` is the default. The client calls `<page host>:8000`, so a phone on the same Wi-Fi works without extra config.
- **Tests:** with the server running, run `.venv\Scripts\python -m pytest tests -q`. These end-to-end tests **reset the demo data**.
- **Use `127.0.0.1`, not `localhost`, in scripts on Windows.** `localhost` tries IPv6 first and stalls about 2 s per request. Browsers aren't affected.

## Sign-in, roles and accounts

Sign-in uses email and password, with server-side sessions in an HttpOnly cookie (`crestops_session`, 7 days).
- **Password storage:** scrypt hashes.
- **Session storage:** only the SHA-256 of each session token is stored.
- **Lockout:** 5 failed attempts within 5 minutes locks that email and IP combination.
- **Session revocation:** changing a password signs out your other sessions. Deactivating a user or resetting their password signs out all of theirs.
- **Scope:** every endpoint except `/health` and `/auth/*` needs a signed-in user whose password is current. The WebSocket checks the same cookie.

| Role | Can do |
|---|---|
| **Proprietor** | Everything. **Only role that can see the staff list** (Team & access) and manage accounts |
| **Supervisor** | Review reports · assign, close and approve work · upload and publish IFC models · reset the demo |
| **Operator** | Monitor · acknowledge alerts · submit reports · create and **assign work orders** |
| **Technician** | Start and complete **their own** work orders · submit reports and inspections |

- Work orders can be assigned to technicians or supervisors only. Other roles see only those names in the assignment picker (`GET /users`: name and role, no emails or account data).
- There must always be at least one active proprietor.
- The permission matrix lives in `app/permissions.py`. The frontend mirrors it in `client/src/stores/session.ts`, but only to hide actions; the server enforces it.

**Initial accounts** are created on first start if missing. A password that is already set is never overwritten.

| Account | Email | Initial password |
|---|---|---|
| Proprietor (Muiz) | `muiz@spatialcrestco.com` | the email address — **must be changed at first sign-in** |
| Supervisor / Operator / Technicians | `supervisor@` · `operator@` · `technician@` · `ibrahim@crestops.demo` | `CrestOps-Demo-2026` |

Change or deactivate the demo accounts from **Team & access** before sharing the URL. "Reset demo data" restores operational records only; accounts, sessions and the audit log are kept.

**Team endpoints:**
- `GET /team` · `POST /team` returns a temporary password, shown once.
- `PATCH /team/{id}` updates role, name or active status.
- `POST /team/{id}/reset-password`.
- Auth: `POST /auth/login` · `POST /auth/logout` · `GET /auth/me` · `POST /auth/change-password`.

## Layout

| File | Responsibility |
|---|---|
| `app/models.py` | SQLAlchemy schema: organisations, facilities (PostGIS point), zones, users, model revisions, IFC elements, assets, channels, readings, alerts, reports, reviews, work orders, events, audit log, settings, counters |
| `app/services.py` | Domain logic: event log, threshold rules, telemetry ingestion, asset-state projection, workflows and role checks |
| `app/api.py` | REST + WebSocket endpoints |
| `app/simulator.py` | Synthetic telemetry. It goes through the same `ingest()` path as `POST /telemetry` |
| `app/ifc_processing.py` | IfcOpenShell pipeline: validate the file, extract GlobalIds, classes and psets, classify elements, auto-map them to assets, generate a GLB |
| `app/seed_data.py` | Demo facility. Its GlobalIds match the frontend placeholder scene |
| `tests/test_workflow.py` | Brief §9 steps 2–9 end to end, IFC upload → process → publish → GLB, and the simulator fault scenario |
| `tests/make_test_ifc.py` | Generates a small IFC4 test plant that reuses the seeded GlobalIds |

## Rules the backend enforces

- **History is append-only.** Readings are immutable. A report's original submission is never edited; each review is its own row. The timeline comes from the `events` table, which carries the §7.2 envelope: event and received time, source type and id, actor, correlation ID, reference and payload.
- **Current state is derived.** `/asset-states` is computed from open alerts, reports and work orders. It is never stored as a single overwritable field.
- **Telemetry is validated** against the channel definition: the channel must exist, units must match, the source must be registered, the event time can't be in the future, and the value must be in range (otherwise it's stored with `quality=bad` and skipped by the rules).
- **Reports are idempotent.** Re-sending the same `client_report_id` (offline sync) returns the original report.
- **Roles** come from the `X-User-Id` header (demo identity):

  | Action | Allowed roles |
  |---|---|
  | Review a report | supervisor |
  | Assign or close a work order | supervisor |
  | Start or complete a work order | technician, supervisor |
  | Upload an IFC model | supervisor |

  Illegal status changes return **409**; missing permissions return **403**.
- **Completing a work order with result `resolved`** resolves the asset's open alerts and the linked reports. The originals stay in history.

## Endpoints

| Method & path | Purpose |
|---|---|
| `GET /health` | DB check, WebSocket client count |
| `GET /users` · `GET /facility` | Reference data |
| `GET /models` · `POST /models` (multipart `.ifc`) · `GET /models/{rev}/geometry` | Revisions, upload, GLB |
| `POST /models/{rev}/publish` | Make a processed revision live: the viewer loads its GLB and mapped assets move to it (supervisor) |
| `GET /elements?revision_id=` | Elements of the published (or given) revision, with mapped `asset_id` |
| `GET /assets` · `GET /channels` · `GET /asset-states` | Registry, sensor definitions, derived state |
| `GET /telemetry/latest` · `GET /telemetry/history` · `POST /telemetry` | Live hydration and ingestion |
| `GET /events?asset_id=` | Timeline |
| `GET /alerts` · `POST /alerts/{id}/acknowledge` · `POST /alerts/{id}/resolve` | Alerts |
| `GET /reports` · `POST /reports` · `POST /reports/{id}/reviews` | Field reports and review |
| `GET /work-orders` · `POST /work-orders` · `PATCH /work-orders/{id}` · `POST /work-orders/{id}/complete` | Maintenance |
| `POST /attachments` · `GET /files/attachments/{name}` | Evidence uploads (JPEG, PNG, WebP, HEIC or PDF, ≤ 15 MB) |
| `GET /sim` · `PATCH /sim` · `POST /sim/reset` | Demo simulator controls |
| `WS /ws` | `{type:"reading"}` per reading, and `{type:"invalidate", keys}` after each committed change |

## Not done yet / before production

- **Authentication:** sessions are not marked `Secure` because the demo runs over plain HTTP on the LAN. Serve over HTTPS and set `secure=True` on the cookie. For client deployments, add SSO (OIDC: Entra ID / Google) and per-organisation and per-facility scoping.
- **Tests vs. live data:** `tests/` resets the demo data and signs in with the demo accounts using their initial roles and passwords. Run them against a separate test database, not one people are using.
- **Migrations:** the schema is created with `create_all`. Add Alembic before the first schema change on a shared database.
- **Large models:** the viewer loads the whole GLB, and shadows are sized for a site of roughly 180 m × 140 m. Big delivered models may need LOD or tiling and shadow bounds fitted to the model.
- **Server reload:** on this Windows machine, `--reload` sometimes misses edits. Restart uvicorn after backend changes.
- **Storage:** files are on local disk under `storage/`. Move them to object storage (S3-compatible) for deployment.
