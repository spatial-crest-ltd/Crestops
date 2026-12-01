"""Demo seed: fictional facility, synthetic data. GlobalIds match the frontend placeholder scene."""

from datetime import UTC, datetime, timedelta
from typing import Any

GID = {
    "INV1": "3vB2YO$MX4xv5uCqZZG05x",
    "INV2": "1hqIFTRjfV6AWq_bMtnZwI",
    "PVA": "0K7w7JxMr1Aw2LlqrG9cJW",
    "PVB": "2Qd$7y3Hb9YQf0kzU1eL8T",
    "PVC": "1mWZ4uN9P2zGqHf6tB0rXc",
    "PVD": "3Xc0pLs8V1bKdR5yQ7wEaN",
    "BESS": "0Gh5kT2uY8nWq1zR3vJmLc",
    "TX": "2Bv9nQ4xZ6tLp0sD8fHkWe",
    "SWG": "1Rt7yU3iO9pAs2dF6gHjKl",
    "WS": "3Zx1cV5bN7mQw9eR2tYuIo",
    "CTRL": "0Pa4sD6fG8hJk1lZx3cVbN",
    "ROAD": "2Lk3jH5gF7dSa9pOi1uYtR",
    "FENCE": "1Qw2eR4tY6uI8oP0aSdFgH",
}

ORG = {"organisation_id": "org-spatialcrest", "name": "Spatial Crest (demo)"}

# Initial accounts. Passwords are hashed on insert; the proprietor must change theirs on first sign-in.
# Demo accounts share DEMO_PASSWORD — the proprietor can reset or deactivate them from the Team page.
DEMO_PASSWORD = "CrestOps-Demo-2026"
USERS = [
    {"user_id": "u-owner", "name": "Muiz", "role": "proprietor", "email": "muiz@spatialcrestco.com",
     "password": "muiz@spatialcrestco.com", "must_change_password": True},
    {"user_id": "u-sup", "name": "Tunde Bakare", "role": "supervisor", "email": "supervisor@crestops.demo", "password": DEMO_PASSWORD},
    {"user_id": "u-op", "name": "Crest Specialist", "role": "operator", "email": "operator@crestops.demo", "password": DEMO_PASSWORD},
    {"user_id": "u-tech", "name": "Kemi Adeyemi", "role": "technician", "email": "technician@crestops.demo", "password": DEMO_PASSWORD},
    {"user_id": "u-tech2", "name": "Ibrahim Musa", "role": "technician", "email": "ibrahim@crestops.demo", "password": DEMO_PASSWORD},
]

FACILITY = {
    "facility_id": "fac-crestfield",
    "name": "Crestfield Solar Park",
    "kind": "Utility-scale solar + storage",
    "location_label": "Fictional site · Lagos State",
    "capacity": "1.2 MWp · 1.0 MWac · 1 MWh BESS",
    "synthetic": True,
    "lon_lat": (3.98, 6.58),
}

ZONES = [
    ("z-pv-a", "PV Field — Block A"),
    ("z-pv-b", "PV Field — Block B"),
    ("z-pv-c", "PV Field — Block C"),
    ("z-pv-d", "PV Field — Block D"),
    ("z-inv", "Inverter Stations"),
    ("z-bess", "Battery Storage Yard"),
    ("z-sub", "Substation"),
    ("z-bop", "Balance of Plant"),
    ("z-met", "Weather Station"),
]

MODEL_ID = "mdl-crestfield-solar"
REVISION_ID = "rev-r0"


def _dt(s: str) -> datetime:
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


ASSETS: list[dict[str, Any]] = [
    dict(asset_id="SOL-INV-001", tag="SOL-INV-001", name="Central inverter 1", asset_type="Solar inverter", zone_id="z-inv", criticality="high", global_id=GID["INV1"], external_id="SCADA:INV01", manufacturer="Demo Power Systems", model_number="CPS-520", commissioned_at=_dt("2025-03-14T09:00:00Z")),
    dict(asset_id="SOL-INV-002", tag="SOL-INV-002", name="Central inverter 2", asset_type="Solar inverter", zone_id="z-inv", criticality="high", global_id=GID["INV2"], external_id="SCADA:INV02", manufacturer="Demo Power Systems", model_number="CPS-520", commissioned_at=_dt("2025-03-14T09:00:00Z")),
    *[
        dict(asset_id=f"PV-BLK-{b}", tag=f"PV-BLK-{b}", name=f"PV array block {b}", asset_type="PV array block", zone_id=f"z-pv-{b.lower()}", criticality="medium", global_id=GID[f"PV{b}"], external_id=f"SCADA:CMB-{b}")
        for b in "ABCD"
    ],
    dict(asset_id="BESS-001", tag="BESS-001", name="Battery energy storage system", asset_type="Battery storage", zone_id="z-bess", criticality="high", global_id=GID["BESS"], external_id="BMS:BESS01", manufacturer="Demo Storage Co.", model_number="BX-1000", commissioned_at=_dt("2025-04-02T09:00:00Z")),
    dict(asset_id="TX-001", tag="TX-001", name="Main step-up transformer", asset_type="Power transformer", zone_id="z-sub", criticality="high", global_id=GID["TX"], external_id="CMMS:TX-001", manufacturer="Demo Transformers", model_number="ONAN 1.25 MVA", commissioned_at=_dt("2025-02-20T09:00:00Z")),
    dict(asset_id="SWG-001", tag="SWG-001", name="33 kV switchgear", asset_type="Switchgear", zone_id="z-sub", criticality="high", global_id=GID["SWG"], external_id="CMMS:SWG-001"),
    dict(asset_id="WS-001", tag="WS-001", name="Weather station", asset_type="Weather station", zone_id="z-met", criticality="low", global_id=GID["WS"], external_id="MET:WS01"),
]


def _ch(asset_id: str, key: str, label: str, unit: str, decimals: int, rng: tuple[float, float], **extra: Any) -> dict[str, Any]:
    return dict(
        channel_id=f"{asset_id}.{key}", asset_id=asset_id, key=key, label=label, unit=unit, decimals=decimals,
        range_min=rng[0], range_max=rng[1], expected_interval_s=extra.pop("expected_interval_s", 2),
        source_id=f"sim:{asset_id.lower()}", warn_high=extra.get("warn_high"), alarm_high=extra.get("alarm_high"),
        warn_low=extra.get("warn_low"),
    )


CHANNELS: list[dict[str, Any]] = [
    _ch("SOL-INV-001", "ac_power", "AC power", "kW", 0, (0, 560), warn_low=250),
    _ch("SOL-INV-001", "temperature", "Cabinet temperature", "°C", 1, (0, 100), warn_high=65, alarm_high=70),
    _ch("SOL-INV-001", "efficiency", "Conversion efficiency", "%", 1, (80, 100)),
    _ch("SOL-INV-002", "ac_power", "AC power", "kW", 0, (0, 560), warn_low=250),
    _ch("SOL-INV-002", "temperature", "Cabinet temperature", "°C", 1, (0, 100), warn_high=65, alarm_high=70),
    _ch("SOL-INV-002", "efficiency", "Conversion efficiency", "%", 1, (80, 100)),
    *[
        c
        for b in "ABCD"
        for c in (
            _ch(f"PV-BLK-{b}", "dc_power", "DC output", "kW", 0, (0, 300)),
            _ch(f"PV-BLK-{b}", "module_temp", "Module temperature", "°C", 1, (0, 90), warn_high=70),
        )
    ],
    _ch("BESS-001", "soc", "State of charge", "%", 1, (0, 100), warn_low=15),
    _ch("BESS-001", "power", "Charge power", "kW", 0, (-500, 500)),
    _ch("BESS-001", "temperature", "Rack temperature", "°C", 1, (0, 60), warn_high=38, alarm_high=45),
    _ch("TX-001", "load", "Load", "%", 1, (0, 120), warn_high=90, alarm_high=105),
    _ch("TX-001", "oil_temp", "Top-oil temperature", "°C", 1, (0, 120), warn_high=80, alarm_high=90),
    _ch("WS-001", "irradiance", "Irradiance (POA)", "W/m²", 0, (0, 1300), expected_interval_s=5),
    _ch("WS-001", "ambient_temp", "Ambient temperature", "°C", 1, (-10, 55), expected_interval_s=5),
    _ch("WS-001", "wind_speed", "Wind speed", "m/s", 1, (0, 40), expected_interval_s=5),
]

_INV_PSETS = lambda feeds: {  # noqa: E731
    "Pset_ManufacturerTypeInformation": {"Manufacturer": "Demo Power Systems", "ModelLabel": "CPS-520", "ModelReference": "CPS-520-IP54"},
    "Pset_TransformerTypeCommon": {"PrimaryVoltage": "1000 V DC", "SecondaryVoltage": "400 V AC", "MaximumApparentPower": "520 kVA"},
    "CrestOps_Operational": {"CoolingType": "Forced air", "IPRating": "IP54", "Feeds": feeds},
}

ELEMENTS: list[dict[str, Any]] = [
    dict(global_id=GID["INV1"], ifc_class="IfcTransformer", predefined_type="INVERTER", name="INV-01 Central Inverter", category="asset", zone_id="z-inv", properties=_INV_PSETS("PV-BLK-A, PV-BLK-C")),
    dict(global_id=GID["INV2"], ifc_class="IfcTransformer", predefined_type="INVERTER", name="INV-02 Central Inverter", category="asset", zone_id="z-inv", properties=_INV_PSETS("PV-BLK-B, PV-BLK-D")),
    *[
        dict(
            global_id=GID[f"PV{b}"], ifc_class="IfcElementAssembly", predefined_type="USERDEFINED", name=f"PV Array Block {b}", category="asset", zone_id=f"z-pv-{b.lower()}",
            properties={
                "Pset_ElementAssemblyCommon": {"AssemblyPlace": "SITE", "ObjectType": "PV array block"},
                "CrestOps_PV": {"Modules": 504, "ModuleRating": "550 Wp", "Strings": 18, "TiltAngle": "15°", "Azimuth": "180°", "DCCapacity": "277 kWp"},
            },
        )
        for b in "ABCD"
    ],
    dict(global_id=GID["BESS"], ifc_class="IfcElectricFlowStorageDevice", predefined_type="BATTERY", name="BESS Container Pair", category="asset", zone_id="z-bess", properties={
        "Pset_ElectricFlowStorageDeviceTypeCommon": {"NominalSupplyVoltage": "1200 V DC", "Capacity": "1000 kWh", "PowerRating": "500 kW"},
        "Pset_ManufacturerTypeInformation": {"Manufacturer": "Demo Storage Co.", "ModelLabel": "BX-1000"},
        "CrestOps_Operational": {"Chemistry": "LFP", "HVAC": "2 × split units", "FireSuppression": "Aerosol"},
    }),
    dict(global_id=GID["TX"], ifc_class="IfcTransformer", predefined_type="VOLTAGE", name="TX-01 Step-up Transformer", category="asset", zone_id="z-sub", properties={
        "Pset_TransformerTypeCommon": {"PrimaryVoltage": "400 V", "SecondaryVoltage": "33 kV", "MaximumApparentPower": "1250 kVA", "CoolingType": "ONAN"},
        "Pset_ManufacturerTypeInformation": {"Manufacturer": "Demo Transformers", "ModelLabel": "ONAN 1.25 MVA"},
    }),
    dict(global_id=GID["SWG"], ifc_class="IfcSwitchingDevice", predefined_type="SWITCHDISCONNECTOR", name="SWG-01 33 kV Switchgear", category="asset", zone_id="z-sub", properties={
        "Pset_SwitchingDeviceTypeCommon": {"NumberOfGangs": 3, "NominalVoltage": "33 kV", "RatedCurrent": "630 A"},
        "CrestOps_Operational": {"Telemetry": "None — inspection-based", "InspectionInterval": "Quarterly"},
    }),
    dict(global_id=GID["WS"], ifc_class="IfcElementAssembly", predefined_type="USERDEFINED", name="Weather Station Mast", category="asset", zone_id="z-met", properties={
        "CrestOps_Met": {"Sensors": "Pyranometer, anemometer, ambient temp", "MastHeight": "6 m", "Logger": "MET-LOG-01"},
    }),
    dict(global_id=GID["CTRL"], ifc_class="IfcBuilding", predefined_type=None, name="Control Building", category="spatial", zone_id="z-bop", properties={
        "Pset_BuildingCommon": {"NumberOfStoreys": 1, "GrossPlannedArea": "96 m²", "OccupancyType": "Control / O&M"},
    }),
    dict(global_id=GID["ROAD"], ifc_class="IfcCivilElement", predefined_type=None, name="Internal Access Road", category="representation", zone_id="z-bop", properties={
        "CrestOps_Civil": {"Surface": "Laterite / gravel", "Width": "5 m"},
    }),
    dict(global_id=GID["FENCE"], ifc_class="IfcRailing", predefined_type="USERDEFINED", name="Perimeter Security Fence", category="representation", zone_id="z-bop", properties={
        "CrestOps_Civil": {"Height": "2.4 m", "Type": "Palisade"},
    }),
]


def seed_records(now: datetime) -> dict[str, Any]:
    h = timedelta(hours=1)
    d = timedelta(days=1)

    reports = [
        dict(
            report_id="RPT-2041", client_report_id="seed-1", asset_id="PV-BLK-C", zone_id="z-pv-c", type="inspection", severity="medium",
            title="Heavy soiling on rows 3–5",
            description="Harmattan dust build-up visible across rows 3–5. Estimated 8–10% output loss on affected strings. Recommend wet clean.",
            observed_at=now - 6 * d - 3 * h, received_at=now - 6 * d - 3 * h + timedelta(seconds=40), reporter="Kemi Adeyemi", reporter_role="technician",
            status="resolved", attachments=[], correlation_id="COR-1041",
            reviews=[dict(review_id="rv-1", reviewer="Tunde Bakare", reviewer_role="supervisor", decision="verified", comment="Confirmed against block C output trend. Raise cleaning WO.", decided_at=now - 6 * d - h)],
        ),
        dict(
            report_id="RPT-2047", client_report_id="seed-2", asset_id="TX-001", zone_id="z-sub", type="observation", severity="low",
            title="Possible oil weep at drain valve",
            description="Small dark stain below the drain valve on the HV side. Not dripping at time of observation. Could be old residue.",
            observed_at=now - 20 * h, received_at=now - 20 * h + timedelta(seconds=25), reporter="Crest Specialist", reporter_role="operator",
            status="submitted", attachments=[], correlation_id="COR-2047", reviews=[],
        ),
    ]

    work_orders = [
        dict(
            work_order_id="wo-1041", number="WO-1041", asset_id="PV-BLK-C", title="Wet clean PV block C rows 3–5",
            scope="Wet clean rows 3–5 using demineralised water. Record before/after string currents.",
            priority="medium", assignee="Ibrahim Musa", due_date=now - 5 * d, status="closed", created_at=now - 6 * d - h + timedelta(minutes=1),
            created_by="Tunde Bakare", source_report_id="RPT-2041", correlation_id="COR-1041",
            completion=dict(action_taken="Cleaned rows 3–5 (126 modules). String currents restored to within 2% of block average.", parts_used="—", labour_hours=5.5, result="resolved", completed_by="Ibrahim Musa", completed_at=(now - 5 * d - 2 * h).isoformat(), attachments=[]),
        ),
        dict(
            work_order_id="wo-1042", number="WO-1042", asset_id="TX-001", title="Quarterly transformer inspection",
            scope="Visual inspection, oil level and temperature gauge check, silica gel breather condition, bushing condition.",
            priority="low", assignee="Kemi Adeyemi", due_date=now + 3 * d, status="assigned", created_at=now - 2 * d, created_by="Tunde Bakare",
            correlation_id="COR-1042", completion=None,
        ),
    ]

    alerts = [
        dict(
            alert_id="ALT-3007", asset_id="BESS-001", channel_id="BESS-001.temperature", severity="warning", rule="Rack temperature ≥ 38 °C",
            message="Rack temperature high", trigger_value=38.6, threshold=38, unit="°C", event_time=now - 3 * d - 4 * h, status="resolved",
            acknowledged_by="Crest Specialist", acknowledged_at=now - 3 * d - 4 * h + timedelta(minutes=6), ack_comment="HVAC unit 2 cycling — monitoring.",
            resolved_by="Tunde Bakare", resolved_at=now - 3 * d - 2 * h, correlation_id="COR-3007",
        ),
    ]

    def ev(asset_id, event_type, source_type, actor, t, summary, detail=None, status=None, correlation_id=None, ref=None):
        return dict(
            asset_id=asset_id, event_type=event_type, source_type=source_type, actor=actor, event_time=t,
            received_at=t + (timedelta(seconds=30) if source_type == "human" else timedelta(milliseconds=400)),
            summary=summary, detail=detail, status=status, correlation_id=correlation_id,
            ref_kind=ref[0] if ref else None, ref_id=ref[1] if ref else None,
        )

    events = [
        ev("PV-BLK-C", "inspection_recorded", "human", "Kemi Adeyemi", now - 6 * d - 3 * h, "Inspection: heavy soiling on rows 3–5", "RPT-2041 · severity medium", "submitted", "COR-1041", ("report", "RPT-2041")),
        ev("PV-BLK-C", "report_reviewed", "human", "Tunde Bakare", now - 6 * d - h, "Report verified by supervisor", "Confirmed against block C output trend.", "verified", "COR-1041", ("report", "RPT-2041")),
        ev("PV-BLK-C", "work_order_created", "human", "Tunde Bakare", now - 6 * d - h + timedelta(minutes=1), "WO-1041 created — wet clean rows 3–5", "Assigned to Ibrahim Musa", "assigned", "COR-1041", ("work_order", "wo-1041")),
        ev("PV-BLK-C", "work_order_completed", "human", "Ibrahim Musa", now - 5 * d - 2 * h, "WO-1041 completed — 126 modules cleaned", "Result: resolved · 5.5 h labour", "completed", "COR-1041", ("work_order", "wo-1041")),
        ev("PV-BLK-C", "work_order_closed", "human", "Tunde Bakare", now - 5 * d - h, "WO-1041 closed", None, "closed", "COR-1041", ("work_order", "wo-1041")),
        ev("BESS-001", "alert_raised", "system", "Rule engine", now - 3 * d - 4 * h, "Warning: rack temperature 38.6 °C ≥ 38 °C", "Source: BMS:BESS01 · channel temperature", "open", "COR-3007", ("alert", "ALT-3007")),
        ev("BESS-001", "alert_acknowledged", "human", "Crest Specialist", now - 3 * d - 4 * h + timedelta(minutes=6), "Alert acknowledged", "HVAC unit 2 cycling — monitoring.", "acknowledged", "COR-3007", ("alert", "ALT-3007")),
        ev("BESS-001", "alert_resolved", "human", "Tunde Bakare", now - 3 * d - 2 * h, "Alert resolved — temperature back in band", None, "resolved", "COR-3007", ("alert", "ALT-3007")),
        ev("TX-001", "work_order_created", "human", "Tunde Bakare", now - 2 * d, "WO-1042 created — quarterly inspection", "Assigned to Kemi Adeyemi", "assigned", "COR-1042", ("work_order", "wo-1042")),
        ev("TX-001", "report_submitted", "human", "Crest Specialist", now - 20 * h, "Observation: possible oil weep at drain valve", "RPT-2047 · severity low · awaiting review", "submitted", "COR-2047", ("report", "RPT-2047")),
        ev(None, "model_published", "system", "Tunde Bakare", now - 6 * d, "Model R0 published (placeholder geometry)", "IFC4 · 13 elements · 10 managed assets", "ready"),
    ]

    return dict(reports=reports, work_orders=work_orders, alerts=alerts, events=events, counters={"report": 2048, "work_order": 1043, "alert": 3008})


def now_utc() -> datetime:
    return datetime.now(UTC)
