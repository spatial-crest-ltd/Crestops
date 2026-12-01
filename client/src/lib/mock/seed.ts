// Seed data for mock mode. Fictional facility, synthetic values.
// GlobalIds here are the contract with PlaceholderScene and the backend seed.

import type {
  Alert,
  Asset,
  Channel,
  Facility,
  IfcElement,
  ModelRevision,
  Report,
  TimelineEvent,
  User,
  WorkOrder,
} from "@/types/api";

export const GID = {
  INV1: "3vB2YO$MX4xv5uCqZZG05x",
  INV2: "1hqIFTRjfV6AWq_bMtnZwI",
  PVA: "0K7w7JxMr1Aw2LlqrG9cJW",
  PVB: "2Qd$7y3Hb9YQf0kzU1eL8T",
  PVC: "1mWZ4uN9P2zGqHf6tB0rXc",
  PVD: "3Xc0pLs8V1bKdR5yQ7wEaN",
  BESS: "0Gh5kT2uY8nWq1zR3vJmLc",
  TX: "2Bv9nQ4xZ6tLp0sD8fHkWe",
  SWG: "1Rt7yU3iO9pAs2dF6gHjKl",
  WS: "3Zx1cV5bN7mQw9eR2tYuIo",
  CTRL: "0Pa4sD6fG8hJk1lZx3cVbN",
  ROAD: "2Lk3jH5gF7dSa9pOi1uYtR",
  FENCE: "1Qw2eR4tY6uI8oP0aSdFgH",
} as const;

export const USERS: User[] = [
  { user_id: "u-owner", name: "Muiz", role: "proprietor", organisation: "Spatial Crest (demo)", email: "muiz@spatialcrestco.com" },
  { user_id: "u-sup", name: "Tunde Bakare", role: "supervisor", organisation: "Spatial Crest (demo)", email: "supervisor@crestops.demo" },
  { user_id: "u-op", name: "Crest Specialist", role: "operator", organisation: "Spatial Crest (demo)", email: "operator@crestops.demo" },
  { user_id: "u-tech", name: "Kemi Adeyemi", role: "technician", organisation: "Spatial Crest (demo)", email: "technician@crestops.demo" },
  { user_id: "u-tech2", name: "Ibrahim Musa", role: "technician", organisation: "Spatial Crest (demo)", email: "ibrahim@crestops.demo" },
];

/** Mock mode only (no server): plain demo passwords. The real backend stores scrypt hashes. */
export const MOCK_PASSWORDS: Record<string, string> = {
  "u-owner": "muiz@spatialcrestco.com",
  "u-sup": "CrestOps-Demo-2026",
  "u-op": "CrestOps-Demo-2026",
  "u-tech": "CrestOps-Demo-2026",
  "u-tech2": "CrestOps-Demo-2026",
};

export const FACILITY: Facility = {
  facility_id: "fac-crestfield",
  name: "Crestfield Solar Park",
  kind: "Utility-scale solar + storage",
  location: "Fictional site · Lagos State",
  capacity: "1.2 MWp · 1.0 MWac · 1 MWh BESS",
  synthetic: true,
  zones: [
    { zone_id: "z-pv-a", name: "PV Field — Block A" },
    { zone_id: "z-pv-b", name: "PV Field — Block B" },
    { zone_id: "z-pv-c", name: "PV Field — Block C" },
    { zone_id: "z-pv-d", name: "PV Field — Block D" },
    { zone_id: "z-inv", name: "Inverter Stations" },
    { zone_id: "z-bess", name: "Battery Storage Yard" },
    { zone_id: "z-sub", name: "Substation" },
    { zone_id: "z-bop", name: "Balance of Plant" },
    { zone_id: "z-met", name: "Weather Station" },
  ],
};

export function seedModel(now: number): ModelRevision {
  return {
    model_id: "mdl-crestfield-solar",
    revision_id: "rev-r0",
    revision: "R0 · placeholder",
    name: "Crestfield Solar Park — Site Model",
    schema: "IFC4",
    source: "Generated placeholder geometry (awaiting modelling workstream)",
    file_hash: "sha256:9f2c…placeholder",
    uploaded_at: new Date(now - 6 * 86400_000).toISOString(),
    uploaded_by: "Tunde Bakare",
    status: "ready",
    element_count: 13,
    issues: ["Placeholder geometry — replace with delivered IFC model before go-live."],
    published: true,
    has_geometry: false,
  };
}

const base = { model_id: "mdl-crestfield-solar", revision_id: "rev-r0" };

export const ASSETS: Asset[] = [
  { asset_id: "SOL-INV-001", tag: "SOL-INV-001", name: "Central inverter 1", asset_type: "Solar inverter", zone_id: "z-inv", criticality: "high", global_id: GID.INV1, external_id: "SCADA:INV01", manufacturer: "Demo Power Systems", model_number: "CPS-520", commissioned_at: "2025-03-14T09:00:00Z", ...base },
  { asset_id: "SOL-INV-002", tag: "SOL-INV-002", name: "Central inverter 2", asset_type: "Solar inverter", zone_id: "z-inv", criticality: "high", global_id: GID.INV2, external_id: "SCADA:INV02", manufacturer: "Demo Power Systems", model_number: "CPS-520", commissioned_at: "2025-03-14T09:00:00Z", ...base },
  { asset_id: "PV-BLK-A", tag: "PV-BLK-A", name: "PV array block A", asset_type: "PV array block", zone_id: "z-pv-a", criticality: "medium", global_id: GID.PVA, external_id: "SCADA:CMB-A", ...base },
  { asset_id: "PV-BLK-B", tag: "PV-BLK-B", name: "PV array block B", asset_type: "PV array block", zone_id: "z-pv-b", criticality: "medium", global_id: GID.PVB, external_id: "SCADA:CMB-B", ...base },
  { asset_id: "PV-BLK-C", tag: "PV-BLK-C", name: "PV array block C", asset_type: "PV array block", zone_id: "z-pv-c", criticality: "medium", global_id: GID.PVC, external_id: "SCADA:CMB-C", ...base },
  { asset_id: "PV-BLK-D", tag: "PV-BLK-D", name: "PV array block D", asset_type: "PV array block", zone_id: "z-pv-d", criticality: "medium", global_id: GID.PVD, external_id: "SCADA:CMB-D", ...base },
  { asset_id: "BESS-001", tag: "BESS-001", name: "Battery energy storage system", asset_type: "Battery storage", zone_id: "z-bess", criticality: "high", global_id: GID.BESS, external_id: "BMS:BESS01", manufacturer: "Demo Storage Co.", model_number: "BX-1000", commissioned_at: "2025-04-02T09:00:00Z", ...base },
  { asset_id: "TX-001", tag: "TX-001", name: "Main step-up transformer", asset_type: "Power transformer", zone_id: "z-sub", criticality: "high", global_id: GID.TX, external_id: "CMMS:TX-001", manufacturer: "Demo Transformers", model_number: "ONAN 1.25 MVA", commissioned_at: "2025-02-20T09:00:00Z", ...base },
  { asset_id: "SWG-001", tag: "SWG-001", name: "33 kV switchgear", asset_type: "Switchgear", zone_id: "z-sub", criticality: "high", global_id: GID.SWG, external_id: "CMMS:SWG-001", ...base },
  { asset_id: "WS-001", tag: "WS-001", name: "Weather station", asset_type: "Weather station", zone_id: "z-met", criticality: "low", global_id: GID.WS, external_id: "MET:WS01", ...base },
];

function ch(
  asset_id: string,
  key: string,
  label: string,
  unit: string,
  decimals: number,
  range: [number, number],
  extra: Partial<Channel> = {},
): Channel {
  return {
    channel_id: `${asset_id}.${key}`,
    asset_id,
    key,
    label,
    unit,
    decimals,
    range,
    expected_interval_s: 2,
    source_id: `sim:${asset_id.toLowerCase()}`,
    ...extra,
  };
}

export const CHANNELS: Channel[] = [
  ch("SOL-INV-001", "ac_power", "AC power", "kW", 0, [0, 560], { warn_low: 250 }),
  ch("SOL-INV-001", "temperature", "Cabinet temperature", "°C", 1, [0, 100], { warn_high: 65, alarm_high: 70 }),
  ch("SOL-INV-001", "efficiency", "Conversion efficiency", "%", 1, [80, 100]),
  ch("SOL-INV-002", "ac_power", "AC power", "kW", 0, [0, 560], { warn_low: 250 }),
  ch("SOL-INV-002", "temperature", "Cabinet temperature", "°C", 1, [0, 100], { warn_high: 65, alarm_high: 70 }),
  ch("SOL-INV-002", "efficiency", "Conversion efficiency", "%", 1, [80, 100]),
  ...(["A", "B", "C", "D"] as const).flatMap((b) => [
    ch(`PV-BLK-${b}`, "dc_power", "DC output", "kW", 0, [0, 300]),
    ch(`PV-BLK-${b}`, "module_temp", "Module temperature", "°C", 1, [0, 90], { warn_high: 70 }),
  ]),
  ch("BESS-001", "soc", "State of charge", "%", 1, [0, 100], { warn_low: 15 }),
  ch("BESS-001", "power", "Charge power", "kW", 0, [-500, 500]),
  ch("BESS-001", "temperature", "Rack temperature", "°C", 1, [0, 60], { warn_high: 38, alarm_high: 45 }),
  ch("TX-001", "load", "Load", "%", 1, [0, 120], { warn_high: 90, alarm_high: 105 }),
  ch("TX-001", "oil_temp", "Top-oil temperature", "°C", 1, [0, 120], { warn_high: 80, alarm_high: 90 }),
  ch("WS-001", "irradiance", "Irradiance (POA)", "W/m²", 0, [0, 1300], { expected_interval_s: 5 }),
  ch("WS-001", "ambient_temp", "Ambient temperature", "°C", 1, [-10, 55], { expected_interval_s: 5 }),
  ch("WS-001", "wind_speed", "Wind speed", "m/s", 1, [0, 40], { expected_interval_s: 5 }),
];

function pset(...entries: Array<[string, Record<string, string | number>]>) {
  return Object.fromEntries(entries);
}

export const ELEMENTS: IfcElement[] = [
  {
    global_id: GID.INV1, ifc_class: "IfcTransformer", predefined_type: "INVERTER", name: "INV-01 Central Inverter", category: "asset", zone_id: "z-inv", asset_id: "SOL-INV-001",
    properties: pset(
      ["Pset_ManufacturerTypeInformation", { Manufacturer: "Demo Power Systems", ModelLabel: "CPS-520", ModelReference: "CPS-520-IP54" }],
      ["Pset_TransformerTypeCommon", { PrimaryVoltage: "1000 V DC", SecondaryVoltage: "400 V AC", MaximumApparentPower: "520 kVA" }],
      ["CrestOps_Operational", { CoolingType: "Forced air", IPRating: "IP54", Feeds: "PV-BLK-A, PV-BLK-C" }],
    ),
  },
  {
    global_id: GID.INV2, ifc_class: "IfcTransformer", predefined_type: "INVERTER", name: "INV-02 Central Inverter", category: "asset", zone_id: "z-inv", asset_id: "SOL-INV-002",
    properties: pset(
      ["Pset_ManufacturerTypeInformation", { Manufacturer: "Demo Power Systems", ModelLabel: "CPS-520", ModelReference: "CPS-520-IP54" }],
      ["Pset_TransformerTypeCommon", { PrimaryVoltage: "1000 V DC", SecondaryVoltage: "400 V AC", MaximumApparentPower: "520 kVA" }],
      ["CrestOps_Operational", { CoolingType: "Forced air", IPRating: "IP54", Feeds: "PV-BLK-B, PV-BLK-D" }],
    ),
  },
  ...(["A", "B", "C", "D"] as const).map((b): IfcElement => ({
    global_id: GID[`PV${b}` as "PVA"], ifc_class: "IfcElementAssembly", predefined_type: "USERDEFINED", name: `PV Array Block ${b}`, category: "asset", zone_id: `z-pv-${b.toLowerCase()}`, asset_id: `PV-BLK-${b}`,
    properties: pset(
      ["Pset_ElementAssemblyCommon", { AssemblyPlace: "SITE", ObjectType: "PV array block" }],
      ["CrestOps_PV", { Modules: 504, ModuleRating: "550 Wp", Strings: 18, TiltAngle: "15°", Azimuth: "180°", DCCapacity: "277 kWp" }],
    ),
  })),
  {
    global_id: GID.BESS, ifc_class: "IfcElectricFlowStorageDevice", predefined_type: "BATTERY", name: "BESS Container Pair", category: "asset", zone_id: "z-bess", asset_id: "BESS-001",
    properties: pset(
      ["Pset_ElectricFlowStorageDeviceTypeCommon", { NominalSupplyVoltage: "1200 V DC", Capacity: "1000 kWh", PowerRating: "500 kW" }],
      ["Pset_ManufacturerTypeInformation", { Manufacturer: "Demo Storage Co.", ModelLabel: "BX-1000" }],
      ["CrestOps_Operational", { Chemistry: "LFP", HVAC: "2 × split units", FireSuppression: "Aerosol" }],
    ),
  },
  {
    global_id: GID.TX, ifc_class: "IfcTransformer", predefined_type: "VOLTAGE", name: "TX-01 Step-up Transformer", category: "asset", zone_id: "z-sub", asset_id: "TX-001",
    properties: pset(
      ["Pset_TransformerTypeCommon", { PrimaryVoltage: "400 V", SecondaryVoltage: "33 kV", MaximumApparentPower: "1250 kVA", CoolingType: "ONAN" }],
      ["Pset_ManufacturerTypeInformation", { Manufacturer: "Demo Transformers", ModelLabel: "ONAN 1.25 MVA" }],
    ),
  },
  {
    global_id: GID.SWG, ifc_class: "IfcSwitchingDevice", predefined_type: "SWITCHDISCONNECTOR", name: "SWG-01 33 kV Switchgear", category: "asset", zone_id: "z-sub", asset_id: "SWG-001",
    properties: pset(
      ["Pset_SwitchingDeviceTypeCommon", { NumberOfGangs: 3, NominalVoltage: "33 kV", RatedCurrent: "630 A" }],
      ["CrestOps_Operational", { Telemetry: "None — inspection-based", InspectionInterval: "Quarterly" }],
    ),
  },
  {
    global_id: GID.WS, ifc_class: "IfcElementAssembly", predefined_type: "USERDEFINED", name: "Weather Station Mast", category: "asset", zone_id: "z-met", asset_id: "WS-001",
    properties: pset(
      ["CrestOps_Met", { Sensors: "Pyranometer, anemometer, ambient temp", MastHeight: "6 m", Logger: "MET-LOG-01" }],
    ),
  },
  {
    global_id: GID.CTRL, ifc_class: "IfcBuilding", name: "Control Building", category: "spatial", zone_id: "z-bop", asset_id: null,
    properties: pset(["Pset_BuildingCommon", { NumberOfStoreys: 1, GrossPlannedArea: "96 m²", OccupancyType: "Control / O&M" }]),
  },
  {
    global_id: GID.ROAD, ifc_class: "IfcCivilElement", name: "Internal Access Road", category: "representation", zone_id: "z-bop", asset_id: null,
    properties: pset(["CrestOps_Civil", { Surface: "Laterite / gravel", Width: "5 m" }]),
  },
  {
    global_id: GID.FENCE, ifc_class: "IfcRailing", predefined_type: "USERDEFINED", name: "Perimeter Security Fence", category: "representation", zone_id: "z-bop", asset_id: null,
    properties: pset(["CrestOps_Civil", { Height: "2.4 m", Type: "Palisade" }]),
  },
];

const h = 3600_000;
const d = 86400_000;

export function seedRecords(now: number) {
  const iso = (t: number) => new Date(t).toISOString();

  const reports: Report[] = [
    {
      report_id: "RPT-2041", client_report_id: "seed-1", asset_id: "PV-BLK-C", zone_id: "z-pv-c", type: "inspection", severity: "medium",
      title: "Heavy soiling on rows 3–5",
      description: "Harmattan dust build-up visible across rows 3–5. Estimated 8–10% output loss on affected strings. Recommend wet clean.",
      observed_at: iso(now - 6 * d - 3 * h), received_at: iso(now - 6 * d - 3 * h + 40_000), reporter: "Kemi Adeyemi", reporter_role: "technician",
      status: "resolved", attachments: [],
      reviews: [{ review_id: "rv-1", reviewer: "Tunde Bakare", reviewer_role: "supervisor", decision: "verified", comment: "Confirmed against block C output trend. Raise cleaning WO.", decided_at: iso(now - 6 * d - h) }],
      correlation_id: "COR-1041",
    },
    {
      report_id: "RPT-2047", client_report_id: "seed-2", asset_id: "TX-001", zone_id: "z-sub", type: "observation", severity: "low",
      title: "Possible oil weep at drain valve",
      description: "Small dark stain below the drain valve on the HV side. Not dripping at time of observation. Could be old residue.",
      observed_at: iso(now - 20 * h), received_at: iso(now - 20 * h + 25_000), reporter: "Crest Specialist", reporter_role: "operator",
      status: "submitted", attachments: [], reviews: [], correlation_id: "COR-2047",
    },
  ];

  const workOrders: WorkOrder[] = [
    {
      work_order_id: "wo-1041", number: "WO-1041", asset_id: "PV-BLK-C", title: "Wet clean PV block C rows 3–5", scope: "Wet clean rows 3–5 using demineralised water. Record before/after string currents.",
      priority: "medium", assignee: "Ibrahim Musa", due_date: iso(now - 5 * d), status: "closed", created_at: iso(now - 6 * d - h + 60_000), created_by: "Tunde Bakare",
      source_report_id: "RPT-2041", correlation_id: "COR-1041",
      completion: { action_taken: "Cleaned rows 3–5 (126 modules). String currents restored to within 2% of block average.", parts_used: "—", labour_hours: 5.5, result: "resolved", completed_by: "Ibrahim Musa", completed_at: iso(now - 5 * d - 2 * h), attachments: [] },
    },
    {
      work_order_id: "wo-1042", number: "WO-1042", asset_id: "TX-001", title: "Quarterly transformer inspection", scope: "Visual inspection, oil level and temperature gauge check, silica gel breather condition, bushing condition.",
      priority: "low", assignee: "Kemi Adeyemi", due_date: iso(now + 3 * d), status: "assigned", created_at: iso(now - 2 * d), created_by: "Tunde Bakare", correlation_id: "COR-1042",
    },
  ];

  const alerts: Alert[] = [
    {
      alert_id: "ALT-3007", asset_id: "BESS-001", channel_id: "BESS-001.temperature", severity: "warning", rule: "Rack temperature ≥ 38 °C",
      message: "Rack temperature high", trigger_value: 38.6, threshold: 38, unit: "°C", event_time: iso(now - 3 * d - 4 * h), status: "resolved",
      acknowledged_by: "Crest Specialist", acknowledged_at: iso(now - 3 * d - 4 * h + 6 * 60_000), ack_comment: "HVAC unit 2 cycling — monitoring.",
      resolved_by: "Tunde Bakare", resolved_at: iso(now - 3 * d - 2 * h), correlation_id: "COR-3007",
    },
  ];

  const events: TimelineEvent[] = [
    ev("PV-BLK-C", "inspection_recorded", "human", "Kemi Adeyemi", now - 6 * d - 3 * h, "Inspection: heavy soiling on rows 3–5", "RPT-2041 · severity medium", "submitted", "COR-1041", { kind: "report", id: "RPT-2041" }),
    ev("PV-BLK-C", "report_reviewed", "human", "Tunde Bakare", now - 6 * d - h, "Report verified by supervisor", "Confirmed against block C output trend.", "verified", "COR-1041", { kind: "report", id: "RPT-2041" }),
    ev("PV-BLK-C", "work_order_created", "human", "Tunde Bakare", now - 6 * d - h + 60_000, "WO-1041 created — wet clean rows 3–5", "Assigned to Ibrahim Musa", "assigned", "COR-1041", { kind: "work_order", id: "wo-1041" }),
    ev("PV-BLK-C", "work_order_completed", "human", "Ibrahim Musa", now - 5 * d - 2 * h, "WO-1041 completed — 126 modules cleaned", "Result: resolved · 5.5 h labour", "completed", "COR-1041", { kind: "work_order", id: "wo-1041" }),
    ev("PV-BLK-C", "work_order_closed", "human", "Tunde Bakare", now - 5 * d - h, "WO-1041 closed", undefined, "closed", "COR-1041", { kind: "work_order", id: "wo-1041" }),
    ev("BESS-001", "alert_raised", "system", "Rule engine", now - 3 * d - 4 * h, "Warning: rack temperature 38.6 °C ≥ 38 °C", "Source: BMS:BESS01 · channel temperature", "open", "COR-3007", { kind: "alert", id: "ALT-3007" }),
    ev("BESS-001", "alert_acknowledged", "human", "Crest Specialist", now - 3 * d - 4 * h + 6 * 60_000, "Alert acknowledged", "HVAC unit 2 cycling — monitoring.", "acknowledged", "COR-3007", { kind: "alert", id: "ALT-3007" }),
    ev("BESS-001", "alert_resolved", "human", "Tunde Bakare", now - 3 * d - 2 * h, "Alert resolved — temperature back in band", undefined, "resolved", "COR-3007", { kind: "alert", id: "ALT-3007" }),
    ev("TX-001", "work_order_created", "human", "Tunde Bakare", now - 2 * d, "WO-1042 created — quarterly inspection", "Assigned to Kemi Adeyemi", "assigned", "COR-1042", { kind: "work_order", id: "wo-1042" }),
    ev("TX-001", "report_submitted", "human", "Crest Specialist", now - 20 * h, "Observation: possible oil weep at drain valve", "RPT-2047 · severity low · awaiting review", "submitted", "COR-2047", { kind: "report", id: "RPT-2047" }),
    ev(null, "model_published", "system", "Tunde Bakare", now - 6 * d, "Model R0 published (placeholder geometry)", "IFC4 · 13 elements · 10 managed assets", "ready"),
  ];

  return { reports, workOrders, alerts, events, nextNumbers: { report: 2048, workOrder: 1043, alert: 3008 } };
}

function ev(
  asset_id: string | null,
  event_type: TimelineEvent["event_type"],
  source_type: TimelineEvent["source_type"],
  actor: string,
  t: number,
  summary: string,
  detail?: string,
  status?: string,
  correlation_id?: string,
  ref?: TimelineEvent["ref"],
): TimelineEvent {
  return {
    event_id: `evt-seed-${t}-${event_type}`,
    asset_id,
    event_type,
    source_type,
    actor,
    event_time: new Date(t).toISOString(),
    received_at: new Date(t + (source_type === "human" ? 30_000 : 400)).toISOString(),
    summary,
    detail,
    status,
    correlation_id,
    ref,
  };
}
