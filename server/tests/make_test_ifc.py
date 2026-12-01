"""Builds a small IFC4 test plant for pipeline/viewer tests.

Equipment reuses the seeded GlobalIds (so it auto-maps to SOL-INV-001/002, TX-001, BESS-001);
a building and a pump are new, unmanaged elements. Geometry is simple extruded boxes.

Run: .venv\\Scripts\\python tests\\make_test_ifc.py <out.ifc>
"""

import sys

import ifcopenshell
import ifcopenshell.api.aggregate
import ifcopenshell.api.context
import ifcopenshell.api.geometry
import ifcopenshell.api.project
import ifcopenshell.api.pset
import ifcopenshell.api.root
import ifcopenshell.api.spatial
import ifcopenshell.api.unit
import numpy as np

out = sys.argv[1] if len(sys.argv) > 1 else "test-model.ifc"
f = ifcopenshell.api.project.create_file(version="IFC4")
project = ifcopenshell.api.root.create_entity(f, ifc_class="IfcProject", name="CrestOps test plant")
ifcopenshell.api.unit.assign_unit(f)
model = ifcopenshell.api.context.add_context(f, context_type="Model")
body = ifcopenshell.api.context.add_context(f, context_type="Model", context_identifier="Body", target_view="MODEL_VIEW", parent=model)
site = ifcopenshell.api.root.create_entity(f, ifc_class="IfcSite", name="Test site")
ifcopenshell.api.aggregate.assign_object(f, relating_object=project, products=[site])


def box(ifc_class: str, name: str, x: float, y: float, size: tuple[float, float, float], gid: str | None = None, ptype: str | None = None):
    el = ifcopenshell.api.root.create_entity(f, ifc_class=ifc_class, name=name, predefined_type=ptype)
    if gid:
        el.GlobalId = gid
    ifcopenshell.api.spatial.assign_container(f, relating_structure=site, products=[el])
    length, depth, height = size
    rep = ifcopenshell.api.geometry.add_wall_representation(f, context=body, length=length, height=height, thickness=depth)
    ifcopenshell.api.geometry.assign_representation(f, product=el, representation=rep)
    m = np.eye(4)
    m[0][3], m[1][3] = x, y  # IFC is Z-up; plan position in X/Y
    ifcopenshell.api.geometry.edit_object_placement(f, product=el, matrix=m)
    return el


box("IfcTransformer", "INV-01 Central Inverter", 0, 0, (5, 2, 2.6), "3vB2YO$MX4xv5uCqZZG05x", "INVERTER")
box("IfcTransformer", "INV-02 Central Inverter", 12, 0, (5, 2, 2.6), "1hqIFTRjfV6AWq_bMtnZwI", "INVERTER")
box("IfcTransformer", "TX-01 Step-up Transformer", 30, -4, (3.6, 2.8, 3.4), "2Bv9nQ4xZ6tLp0sD8fHkWe", "VOLTAGE")
box("IfcElectricFlowStorageDevice", "BESS Container", 30, 10, (12, 2.5, 2.6), "0Gh5kT2uY8nWq1zR3vJmLc", "BATTERY")
box("IfcBuildingElementProxy", "Control building shell", 6, 16, (14, 9, 4.2))
pump = box("IfcPump", "Cooling water pump", 20, 4, (1.2, 0.8, 1), ptype="CIRCULATOR")
pset = ifcopenshell.api.pset.add_pset(f, product=pump, name="Pset_PumpTypeCommon")
ifcopenshell.api.pset.edit_pset(f, pset=pset, properties={"NominalRotationSpeed": 1450.0})
f.write(out)
print(out)
