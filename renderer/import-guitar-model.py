"""Bake the RockstarSim Behance Stratocaster derivative with Blender."""

import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from particle_mesh_header import write_header


def guitar_axes(point):
    # The source faces Blender +Y and runs from body to headstock along -X.
    return Vector((-point.x, point.z, point.y))

def reduce_part(obj, points, budget):
    mesh = bpy.data.meshes.new(obj.name)
    mesh.from_pydata(points, [], [face.vertices[:] for face in obj.data.polygons])
    welded = bmesh.new()
    welded.from_mesh(mesh)
    bmesh.ops.remove_doubles(welded, verts=list(welded.verts), dist=0.00001)
    welded.to_mesh(mesh)
    welded.free()

    mesh.calc_loop_triangles()
    part = bpy.data.objects.new(obj.name + " particle surface", mesh)
    bpy.context.collection.objects.link(part)
    if len(mesh.loop_triangles) > budget:
        reduction = part.modifiers.new("Particle surface", "DECIMATE")
        reduction.ratio = budget / len(mesh.loop_triangles)
    evaluated = part.evaluated_get(bpy.context.evaluated_depsgraph_get())
    return evaluated, evaluated.to_mesh()


def bake(path):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    bpy.ops.import_scene.gltf(filepath=str(path))

    body = bpy.data.objects["body backup 22"]
    neck = bpy.data.objects["vrat004"]
    pickguard = bpy.data.objects["Ploca Bekap005"]
    bridge = bpy.data.objects["donji dio bekap004"]
    pickups = [bpy.data.objects[f"Object{i:03}"] for i in (15, 16, 17)]
    knobs = [bpy.data.objects[name] for name in ("volume002", "tone 1m002", "tone 1m003")]
    strings = [obj for obj in bpy.context.scene.objects
               if obj.type == "MESH" and any(mat.name == "zica" for mat in obj.data.materials)]
    tuners = [obj for obj in bpy.context.scene.objects
              if obj.type == "MESH" and obj.matrix_world.translation.x < -1.3
              and obj not in strings and obj != neck]
    parts = [(body, 1050), (neck, 560), (pickguard, 380), (bridge, 160)]
    parts += [(obj, 128) for obj in pickups] + [(obj, 60) for obj in knobs]
    parts += [(obj, 70) for obj in strings] + [(obj, 40) for obj in tuners]
    oriented = {obj: [guitar_axes(obj.matrix_world @ v.co) for v in obj.data.vertices] for obj, _ in parts}
    outline = oriented[body] + oriented[neck]
    low = Vector(tuple(min(v[axis] for v in outline) for axis in range(3)))
    high = Vector(tuple(max(v[axis] for v in outline) for axis in range(3)))
    center = (low + high) * 0.5
    scale = 1.96 / (high.x - low.x)
    offset = Vector((0.0, 0.35, 0.0))

    positions, normals, triangles, coverage = [], [], [], []
    total = 0
    for obj, budget in parts:
        evaluated, mesh = reduce_part(obj, [(point - center) * scale + offset for point in oriented[obj]], budget)
        mesh.calc_loop_triangles()
        is_base = obj in (body, neck)
        first = len(positions)
        positions.extend(tuple(v.co) for v in mesh.vertices)
        normals.extend(tuple(v.normal) for v in mesh.vertices)
        for face in mesh.loop_triangles:
            if face.area > 1e-10:
                triangles.append(tuple(first + vertex for vertex in face.vertices))
                total += face.area * (1 if is_base else 2.6)
                coverage.append(total)
        if obj == neck:
            body_triangles = len(triangles)
        evaluated.to_mesh_clear()
    return positions, normals, triangles, [area / total for area in coverage], body_triangles


if __name__ == "__main__":
    source = Path(sys.argv[sys.argv.index("--") + 1])
    write_header(Path(__file__).with_name("music-model.h"), "music", Path(__file__).name, bake(source))
