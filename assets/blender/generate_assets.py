"""
GULLY RUSH — Upgraded Semi-Realistic Blender 5.2 GLB Asset Generator
Generates richly detailed, beveled, smooth-shaded PBR GLTF/GLB vehicles and props.
Exports to /assets/models/ and mirrors to /client/public/models/.
Run: blender --background --python assets/blender/generate_assets.py
"""
import math
import os
import shutil
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(PROJECT_ROOT, "assets", "models")
PUBLIC_DIR = os.path.join(PROJECT_ROOT, "client", "public", "models")

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(PUBLIC_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def smooth(obj):
    if obj.type == "MESH" and obj.data.polygons:
        for p in obj.data.polygons:
            p.use_smooth = True


def make_mat(name, rgba, roughness=0.42, metallic=0.05, clearcoat=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if clearcoat > 0 and "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = clearcoat
        bsdf.inputs["Coat Roughness"].default_value = 0.08
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = emission
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def assign_mat(obj, mat):
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def add_box(name, loc, scale, rot=(0, 0, 0), mat=None, bevel=0.0, segs=3):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = segs
        bpy.ops.object.modifier_apply(modifier="Bevel")
        smooth(obj)
    if mat:
        assign_mat(obj, mat)
    return obj


def add_cyl(name, loc, radius, depth, rot=(0, 0, 0), verts=24, mat=None, bevel=0.0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier="Bevel")
    smooth(obj)
    if mat:
        assign_mat(obj, mat)
    return obj


def add_torus(name, loc, major_r, minor_r, rot=(0, 0, 0), major_seg=28, minor_seg=14, mat=None):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r,
        minor_radius=minor_r,
        major_segments=major_seg,
        minor_segments=minor_seg,
        location=loc,
        rotation=rot,
    )
    obj = bpy.context.active_object
    obj.name = name
    smooth(obj)
    if mat:
        assign_mat(obj, mat)
    return obj


def add_sphere(name, loc, scale, segs=22, rings=14, mat=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    smooth(obj)
    if mat:
        assign_mat(obj, mat)
    return obj


def add_cone(name, loc, r1, r2, depth, rot=(0, 0, 0), verts=20, mat=None):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    smooth(obj)
    if mat:
        assign_mat(obj, mat)
    return obj


def export_glb(filename):
    out_path = os.path.join(OUT_DIR, filename)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )
    shutil.copy2(out_path, os.path.join(PUBLIC_DIR, filename))
    print(f"[EXPORTED] {filename} ({os.path.getsize(out_path)} bytes)")


def build_detailed_wheel(prefix, x, y, z, outer_r, tube_r, tire_mat, rim_mat, rotor_mat):
    # Realistic rounded torus tire
    add_torus(f"{prefix}_tire", (x, y, z), outer_r - tube_r, tube_r, rot=(0, math.pi / 2, 0), mat=tire_mat)
    # Alloy hub + brake disc + 5 spokes
    add_cyl(f"{prefix}_hub", (x, y, z), outer_r * 0.24, tube_r * 1.4, rot=(0, math.pi / 2, 0), verts=16, mat=rim_mat)
    add_torus(f"{prefix}_rim_ring", (x, y, z), outer_r * 0.56, tube_r * 0.28, rot=(0, math.pi / 2, 0), major_seg=22, minor_seg=8, mat=rim_mat)
    add_cyl(f"{prefix}_disc", (x + 0.055, y, z), outer_r * 0.36, 0.015, rot=(0, math.pi / 2, 0), verts=20, mat=rotor_mat)
    for i in range(5):
        ang = (i / 5.0) * math.pi * 2
        sy = y + math.sin(ang) * outer_r * 0.31
        sz = z + math.cos(ang) * outer_r * 0.31
        add_box(f"{prefix}_spoke_{i}", (x, sy, sz), (0.032, outer_r * 0.52, 0.026), rot=(-ang, 0, 0), mat=rim_mat, bevel=0.005, segs=1)


def build_scooter_classic():
    clear_scene()
    paint = make_mat("BodyPaint", (0.06, 0.62, 0.88, 1.0), roughness=0.22, metallic=0.38, clearcoat=1.0)
    cream = make_mat("AccentTrim", (0.96, 0.92, 0.82, 1.0), roughness=0.34, metallic=0.08, clearcoat=0.4)
    rubber = make_mat("Rubber", (0.07, 0.07, 0.08, 1.0), roughness=0.88)
    chrome = make_mat("Chrome", (0.9, 0.92, 0.95, 1.0), roughness=0.12, metallic=0.96)
    steel = make_mat("Steel", (0.48, 0.51, 0.56, 1.0), roughness=0.35, metallic=0.82)
    seat_mat = make_mat("SeatLeather", (0.24, 0.12, 0.06, 1.0), roughness=0.58)
    glass = make_mat("InstrumentGlass", (0.14, 0.22, 0.28, 1.0), roughness=0.06, metallic=0.5)
    headlight_mat = make_mat("Headlight", (1.0, 0.96, 0.82, 1.0), roughness=0.1, emission=(1.0, 0.94, 0.72, 1.0), emission_strength=3.0)
    taillight_mat = make_mat("Taillight", (0.92, 0.06, 0.08, 1.0), roughness=0.16, emission=(1.0, 0.08, 0.1, 1.0), emission_strength=2.2)
    blinker_mat = make_mat("BlinkerAmber", (1.0, 0.56, 0.05, 1.0), roughness=0.22, emission=(1.0, 0.5, 0.0, 1.0), emission_strength=0.9)

    # Note: Blender -Y becomes glTF +Z (forward)
    build_detailed_wheel("fw", 0, -0.72, 0.265, 0.265, 0.075, rubber, chrome, steel)
    build_detailed_wheel("rw", 0, 0.65, 0.265, 0.265, 0.082, rubber, chrome, steel)

    # Telescopic front fork tubes + curved fender
    for sx in (-0.11, 0.11):
        add_cyl(f"fork_{sx}", (sx, -0.58, 0.52), 0.028, 0.56, rot=(0.28, 0, 0), verts=14, mat=chrome)
    add_sphere("front_fender", (0, -0.71, 0.44), (0.145, 0.30, 0.18), mat=paint)
    add_box("fender_crest", (0, -0.78, 0.58), (0.035, 0.24, 0.07), rot=(0.35, 0, 0), mat=chrome, bevel=0.01)

    # Floorboard + rubber mats + frame underbelly
    add_box("floor_base", (0, -0.05, 0.25), (0.52, 0.94, 0.07), mat=paint, bevel=0.025)
    add_box("floor_mat", (0, -0.05, 0.29), (0.46, 0.84, 0.035), mat=rubber, bevel=0.012)
    for rx in (-0.14, 0.0, 0.14):
        add_box(f"mat_rib_{rx}", (rx, -0.05, 0.312), (0.025, 0.72, 0.015), mat=steel)

    # Sculpted curved retro leg-shield apron with chrome beading
    add_box("front_apron", (0, -0.45, 0.69), (0.56, 0.22, 0.82), rot=(0.24, 0, 0), mat=paint, bevel=0.095, segs=4)
    add_box("apron_lip", (0, -0.44, 0.69), (0.58, 0.24, 0.83), rot=(0.24, 0, 0), mat=chrome, bevel=0.095, segs=2)
    add_box("apron_inner", (0, -0.34, 0.68), (0.48, 0.14, 0.72), rot=(0.24, 0, 0), mat=cream, bevel=0.05)
    add_box("horn_grille", (0, -0.58, 0.72), (0.17, 0.045, 0.28), rot=(0.24, 0, 0), mat=chrome, bevel=0.015)
    add_box("front_bumper", (0, -0.60, 0.42), (0.60, 0.05, 0.045), mat=chrome, bevel=0.015)

    # Rear bulbous retro side engine cowls + intake slats
    add_sphere("cowl_l", (-0.21, 0.56, 0.52), (0.17, 0.48, 0.265), mat=paint)
    add_sphere("cowl_r", (0.21, 0.56, 0.52), (0.17, 0.48, 0.265), mat=paint)
    add_box("rear_chassis", (0, 0.54, 0.52), (0.40, 0.76, 0.36), mat=paint, bevel=0.09)
    add_box("cowl_trim_l", (-0.34, 0.54, 0.55), (0.04, 0.58, 0.06), mat=chrome, bevel=0.01)
    add_box("cowl_trim_r", (0.34, 0.54, 0.55), (0.04, 0.58, 0.06), mat=chrome, bevel=0.01)
    for k in range(3):
        add_box(f"vent_r_{k}", (0.36, 0.44 + k * 0.09, 0.44), (0.02, 0.04, 0.11), rot=(0.3, 0, 0), mat=steel)

    # Contoured stitched dual seat + chrome passenger grab rail
    add_box("seat_rider", (0, 0.36, 0.76), (0.36, 0.42, 0.14), mat=seat_mat, bevel=0.06)
    add_box("seat_pillion", (0, 0.68, 0.80), (0.34, 0.30, 0.14), mat=seat_mat, bevel=0.05)
    add_cyl("grab_l", (-0.20, 0.88, 0.82), 0.018, 0.32, rot=(math.pi / 2, 0, 0), mat=chrome)
    add_cyl("grab_r", (0.20, 0.88, 0.82), 0.018, 0.32, rot=(math.pi / 2, 0, 0), mat=chrome)
    add_cyl("grab_back", (0, 1.03, 0.82), 0.018, 0.42, rot=(0, math.pi / 2, 0), mat=chrome)

    # Rear cargo rack
    add_box("rack_base", (0, 0.96, 0.74), (0.38, 0.28, 0.032), mat=chrome, bevel=0.01)
    add_box("rack_plate", (0, 0.97, 0.40), (0.24, 0.02, 0.12), mat=cream, bevel=0.005)

    # Steering column, retro headlamp nacelle, speedometer, levers & mirrors
    add_cyl("stem", (0, -0.43, 0.90), 0.058, 0.56, rot=(0.22, 0, 0), mat=paint)
    add_box("head_cowl", (0, -0.46, 1.13), (0.34, 0.25, 0.19), mat=paint, bevel=0.06)
    add_cyl("speedo_ring", (0, -0.37, 1.23), 0.072, 0.03, rot=(0.4, 0, 0), mat=chrome)
    add_cyl("speedo_dial", (0, -0.37, 1.245), 0.06, 0.015, rot=(0.4, 0, 0), mat=glass)
    add_cyl("headlamp_bezel", (0, -0.59, 1.13), 0.105, 0.07, rot=(math.pi / 2, 0, 0), mat=chrome)
    add_cyl("headlamp_lens", (0, -0.625, 1.13), 0.088, 0.028, rot=(math.pi / 2, 0, 0), mat=headlight_mat)
    add_cyl("handlebar", (0, -0.40, 1.12), 0.024, 0.80, rot=(0, math.pi / 2, 0), mat=chrome)
    for sx in (-1, 1):
        add_cyl(f"grip_{sx}", (sx * 0.37, -0.40, 1.12), 0.036, 0.15, rot=(0, math.pi / 2, 0), mat=rubber)
        add_box(f"lever_{sx}", (sx * 0.33, -0.45, 1.11), (0.14, 0.018, 0.018), rot=(0, 0, sx * 0.12), mat=chrome)
        add_cyl(f"mirror_stalk_{sx}", (sx * 0.30, -0.40, 1.25), 0.012, 0.25, rot=(0, sx * 0.22, 0), mat=chrome)
        add_cyl(f"mirror_head_{sx}", (sx * 0.35, -0.40, 1.38), 0.072, 0.026, rot=(math.pi / 2, 0, 0), mat=chrome)
        # Blinkers front & rear
        add_sphere(f"fblink_{sx}", (sx * 0.23, -0.58, 0.86), (0.045, 0.035, 0.045), mat=blinker_mat)
        add_sphere(f"rblink_{sx}", (sx * 0.22, 0.94, 0.56), (0.045, 0.035, 0.045), mat=blinker_mat)

    # Taillight + exhaust with perforated chrome heat shield + center kickstand
    add_box("taillight", (0, 0.96, 0.56), (0.20, 0.06, 0.09), mat=taillight_mat, bevel=0.018)
    add_cyl("exhaust", (0.29, 0.65, 0.27), 0.052, 0.66, rot=(math.pi / 2 - 0.12, 0, 0), mat=steel)
    add_cyl("heat_shield", (0.315, 0.65, 0.28), 0.056, 0.42, rot=(math.pi / 2 - 0.12, 0, 0), mat=chrome)
    add_cyl("kickstand", (-0.23, 0.08, 0.16), 0.016, 0.28, rot=(0.45, 0.4, 0), mat=steel)

    export_glb("scooter_classic.glb")


def build_scooter_sport():
    clear_scene()
    paint = make_mat("BodyPaint", (0.86, 0.09, 0.24, 1.0), roughness=0.18, metallic=0.45, clearcoat=1.0)
    dark = make_mat("CarbonDark", (0.08, 0.08, 0.10, 1.0), roughness=0.42, metallic=0.25)
    rubber = make_mat("Rubber", (0.07, 0.07, 0.08, 1.0), roughness=0.86)
    chrome = make_mat("Chrome", (0.86, 0.88, 0.92, 1.0), roughness=0.14, metallic=0.94)
    gold = make_mat("GoldAccent", (0.96, 0.74, 0.10, 1.0), roughness=0.24, metallic=0.82, clearcoat=0.6)
    headlight_mat = make_mat("Headlight", (0.92, 0.97, 1.0, 1.0), roughness=0.08, emission=(0.88, 0.96, 1.0, 1.0), emission_strength=3.4)
    taillight_mat = make_mat("Taillight", (1.0, 0.06, 0.14, 1.0), roughness=0.14, emission=(1.0, 0.08, 0.14, 1.0), emission_strength=2.6)

    build_detailed_wheel("fw", 0, -0.74, 0.27, 0.27, 0.078, rubber, gold, chrome)
    build_detailed_wheel("rw", 0, 0.68, 0.27, 0.27, 0.09, rubber, gold, chrome)

    for sx in (-0.12, 0.12):
        add_cyl(f"fork_{sx}", (sx, -0.60, 0.54), 0.032, 0.58, rot=(0.30, 0, 0), mat=gold)
    add_box("front_fender", (0, -0.74, 0.46), (0.20, 0.46, 0.09), rot=(0.14, 0, 0), mat=paint, bevel=0.035)
    add_box("floorboard", (0, -0.04, 0.27), (0.50, 0.98, 0.09), mat=dark, bevel=0.025)

    # Aggressive faceted nose fairing
    add_box("sport_apron", (0, -0.50, 0.68), (0.52, 0.30, 0.80), rot=(0.34, 0, 0), mat=paint, bevel=0.055)
    add_box("center_intake", (0, -0.64, 0.72), (0.24, 0.14, 0.44), rot=(0.34, 0, 0), mat=dark, bevel=0.025)
    for sx in (-0.14, 0.14):
        add_box(f"led_brow_{sx}", (sx, -0.67, 0.80), (0.14, 0.04, 0.07), rot=(0.25, 0, sx * 0.25), mat=headlight_mat, bevel=0.01)

    # Sculpted tail + wing spoiler + seat + split grab rails
    add_box("rear_chassis", (0, 0.58, 0.56), (0.46, 0.90, 0.34), rot=(-0.12, 0, 0), mat=paint, bevel=0.06)
    for sx in (-0.25, 0.25):
        add_box(f"wing_fin_{sx}", (sx, 0.60, 0.59), (0.065, 0.72, 0.11), rot=(-0.16, 0, 0), mat=gold, bevel=0.018)
        add_box(f"sgrab_{sx}", (sx * 0.78, 0.90, 0.86), (0.04, 0.26, 0.04), rot=(-0.15, 0, 0), mat=dark, bevel=0.01)
    add_box("seat_sport", (0, 0.44, 0.78), (0.35, 0.68, 0.13), mat=dark, bevel=0.05)
    add_box("tail_spoiler", (0, 1.04, 0.85), (0.44, 0.16, 0.055), rot=(-0.22, 0, 0), mat=dark, bevel=0.015)
    add_box("taillight", (0, 1.03, 0.66), (0.32, 0.05, 0.07), mat=taillight_mat, bevel=0.012)

    # Handlebar cowl + tinted windscreen + sporty mirrors + upswept muffler
    add_cyl("stem", (0, -0.44, 0.92), 0.056, 0.58, rot=(0.26, 0, 0), mat=dark)
    add_box("head_cowl", (0, -0.46, 1.14), (0.34, 0.25, 0.17), mat=paint, bevel=0.045)
    add_box("windscreen", (0, -0.57, 1.27), (0.30, 0.035, 0.26), rot=(0.48, 0, 0), mat=dark, bevel=0.01)
    add_cyl("handlebar", (0, -0.40, 1.12), 0.025, 0.78, rot=(0, math.pi / 2, 0), mat=dark)
    for sx in (-1, 1):
        add_cyl(f"grip_{sx}", (sx * 0.37, -0.40, 1.12), 0.036, 0.15, rot=(0, math.pi / 2, 0), mat=rubber)
        add_cyl(f"mst_{sx}", (sx * 0.30, -0.40, 1.25), 0.012, 0.23, rot=(0, sx * 0.24, 0), mat=dark)
        add_box(f"mhd_{sx}", (sx * 0.36, -0.41, 1.37), (0.14, 0.035, 0.075), mat=dark, bevel=0.012)
    add_cyl("exhaust", (0.29, 0.68, 0.35), 0.062, 0.74, rot=(math.pi / 2 - 0.26, 0, 0), mat=chrome)
    add_cyl("exhaust_tip", (0.29, 1.00, 0.44), 0.066, 0.14, rot=(math.pi / 2 - 0.26, 0, 0), mat=dark)

    export_glb("scooter_sport.glb")


def build_auto_rickshaw():
    clear_scene()
    green = make_mat("AutoGreen", (0.06, 0.44, 0.18, 1.0), roughness=0.28, metallic=0.22, clearcoat=0.8)
    yellow = make_mat("AutoYellow", (0.96, 0.74, 0.06, 1.0), roughness=0.32, metallic=0.14, clearcoat=0.6)
    canopy = make_mat("CanopyCanvas", (0.10, 0.10, 0.11, 1.0), roughness=0.88)
    glass = make_mat("Glass", (0.35, 0.56, 0.68, 1.0), roughness=0.05, metallic=0.65)
    rubber = make_mat("Rubber", (0.08, 0.08, 0.09, 1.0), roughness=0.88)
    chrome = make_mat("Chrome", (0.86, 0.88, 0.90, 1.0), roughness=0.16, metallic=0.92)
    seat_mat = make_mat("BenchVinyl", (0.20, 0.13, 0.10, 1.0), roughness=0.68)
    light = make_mat("Headlight", (1.0, 0.95, 0.78, 1.0), emission=(1.0, 0.93, 0.7, 1.0), emission_strength=2.8)
    taillight = make_mat("Taillight", (0.95, 0.08, 0.1, 1.0), emission=(1.0, 0.08, 0.1, 1.0), emission_strength=2.0)

    # 3 detailed wheels
    add_torus("fw_t", (0, -1.08, 0.27), 0.20, 0.075, rot=(0, math.pi / 2, 0), mat=rubber)
    add_cyl("fw_r", (0, -1.08, 0.27), 0.14, 0.10, rot=(0, math.pi / 2, 0), mat=chrome)
    for sx in (-0.64, 0.64):
        add_torus(f"rw_t_{sx}", (sx, 0.80, 0.27), 0.20, 0.075, rot=(0, math.pi / 2, 0), mat=rubber)
        add_cyl(f"rw_r_{sx}", (sx, 0.80, 0.27), 0.14, 0.10, rot=(0, math.pi / 2, 0), mat=chrome)

    # Body tub + yellow belt + curved hood + rear panel
    add_box("base", (0, 0.04, 0.42), (1.38, 2.58, 0.34), mat=green, bevel=0.07)
    add_box("front_nose", (0, -1.12, 0.86), (1.16, 0.44, 0.78), rot=(0.16, 0, 0), mat=green, bevel=0.12)
    add_box("belt_stripe", (0, 0.06, 0.80), (1.42, 2.60, 0.26), mat=yellow, bevel=0.045)
    add_box("rear_panel", (0, 1.12, 1.08), (1.36, 0.42, 0.96), mat=green, bevel=0.09)
    add_box("front_bumper", (0, -1.36, 0.48), (1.28, 0.07, 0.08), mat=chrome, bevel=0.02)
    add_box("rear_bumper", (0, 1.38, 0.46), (1.32, 0.07, 0.08), mat=chrome, bevel=0.02)

    # Interior seats & windshield + wiper
    add_box("driver_seat", (0, -0.35, 0.72), (0.42, 0.38, 0.22), mat=seat_mat, bevel=0.05)
    add_box("passenger_bench", (0, 0.62, 0.74), (1.18, 0.46, 0.24), mat=seat_mat, bevel=0.05)
    add_box("passenger_back", (0, 0.90, 1.06), (1.18, 0.14, 0.48), mat=seat_mat, bevel=0.04)
    add_box("windshield_frame", (0, -1.04, 1.38), (1.16, 0.09, 0.62), rot=(0.12, 0, 0), mat=yellow, bevel=0.02)
    add_box("windshield", (0, -1.07, 1.38), (1.02, 0.06, 0.50), rot=(0.12, 0, 0), mat=glass)
    add_box("wiper", (0.12, -1.11, 1.34), (0.025, 0.02, 0.44), rot=(0.12, 0, 0.35), mat=canopy)

    # Canopy roof + curved bows + poles + spare tire
    add_box("roof_brow", (0, 0.04, 1.82), (1.40, 2.46, 0.16), mat=yellow, bevel=0.08)
    add_box("roof_canvas", (0, 0.08, 1.92), (1.32, 2.34, 0.10), mat=canopy, bevel=0.06)
    for sx in (-0.64, 0.64):
        for sy in (-0.98, -0.05, 1.12):
            add_cyl(f"pole_{sx}_{sy}", (sx, sy, 1.36), 0.026, 0.96, mat=chrome)
    add_cyl("headlamp", (0, -1.35, 0.78), 0.135, 0.07, rot=(math.pi / 2, 0, 0), mat=light)
    for sx in (-0.48, 0.48):
        add_box(f"tlight_{sx}", (sx, 1.34, 0.68), (0.16, 0.05, 0.09), mat=taillight, bevel=0.01)
    add_torus("spare_tire", (0, 1.38, 0.98), 0.21, 0.065, rot=(math.pi / 2, 0, 0), mat=rubber)

    export_glb("auto_rickshaw.glb")


def build_motorcycle():
    clear_scene()
    paint = make_mat("BodyPaint", (0.12, 0.28, 0.68, 1.0), roughness=0.22, metallic=0.45, clearcoat=1.0)
    dark = make_mat("DarkMetal", (0.10, 0.10, 0.12, 1.0), roughness=0.52, metallic=0.5)
    chrome = make_mat("Chrome", (0.90, 0.92, 0.95, 1.0), roughness=0.14, metallic=0.95)
    rubber = make_mat("Rubber", (0.08, 0.08, 0.09, 1.0), roughness=0.88)
    seat_mat = make_mat("Seat", (0.16, 0.12, 0.10, 1.0), roughness=0.68)
    light = make_mat("Headlight", (1.0, 0.95, 0.80, 1.0), emission=(1.0, 0.94, 0.72, 1.0), emission_strength=2.8)
    taillight = make_mat("Taillight", (0.95, 0.08, 0.1, 1.0), emission=(1.0, 0.08, 0.1, 1.0), emission_strength=2.0)

    build_detailed_wheel("fw", 0, -0.78, 0.34, 0.34, 0.07, rubber, chrome, chrome)
    build_detailed_wheel("rw", 0, 0.76, 0.34, 0.34, 0.08, rubber, chrome, chrome)
    for sx in (-0.11, 0.11):
        add_cyl(f"fork_{sx}", (sx, -0.62, 0.68), 0.028, 0.72, rot=(0.34, 0, 0), mat=chrome)
    add_box("engine_block", (0, 0.0, 0.42), (0.36, 0.48, 0.36), mat=dark, bevel=0.05)
    add_sphere("fuel_tank", (0, -0.18, 0.86), (0.20, 0.38, 0.18), mat=paint)
    add_box("seat", (0, 0.42, 0.79), (0.26, 0.78, 0.12), mat=seat_mat, bevel=0.04)
    add_box("tail_cowl", (0, 0.84, 0.78), (0.26, 0.28, 0.12), mat=paint, bevel=0.04)
    add_cyl("headlamp", (0, -0.62, 0.98), 0.12, 0.11, rot=(math.pi / 2, 0, 0), mat=chrome)
    add_cyl("hlens", (0, -0.68, 0.98), 0.10, 0.025, rot=(math.pi / 2, 0, 0), mat=light)
    add_cyl("handlebar", (0, -0.44, 1.12), 0.022, 0.78, rot=(0, math.pi / 2, 0), mat=chrome)
    add_cyl("exhaust", (0.24, 0.56, 0.30), 0.055, 0.96, rot=(math.pi / 2 - 0.10, 0, 0), mat=chrome)
    add_box("tlight", (0, 0.99, 0.76), (0.16, 0.05, 0.07), mat=taillight, bevel=0.01)

    export_glb("motorcycle.glb")


def build_parcel_box():
    clear_scene()
    cardboard = make_mat("Cardboard", (0.72, 0.52, 0.30, 1.0), roughness=0.88)
    tape = make_mat("Tape", (0.94, 0.74, 0.16, 1.0), roughness=0.28, metallic=0.05)
    twine = make_mat("Twine", (0.52, 0.36, 0.18, 1.0), roughness=0.95)
    tag = make_mat("FragileTag", (0.88, 0.12, 0.20, 1.0), roughness=0.45, emission=(0.9, 0.12, 0.2, 1.0), emission_strength=0.45)

    add_box("box", (0, 0, 0.42), (0.88, 0.76, 0.68), mat=cardboard, bevel=0.035)
    add_box("tape_x", (0, 0, 0.42), (0.90, 0.16, 0.70), mat=tape, bevel=0.008)
    add_box("tape_y", (0, 0, 0.42), (0.16, 0.78, 0.70), mat=tape, bevel=0.008)
    add_box("twine_1", (0, 0, 0.42), (0.91, 0.035, 0.71), mat=twine)
    add_box("twine_2", (0, 0, 0.42), (0.035, 0.79, 0.71), mat=twine)
    add_box("tag", (0.28, -0.39, 0.52), (0.22, 0.02, 0.18), mat=tag, bevel=0.005)
    export_glb("parcel_box.glb")


def build_chappal():
    clear_scene()
    sole = make_mat("Sole", (0.96, 0.96, 0.97, 1.0), roughness=0.76)
    top = make_mat("TopLayer", (0.05, 0.44, 0.86, 1.0), roughness=0.62)
    strap = make_mat("Strap", (0.96, 0.42, 0.06, 1.0), roughness=0.48)

    add_box("sole_base", (0, 0, 0.04), (0.28, 0.62, 0.06), mat=sole, bevel=0.03, segs=3)
    add_box("sole_top", (0, 0, 0.08), (0.26, 0.60, 0.035), mat=top, bevel=0.025, segs=3)
    add_box("strap_l", (-0.06, -0.04, 0.15), (0.048, 0.30, 0.04), rot=(0.18, 0.38, 0), mat=strap, bevel=0.015)
    add_box("strap_r", (0.06, -0.04, 0.15), (0.048, 0.30, 0.04), rot=(0.18, -0.38, 0), mat=strap, bevel=0.015)
    add_cyl("toe_post", (0, -0.17, 0.11), 0.018, 0.07, mat=strap)
    export_glb("chappal.glb")


def build_rocket():
    clear_scene()
    body = make_mat("RocketBody", (0.86, 0.09, 0.24, 1.0), roughness=0.30, metallic=0.22)
    gold = make_mat("RocketGold", (0.96, 0.76, 0.12, 1.0), roughness=0.22, metallic=0.78)
    wood = make_mat("Stick", (0.60, 0.40, 0.18, 1.0), roughness=0.84)
    tip = make_mat("TipGlow", (1.0, 0.82, 0.2, 1.0), emission=(1.0, 0.48, 0.08, 1.0), emission_strength=1.8)

    add_cyl("tube", (0, 0, 0.25), 0.115, 0.54, rot=(math.pi / 2, 0, 0), mat=body, bevel=0.01)
    add_cyl("band_1", (0, -0.08, 0.25), 0.121, 0.10, rot=(math.pi / 2, 0, 0), mat=gold)
    add_cyl("band_2", (0, 0.14, 0.25), 0.121, 0.08, rot=(math.pi / 2, 0, 0), mat=gold)
    add_cone("nose", (0, -0.37, 0.25), 0.135, 0.01, 0.25, rot=(math.pi / 2, 0, 0), mat=tip)
    add_box("stick", (0.12, 0.28, 0.22), (0.032, 0.90, 0.032), mat=wood, bevel=0.006)
    export_glb("rocket.glb")


def build_traffic_cone():
    clear_scene()
    orange = make_mat("ConeOrange", (0.96, 0.34, 0.04, 1.0), roughness=0.45)
    white = make_mat("ConeWhite", (0.96, 0.96, 0.96, 1.0), roughness=0.35, metallic=0.1)
    base_m = make_mat("ConeBase", (0.10, 0.10, 0.11, 1.0), roughness=0.86)

    add_box("base", (0, 0, 0.04), (0.54, 0.54, 0.08), mat=base_m, bevel=0.02)
    add_cone("cone", (0, 0, 0.42), 0.20, 0.055, 0.72, mat=orange)
    add_cyl("stripe_1", (0, 0, 0.40), 0.156, 0.10, mat=white)
    add_cyl("stripe_2", (0, 0, 0.58), 0.115, 0.08, mat=white)
    export_glb("traffic_cone.glb")


def main():
    build_scooter_classic()
    build_scooter_sport()
    build_auto_rickshaw()
    build_motorcycle()
    build_parcel_box()
    build_chappal()
    build_rocket()
    build_traffic_cone()
    print("All upgraded semi-realistic GULLY RUSH GLB assets exported cleanly.")


if __name__ == "__main__":
    main()
