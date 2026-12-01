# CrestOps — Frontend Build Procedure

Working procedure for the `client/` application. It turns the *CrestOps Concept & Development Brief* into concrete frontend steps, structure and rules.

- **Demo target:** Epe Tech Summit, 5 December 2026
- **Scope for the summit:** one complete solar workflow, end to end (brief §9). Breadth comes later.
- **Owner:** Platform & UX (frontend). The 3D viewer is shared with the IFC & 3D workstream.

---

## 1. What the frontend must prove

The UI must let the audience see, for one connected asset record:

1. An IFC-derived element selected in 3D resolves to a **persistent CrestOps asset**, not a mesh name.
2. **Engineering properties** and **source model identity** (GlobalId, model, revision) are inspectable.
3. **Live telemetry** arrives over WebSocket and updates the asset's latest state.
4. **Freshness** is always visible. Stale data never looks live.
5. A **threshold alert** highlights the asset in 3D and can be acknowledged.
6. A **human report** with a photo can be submitted against the asset.
7. A reviewer can **verify or reject** the report, and the original stays visible.
8. A **work order** can be created, assigned, progressed and closed.
9. The **asset timeline** shows sensor events, reports, reviews, alerts and maintenance in order.
10. Everything **survives page refresh and re-login**, because all state comes from the backend.

## 2. Stack

| Concern | Choice |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 4 |
| 3D | three, @react-three/fiber, @react-three/drei |
| Server data | @tanstack/react-query (REST) |
| Live and UI state | zustand (WebSocket stream, selection, viewer state) |
| Backend | FastAPI at `http://localhost:8000` (REST + WebSocket) |

Next.js 16 notes:
- Route `params` and `searchParams` are **async** (`await props.params`).
- `LayoutProps` and `PageProps` are generated global types. Run `npx next typegen` (or `npm run dev` once) before `tsc`.
- Anything using three.js, `window` or WebSockets is a **client component** (`"use client"`). Load the 3D canvas with `next/dynamic` and `{ ssr: false }`.

### Current status (1 Dec 2026)

All screens are built and run against an **in-browser mock backend** (`src/lib/mock/`) that has the same method shapes as the planned REST API. It includes a seeded fictional facility, a sensor simulator, alert rules and workflow logic. Records persist in `localStorage`, so the app survives a refresh.

- **Demo controls:** the flask icon in the top bar can inject the SOL-INV-001 overheating fault, pause the sensor feed (freshness goes Live → Stale → Offline), and reset the demo data.
- **Roles:** switch Operator / Supervisor / Technician from the user menu. Review, assignment and closing are role-gated.
- **Swapping to FastAPI:** replace the implementation behind `api()` in `src/lib/api.ts`. Pages and components only use `src/lib/queries.ts`.
- **Font:** Poppins is self-hosted in `src/app/fonts/`, so it doesn't depend on Google Fonts on venue Wi-Fi.

## 3. Running locally

```bash
# from CrestOps/
docker compose up -d                 # PostgreSQL + PostGIS

# backend (CrestOps/server)
.venv\Scripts\activate
uvicorn app.main:app --reload --port 8000

# frontend (CrestOps/client)
npm run dev                          # http://localhost:3000
```

Environment (`client/.env.local`):

```
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_WS_URL=ws://localhost:8000/ws
```

## 4. Folder structure

```
client/src/
  app/
    layout.tsx                 # html shell, providers
    (ops)/                     # authenticated operations shell
      layout.tsx               # sidebar + top bar (facility switcher, user, SYNTHETIC DATA badge)
      overview/page.tsx        # executive dashboard (P1)
      twin/page.tsx            # 3D facility view + selected-asset panel  ← demo centre
      assets/page.tsx          # asset registry list
      assets/[assetId]/page.tsx# asset detail: properties, live state, timeline
      monitoring/page.tsx      # live telemetry table / charts
      reports/page.tsx         # report list + review queue
      reports/new/page.tsx     # field-friendly report form (mobile)
      maintenance/page.tsx     # work orders
      alerts/page.tsx          # alerts list, acknowledge
      models/page.tsx          # IFC upload, revisions, element→asset mapping
    login/page.tsx
  components/
    viewer/                    # FacilityCanvas, ModelLayer, PlaceholderScene, Highlighter, SelectionHandler
    asset/                     # AssetPanel, PropertyTable, LiveValue, FreshnessBadge, Timeline
    reports/                   # ReportForm, ReviewActions, StatusBadge, AttachmentPicker
    alerts/  maintenance/  analytics/
    ui/                        # Button, Card, Badge, Table, Dialog, Tabs (local primitives)
  lib/
    api.ts                     # fetch wrapper (base URL, auth header, error shape)
    queries/                   # react-query hooks per resource
    ws.ts                      # WebSocket client with reconnect
    freshness.ts               # live / stale / offline computation
    offline-queue.ts           # report drafts + queued submissions
  stores/
    live.ts                    # latest readings, alert events from WS
    viewer.ts                  # selected GlobalId, hovered, highlight set, layer visibility
  types/
    api.ts                     # shared DTO types (mirror backend schemas)
```

## 5. Non-negotiable UI rules (from the brief)

1. **Identity.** Select, route and fetch by `asset_id` and `global_id`, never by mesh name or index. The URL for an asset is `/assets/{asset_id}`.
2. **Freshness on every live value.** Each value shows its value, unit, source and timestamp, plus a freshness badge:
   - `LIVE`: last valid reading within the channel's expected interval
   - `STALE`: older than expected, but the sensor was seen recently (show "last seen 4 min ago")
   - `OFFLINE` / `NO DATA`: no value is shown as current. Grey it out and keep the last-known value labelled as such.

   Freshness is recomputed on a client clock tick (every 5 s), not only when messages arrive. A silent sensor must degrade on its own.
3. **Reports are not facts.** Always show review status: `submitted`, `under_review`, `verified`, `rejected`, `action_required`, `resolved`. Never style a submitted report as a confirmed failure. Verification is shown as a separate linked record beside the original.
4. **Provenance.** Every timeline entry shows *who or what* (user or device), *when* (event time, and received time if it differs), *source type* and *status*.
5. **No silent overwrite.** When sources conflict (for example, a sensor says normal and an operator reports overheating), show both with timestamps.
6. **Synthetic label.** A persistent `SYNTHETIC DEMO DATA · FICTIONAL FACILITY` badge in the top bar.
7. **Decision support only.** No control actions such as "trip breaker" or "set setpoint". The UI reads and records. It never commands equipment.

## 6. Procedures

### 6.1 App shell and navigation
1. Replace the scaffold `page.tsx` with a redirect to `/twin`.
2. Build the `(ops)` layout: a dark sidebar with Overview, Digital Twin, Assets, Live Monitoring, Reports, Maintenance, Alerts and Models; a top bar with facility name, synthetic badge, alert count and user/role; and the content area.
3. Add `QueryClientProvider` and the WebSocket provider in a client `providers.tsx`.
4. Define design tokens in `globals.css` (`@theme`): navy surface, teal accent, and status colours `ok`, `warn`, `alarm`, `stale` and `info`. Statuses must be readable without colour too (icon + text).

### 6.2 3D viewer (model-independent)
The viewer must work **before** the real IFC model exists and switch to it without code changes.

**Contract the viewer consumes** (from the backend, per model revision):
- `GET /models/{revision_id}/geometry` returns a `.glb`. Each mesh node has `userData.globalId` (or the node name *is* the GlobalId).
- `GET /models/{revision_id}/elements` returns `[{ global_id, ifc_class, name, parent_global_id, asset_id | null, bbox }]`.
- The viewer builds `Map<globalId, Object3D>` at load. Everything else (selection, highlight, panels) works through this map.

**Steps**
1. `FacilityCanvas`: R3F `<Canvas>`, `OrbitControls`, ground grid, environment light, `Bounds` to fit the model.
2. `PlaceholderScene`: generated solar layout (PV blocks as instanced boxes, 2 inverters, BESS, transformer, control building, weather mast). Each object carries a **fixed, fake GlobalId** that matches the seeded backend assets. This lets selection → asset resolution be tested end to end with no IFC file.
3. `ModelLayer`: load GLB with `useGLTF`, traverse, register GlobalIds into the map. Same interface as `PlaceholderScene`.
4. `SelectionHandler`: on pointer click, walk up the parents to the first node with a GlobalId and write `selectedGlobalId` to the viewer store. Hover shows an outline.
5. Selection resolves through the elements list to `asset_id`:
   - **Managed asset:** open the `AssetPanel`.
   - **Element with no asset:** show IFC properties and a "Not a managed asset" note, plus "Register as asset" (models page, P1).
6. `Highlighter`: subscribe to the live store and tint assets by state (`alarm` red pulse, `warn` amber, `stale` grey). Use material overrides that you restore on clear. Do not mutate shared materials.
7. Performance: instance repeated PV modules, avoid per-frame React state, use `frameloop="demand"` and invalidate when highlight or selection changes.

### 6.3 Asset panel and asset detail
1. Header: asset tag (for example `SOL-INV-001`), name, class, zone, criticality.
2. **Identity block:** CrestOps Asset ID, IFC GlobalId, IFC class, model and revision, external equipment ID.
3. **Live block:** one `LiveValue` per channel (power, temperature, …) with freshness badge, source and time.
4. **Status block:** open alerts, open reports (with review status), open work orders.
5. **Actions:** Report observation · Create work order · View full timeline.
6. **Engineering properties:** collapsible property sets and quantities from IFC.

### 6.4 Live data (WebSocket)
1. `ws.ts`: connect to `NEXT_PUBLIC_WS_URL`, reconnect with backoff, expose connection status in the top bar (a disconnected socket must also be visible).
2. Messages (JSON, `type` discriminated):
   - `reading`: `{ asset_id, channel_id, value, unit, event_time, received_at, quality }`
   - `asset_state`: `{ asset_id, condition, open_alerts, updated_at }`
   - `alert`: `{ alert_id, asset_id, severity, rule, status, event_time }`
   - `event`: generic timeline append `{ event_id, asset_id, event_type, … }`
3. The live store keeps the latest value per `channel_id`. React Query caches are invalidated on `alert`, `asset_state` and `event` messages, so lists and timelines refetch.
4. On page load, initial state comes from REST (`GET /assets/{id}/state`). The WebSocket only applies deltas. This is what makes refresh safe.

### 6.5 Human reporting (mobile-friendly)
1. Form fields (brief §8): asset (pre-filled from the selection, or pick from the registry; zone if no asset), report type, severity, **observation time** (defaults to now, editable), structured fields per type, narrative, photos and files.
2. Each draft gets a `client_report_id` (UUID) at creation. It is sent as the idempotency key.
3. **Offline queue:** drafts and unsent submissions are stored in IndexedDB (fall back to `localStorage`). On `online`, the queue is flushed in order. The server's `received_at` is shown separately from `observed_at` after sync.
4. Attachments are uploaded first (`POST /attachments`), then the report references the attachment IDs.
5. Layout: single column, large tap targets, camera capture (`accept="image/*" capture="environment"`).

### 6.6 Review workflow
1. Reports page: tabs for *Review queue* and *All reports*.
2. The reviewer opens a report and picks **Verify**, **Reject**, **Request inspection** or **Action required**, with a mandatory comment.
3. The UI shows the original submission as read-only. The decision appears as a separate entry (reviewer, time, comment).
4. "Action required" offers **Create work order**, pre-linked to the report.

### 6.7 Alerts (P1)
1. List: severity, asset, rule, triggering reading (value + time = traceable source), status.
2. **Acknowledge** with a comment. Show who acknowledged it and when.
3. Clicking an alert flies the camera to the asset in the twin view.

### 6.8 Work orders (P1)
1. Create from asset, alert or report (with links kept): title, scope, priority, assignee, due date.
2. Status flow: `open → assigned → in_progress → completed → closed`.
3. Completion form: action taken, parts, labour time, result, evidence photos.
4. On close, the asset timeline and condition refresh (asset state comes from the backend).

### 6.9 Asset timeline
1. `GET /assets/{id}/events`, ordered by `event_time`, with `received_at` shown when it differs.
2. One component, with icons per source: sensor/device, person, system rule.
3. Entries linked by `correlation_id` are visually grouped: alert → report → review → work order → resolution.
4. Filters: machine / human / system, and event type.

### 6.10 Models and mapping (P0 upload, P1 mapping UI)
1. Upload an IFC file, then show processing status, schema, element count and validation issues.
2. Revision list per facility.
3. Element table (class, name, GlobalId, mapped asset). Select rows to **map to an existing asset** or **register a new asset**.

### 6.11 Executive dashboard (P1)
KPIs from stored demo data: availability, energy today vs expected, open alerts, MTTR, downtime by asset, an incident timeline, and the energy impact of the inverter incident. Every figure is labelled with its period and "synthetic".

## 7. Backend API the frontend expects (provisional)

To be confirmed against `docs/BACKEND.md`. Types are mirrored in `src/types/api.ts`.

| Method & path | Use |
|---|---|
| `GET /facilities` · `GET /facilities/{id}` | facility switcher, hierarchy |
| `GET /facilities/{id}/models/current` | active model revision for the viewer |
| `GET /models/{rev}/geometry` · `GET /models/{rev}/elements` | viewer geometry + GlobalId index |
| `POST /models` (multipart) · `GET /models/{rev}/status` | IFC upload and processing |
| `GET /assets` · `GET /assets/{id}` | registry, detail |
| `GET /assets/by-global-id/{gid}` | selection resolution |
| `GET /assets/{id}/state` | current-state projection with freshness |
| `GET /assets/{id}/events` | timeline |
| `GET /assets/{id}/telemetry?channel=&from=&to=` | charts |
| `POST /attachments` | evidence upload |
| `POST /reports` · `GET /reports` · `POST /reports/{id}/reviews` | reporting and review |
| `GET /alerts` · `POST /alerts/{id}/acknowledge` | alerts |
| `POST /work-orders` · `PATCH /work-orders/{id}` · `POST /work-orders/{id}/complete` | maintenance |
| `GET /analytics/summary` | dashboard |
| `WS /ws?facility_id=` | live stream |

## 8. Build order and schedule

| When | Deliverable | Priority |
|---|---|---|
| **Dec 1** | Shell, navigation, tokens, providers, API client, types · Placeholder solar scene with selection → asset panel (mock data until the API is ready) | P0 |
| **Dec 2** | Wire to the real API: assets, state, elements · WebSocket live values + freshness · 3D highlight on alert · Report form + attachments + review actions | P0 |
| **Dec 3** | Alerts list + acknowledge · Work orders (create → complete) · Asset timeline · IFC upload page · GLB `ModelLayer` swap-in | P1 |
| **Dec 4** | Executive dashboard · Offline queue · Polish, empty/error states · **Full demo rehearsal** of the brief §9 steps 1–10, twice, including a refresh mid-flow | P1 |
| **Dec 5** | Summit. Code freeze; demo from a known DB seed | — |

**Cut list if behind:** in order, drop the dashboard charts (keep KPI tiles), the offline queue (keep drafts), the mapping UI (keep upload), and the timeline filters.

## 9. Frontend definition of done

- [ ] Clicking the inverter in 3D opens `SOL-INV-001` with GlobalId, model and revision visible
- [ ] Live power and temperature update without reload. Stopping the simulator turns them `STALE`, then `OFFLINE`
- [ ] A threshold breach turns the inverter red in 3D and adds an alert to the top-bar count
- [ ] Alert acknowledged with a comment, and who acknowledged it and when is shown
- [ ] Report with photo submitted and shown as `submitted`, never as a confirmed fault
- [ ] Review verifies it. The original and the decision are both visible
- [ ] Work order created from the report, completed with evidence, and closed
- [ ] Timeline shows sensor → alert → ack → report → review → work order → completion in order
- [ ] Hard refresh and re-login at any step restores the same state
- [ ] Synthetic-data badge always visible. No control actions anywhere
- [ ] Usable at 390 px width for the report form. `npm run build` and `npm run lint` pass

## 10. Conventions

- Server data lives in React Query. It is not copied into zustand. zustand holds only live stream deltas and viewer/UI state.
- Dates are ISO 8601 UTC from the API, shown in facility local time with relative age ("2 min ago").
- Units always come from the channel definition. Never hardcode `°C` or `kW` in components.
- Asset types, channels and report categories come from configuration endpoints. **No solar-only logic in components**, so the industrial model pack can follow.
- File naming: components `PascalCase.tsx`, hooks `useThing.ts`, everything else `kebab-case.ts`.
