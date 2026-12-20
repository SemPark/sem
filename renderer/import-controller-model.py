"""Bake Ginsta's Poly Pizza controller GLB with Blender."""

import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from particle_mesh_header import write_header


def controller_axes(point):
    # The source faces Blender +X with +Z up and +Y to the viewer's right.
    return Vector((point.y, point.z, point.x))


def bake(path):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    bpy.ops.import_scene.gltf(filepath=str(path))

    body = bpy.data.objects["Controller"]
    shoulders = {"Left Bumper", "Right Bumper", "Left Trigger", "Right Trigger"}
    parts = [body, *(obj for obj in bpy.context.scene.objects
                    if obj.type == "MESH" and obj != body and obj.name not in shoulders)]
    body_points = [controller_axes(body.matrix_world @ v.co) for v in body.data.vertices]
    low = Vector(tuple(min(v[axis] for v in body_points) for axis in range(3)))
    high = Vector(tuple(max(v[axis] for v in body_points) for axis in range(3)))
    center = (low + high) * 0.5
    scale = 1.36 / (high.x - low.x)
    positions, normals, triangles, coverage = [], [], [], []
    total = 0
    for obj in parts:
        mesh = obj.data
        mesh.calc_loop_triangles()
        normal_matrix = obj.matrix_world.to_3x3().inverted().transposed()
        corners = {}
        for face in mesh.loop_triangles:
            indices = []
            for vertex, loop in zip(face.vertices, face.loops):
                point = (controller_axes(obj.matrix_world @ mesh.vertices[vertex].co) - center) * scale
                normal = controller_axes(normal_matrix @ mesh.corner_normals[loop].vector).normalized()
                key = (vertex, tuple(normal))
                if key not in corners:
                    corners[key] = len(positions)
                    positions.append((point.x, point.y + 0.49, point.z))
                    normals.append(tuple(normal))
                indices.append(corners[key])
            a, b, c = (Vector(positions[index]) for index in indices)
            area = (b - a).cross(c - a).length * 0.5
            if area > 1e-10:
                triangles.append(indices)
                total += area * (1 if obj == body else 3)
                coverage.append(total)
        if obj == body:
            body_triangles = len(triangles)
    return positions, normals, triangles, [area / total for area in coverage], body_triangles


if __name__ == "__main__":
    source = Path(sys.argv[sys.argv.index("--") + 1])
    write_header(Path(__file__).with_name("games-model.h"), "games", Path(__file__).name, bake(source))
