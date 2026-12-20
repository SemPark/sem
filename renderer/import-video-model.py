"""Bake the selected YouTube GLB into the particle renderer's local coordinates."""

import json
import math
import struct
import sys
from pathlib import Path


def transform_point(matrix, point, weight):
    return tuple(sum(matrix[column * 4 + row] * value
                     for column, value in enumerate((*point, weight)))
                 for row in range(3))


def length(vector):
    return math.hypot(*vector)


def unit(vector):
    magnitude = length(vector)
    return tuple(value / magnitude for value in vector)


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1],
            a[2] * b[0] - a[0] * b[2],
            a[0] * b[1] - a[1] * b[0])


def subtract(a, b):
    return tuple(x - y for x, y in zip(a, b))


def read_model(path):
    with path.open("rb") as source:
        magic, version, size = struct.unpack("<4sII", source.read(12))
        if (magic, version, size) != (b"glTF", 2, path.stat().st_size):
            raise ValueError("Expected a complete GLB v2 file")
        json_size, json_type = struct.unpack("<I4s", source.read(8))
        if json_type != b"JSON":
            raise ValueError("Missing GLB JSON chunk")
        model = json.loads(source.read(json_size))
        binary_size, binary_type = struct.unpack("<I4s", source.read(8))
        if binary_type != b"BIN\0":
            raise ValueError("Missing GLB binary chunk")
        binary = source.read(binary_size)

    def accessor(index):
        item = model["accessors"][index]
        view = model["bufferViews"][item["bufferView"]]
        component = {5123: "H", 5125: "I", 5126: "f"}[item["componentType"]]
        count = {"SCALAR": 1, "VEC3": 3}[item["type"]]
        element = struct.Struct("<" + component * count)
        offset = view.get("byteOffset", 0) + item.get("byteOffset", 0)
        stride = view.get("byteStride", element.size)
        return [element.unpack_from(binary, offset + n * stride) for n in range(item["count"])]

    def scene_meshes(index, parents):
        node = model["nodes"][index]
        if "rotation" in node:
            raise ValueError("Unexpected quaternion in the source scene")
        sx, sy, sz = node.get("scale", (1, 1, 1))
        tx, ty, tz = node.get("translation", (0, 0, 0))
        local = node.get("matrix", (sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, tx, ty, tz, 1))
        matrices = (local, *parents)

        def convert(point, weight):
            for matrix in matrices:
                point = transform_point(matrix, point, weight)
            return point

        if "mesh" in node:
            # The artist's local X/Z plane is the face. Remove the preview tilt
            # so the portfolio's orbit can set the presentation angle.
            basis = [unit(convert(axis, 0)) for axis in ((1, 0, 0), (0, 0, 1), (0, -1, 0))]
            def aligned(point, weight):
                return tuple(dot(convert(point, weight), axis) for axis in basis)

            mesh = model["meshes"][node["mesh"]]
            for primitive in mesh["primitives"]:
                if primitive.get("mode", 4) != 4:
                    raise ValueError("Expected triangle primitives")
                attributes = primitive["attributes"]
                positions = [aligned(point, 1) for point in accessor(attributes["POSITION"])]
                normals = [unit(aligned(normal, 0)) for normal in accessor(attributes["NORMAL"])]
                indices = [item[0] for item in accessor(primitive["indices"])]
                yield mesh["name"].split("_")[0], positions, normals, indices
        for child in node.get("children", ()):
            yield from scene_meshes(child, matrices)

    roots = model["scenes"][model["scene"]]["nodes"]
    return {part[0]: part[1:] for root in roots for part in scene_meshes(root, ())}


def bake(meshes):
    if set(meshes) != {"BODY", "PLAY"}:
        raise ValueError("Expected the original BODY and PLAY primitives")
    body = meshes["BODY"][0]
    minimum = [min(p[axis] for p in body) for axis in range(3)]
    maximum = [max(p[axis] for p in body) for axis in range(3)]
    center = [(low + high) / 2 for low, high in zip(minimum, maximum)]
    scale = 1.36 / (maximum[0] - minimum[0])
    vertices = []
    normals = []
    triangles = []
    coverage = []
    total = 0
    for name in ("BODY", "PLAY"):
        points, directions, indices = meshes[name]
        first_vertex = len(vertices)
        if name == "PLAY":
            body_count = len(triangles)
        for point in points:
            x, y, z = (value * scale for value in subtract(point, center))
            vertices.append((x, y + 0.46, z))
        normals.extend(directions)
        for start in range(0, len(indices), 3):
            triangle = tuple(first_vertex + index for index in indices[start:start + 3])
            a, b, c = (vertices[index] for index in triangle)
            area = length(cross(subtract(b, a), subtract(c, a))) * 0.5
            if area <= 1e-10:
                continue
            triangles.append(triangle)
            # Slightly more grains on the play mark keep it readable at rest.
            total += area * (3 if name == "PLAY" else 1)
            coverage.append(total)
    return vertices, normals, triangles, [area / total for area in coverage], body_count


def write_header(output, geometry):
    vertices, normals, triangles, coverage, body_count = geometry

    def scalar(value):
        return f"{value:.9f}f"

    def rows(values):
        return "".join("  {" + ", ".join(map(scalar, row)) + "},\n" for row in values)

    with output.open("w") as header:
        header.write("// Generated by import-video-model.py from the Sketchfab GLB in ASSET-CREDITS.md.\n")
        header.write(f"constexpr unsigned videoBodyTriangles = {body_count};\n")
        header.write("constexpr Point videoPositions[] = {\n" + rows(vertices) + "};\n")
        header.write("constexpr Point videoNormals[] = {\n" + rows(normals) + "};\n")
        index_rows = "".join("  " + ", ".join(map(str, row)) + ",\n" for row in triangles)
        header.write("constexpr unsigned videoIndices[] = {\n" + index_rows + "};\n")
        header.write("constexpr float videoCoverage[] = {\n")
        for start in range(0, len(coverage), 8):
            header.write("  " + ", ".join(map(scalar, coverage[start:start + 8])) + ",\n")
        header.write("};\n")


if __name__ == "__main__":
    write_header(Path(__file__).with_name("video-model.h"), bake(read_model(Path(sys.argv[1]))))
