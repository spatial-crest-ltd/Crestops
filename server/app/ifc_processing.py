"""Server-side IFC ingestion (brief §5.3): validate, extract identity + properties, optional GLB.

Runs in a worker thread after upload. The source file is retained; processing results are stored
per revision without touching existing assets (mapping is by GlobalId).
"""

import hashlib
import logging
import multiprocessing
from pathlib import Path
from typing import Any

import ifcopenshell
import ifcopenshell.util.element as uel
from sqlalchemy import select

from . import models as m
from . import services
from .db import session_scope

log = logging.getLogger("crestops.ifc")

SPATIAL = ("IfcSpatialElement", "IfcSpatialStructureElement")
REPRESENTATION_ONLY = ("IfcAnnotation", "IfcGrid", "IfcVirtualElement", "IfcOpeningElement")
SYSTEM = ("IfcSystem",)


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return f"sha256:{h.hexdigest()}"


def _category(el: Any) -> str:
    if any(el.is_a(c) for c in SPATIAL):
        return "spatial"
    if any(el.is_a(c) for c in REPRESENTATION_ONLY):
        return "representation"
    if any(el.is_a(c) for c in SYSTEM):
        return "system"
    # Physical elements are candidates; an authorised user decides which become managed assets.
    return "component"


def _clean(value: Any) -> str | int | float | bool:
    if isinstance(value, (int, float, bool, str)):
        return value
    return str(value)


def _properties(el: Any) -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    try:
        for pset, props in uel.get_psets(el).items():
            out[pset] = {k: _clean(v) for k, v in props.items() if k != "id" and v is not None}
    except Exception:  # malformed psets should not sink the whole import
        log.exception("pset extraction failed for %s", getattr(el, "GlobalId", "?"))
    return out


def _try_glb(ifc_path: Path, glb_path: Path) -> str | None:
    """Generate browser geometry with IfcOpenShell's glTF serializer. Returns an issue string on failure."""
    try:
        import gc

        import ifcopenshell.geom

        # IfcOpenShell 0.9: one settings object covers geometry and serializer options.
        settings = ifcopenshell.geom.settings()
        settings.set("use-world-coords", True)
        settings.set("use-element-guids", True)  # glTF node names = GlobalIds → viewer selection mapping
        settings.set("weld-vertices", True)
        f = ifcopenshell.open(str(ifc_path))
        serializer = ifcopenshell.geom.serializers.gltf(str(glb_path), settings)
        serializer.setFile(f)
        serializer.setUnitNameAndMagnitude("METER", 1.0)
        serializer.writeHeader()
        it = ifcopenshell.geom.iterator(settings, f, multiprocessing.cpu_count())
        if it.initialize():
            while True:
                serializer.write(it.get())
                if not it.next():
                    break
        serializer.finalize()
        # The GLB is only flushed to disk when the native serializer is destroyed.
        del serializer
        gc.collect()
        if not glb_path.exists() or glb_path.stat().st_size == 0:
            return "Geometry generation produced no output; identity and properties imported."
        return None
    except Exception as exc:  # geometry is optional — identity and properties still import
        log.exception("GLB generation failed")
        return f"Geometry generation failed ({type(exc).__name__}); identity and properties imported."


def process_revision(revision_id: str) -> None:
    with session_scope() as db:
        rev = db.get(m.ModelRevision, revision_id)
        if rev is None or rev.file_path is None:
            return
        path = Path(rev.file_path)

    issues: list[str] = []
    try:
        f = ifcopenshell.open(str(path))
    except Exception as exc:
        with session_scope() as db:
            rev = db.get(m.ModelRevision, revision_id)
            rev.status = "failed"
            rev.issues = [f"Could not parse IFC file: {exc}"]
        services.notify("models")
        return

    schema = f.schema
    if schema not in ("IFC4", "IFC4X3", "IFC4X3_ADD2"):
        issues.append(f"Schema {schema} is outside the IFC4 / IFC4.3 baseline; imported best-effort.")

    elements = []
    seen: set[str] = set()
    for el in f.by_type("IfcProduct"):
        gid = el.GlobalId
        if gid in seen:
            issues.append(f"Duplicate GlobalId {gid} — second occurrence skipped.")
            continue
        seen.add(gid)
        if el.is_a("IfcOpeningElement"):
            continue
        elements.append(dict(
            global_id=gid,
            ifc_class=el.is_a(),
            predefined_type=getattr(el, "PredefinedType", None) or None,
            name=el.Name or el.is_a(),
            category=_category(el),
            properties=_properties(el),
        ))
    missing_names = sum(1 for e in elements if e["name"] == e["ifc_class"])
    if missing_names:
        issues.append(f"{missing_names} element(s) have no Name.")

    glb_path = path.with_suffix(".glb")
    geo_issue = _try_glb(path, glb_path)
    if geo_issue:
        issues.append(geo_issue)

    with session_scope() as db:
        rev = db.get(m.ModelRevision, revision_id)
        known = {a.global_id: a for a in db.scalars(select(m.Asset))}
        mapped = 0
        for e in elements:
            asset = known.get(e["global_id"])
            if asset:
                e["category"] = "asset"
                e["zone_id"] = asset.zone_id
                mapped += 1
            db.add(m.IfcElement(revision_id=revision_id, **e))
        rev.schema = schema
        rev.element_count = len(elements)
        rev.geometry_path = str(glb_path) if geo_issue is None and glb_path.exists() else None
        rev.status = "ready"
        issues.insert(0, f"{len(elements)} elements extracted · {mapped} matched existing assets by GlobalId.")
        rev.issues = issues
        services.add_event(
            db, asset_id=None, event_type="model_published", source_type="system", actor="IFC pipeline",
            summary=f"Model {rev.revision} processed", detail=f"{schema} · {len(elements)} elements · {mapped} mapped",
            status="ready",
        )
    services.notify("models")
    log.info("processed %s: %d elements, %d mapped", revision_id, len(elements), mapped)
