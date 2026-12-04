"""Build Zimo's fitted accessories and an EEVEE contact sheet.

Run with Blender 5.2:
    ~/.local/bin/blender --background --factory-startup --python-exit-code 1 --python build_zimo_accessories.py

Use -- --reference PATH --output DIR to override the default sibling source and output.
All fitting dimensions are meters in Blender world space (front -Y, up +Z).
"""

import argparse
import json
import math
import struct
import sys
import tempfile
from math import atan2, cos, exp, pi, radians, sin
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree


HAIR_COLOR = "#121216"
HOOD_COLOR = "#3c4048"
TROUSERS_COLOR = "#4b627a"
PANEL_SIZE = (660, 668)


def build_hair(reference):
    """Sculpt a connected crown, bent fringe, and tapered nape over the sleeper scalp."""
    skin_index = reference.data.materials.find("Skin")
    world_vertices = [reference.matrix_world @ vertex.co for vertex in reference.data.vertices]
    scalp_faces = [
        tuple(polygon.vertices)
        for polygon in reference.data.polygons
        if polygon.material_index == skin_index
        and all(world_vertices[index].z > 1.335 for index in polygon.vertices)
    ]
    scalp = BVHTree.FromPolygons(world_vertices, scalp_faces)
    center = Vector((0.0, -0.037, 1.446))
    vertices, faces, face_uvs = [], [], []

    # The front hairline rises into each temple, clears the ear, and narrows into the nape.
    hairline = (
        (0, 78), (18, 77), (31, 78), (42, 85), (53, 97),
        (61, 91), (71, 86), (83, 85), (97, 86), (106, 91),
        (116, 103), (128, 114), (141, 120), (156, 124), (180, 125),
    )
    # At the upper forehead, broad, rounded groups end at irregular heights.
    # Angles from the center, length beyond the base edge, and tuft half-width.
    fringe = (
        (-45, 5.4, 5.2), (-39, 5.5, 5.6), (-31, 9.7, 8.3),
        (-23, 9.9, 5.6), (-17, 11.1, 6.9), (-11, 12.6, 5.5),
        (-3, 10.3, 5.9), (6, 10.2, 5.1), (12, 8.4, 4.9),
        (20, 6.6, 5.1), (27, 6.9, 5.6), (35, 8.3, 7.5), (42, 5.7, 6.3),
    )
    # Overlapping relief peaks define the lay of the hair. These are sculpted into
    # the surface, so the adjacent locks share a softly shaded valley.
    # Root angle, tip angle, root and tip polar angles, breadth, height, arc drift.
    flow = tuple(
        (radians(root), radians(tip), radians(start), radians(end),
         radians(width), millimeters / 1000, radians(drift))
        for root, tip, start, end, width, millimeters, drift in (
            (-41, -46, 31, 96, 12, 6.2, 18),
            (-61, -30, 36, 94, 14, 8.0, 13),
            (-48, -23, 35, 95, 12, 6.0, 15),
            (-35, -13, 25, 95, 14, 8.0, 14),
            (-22, -5, 23, 95, 12, 6.8, -11),
            (-13, 3, 20, 95, 14, 8.8, -15),
            (-10, 13, 31, 94, 12, 7.2, -4),
            (4, 20, 28, 93, 13, 7.8, 12),
            (29, 32, 38, 93, 15, 7.9, 17),
            (23, 43, 26, 95, 16, 7.4, 17),
            (32, 55, 32, 92, 14, 3.8, -4),
            (58, 71, 24, 86, 14, 4.4, 5),
            (63, 88, 21, 84, 16, 4.6, 6),
            (86, 115, 18, 106, 16, 4.1, -5),
            (97, 132, 17, 117, 18, 4.8, -8),
            (118, 143, 17, 117, 19, 4.7, -6),
            (129, 159, 13, 118, 18, 4.4, -7),
            (160, 179, 16, 123, 19, 5.1, 6),
            (170, 199, 11, 124, 18, 4.3, -2),
            (-164, -148, 17, 112, 15, 5.9, 10),
            (-155, -129, 20, 104, 18, 4.3, 11),
            (-145, -113, 17, 100, 20, 4.6, 10),
            (-120, -100, 16, 92, 15, 4.9, 9),
            (-86, -81, 20, 86, 13, 5.4, 2),
            (-83, -64, 29, 89, 11, 3.1, 1),
            (-164, -68, 5, 54, 24, 7.5, 8),
            (129, 64, 6, 55, 23, 7.8, -12),
            (-63, -11, 5, 48, 24, 6.0, -7),
            (33, 18, 6, 45, 21, 6.8, -8),
            (196, 158, 5, 64, 21, 6.8, -3),
        )
    )

    # Shorter, curling surface peaks break up the broad sweep without
    # putting intersecting plates over the base mesh.
    swirls = tuple(
        (radians(root), radians(tip), radians(start), radians(end),
         radians(width), millimeters / 1000, radians(drift))
        for root, tip, start, end, width, millimeters, drift in (
            (-152, -89, 6, 49, 21, 4.9, -12),
            (-117, -76, 8, 43, 22, 5.9, -8),
            (107, 44, 7, 42, 22, 7.7, -18),
            (27, 29, 4, 45, 23, 5.5, 14),
            (7, 25, 13, 61, 16, 5.2, 13),
            (-44, -16, 28, 90, 10, 5.7, 11),
            (-28, -7, 33, 88, 10, 4.5, 20),
            (-15, 5, 28, 89, 9, 4.3, -15),
            (-7, 12, 32, 89, 9, 4.2, -5),
            (16, 33, 33, 83, 13, 5.5, 22),
            (68, 48, 31, 88, 12, 5.0, -22),
            (111, 82, 24, 75, 12, 4.8, -8),
            (-155, -133, 19, 88, 13, 4.8, 28),
            (149, 164, 31, 104, 15, 4.3, 20),
            (183, 205, 34, 89, 15, 3.6, 18),
        )
    )

    def edge_at(angle):
        bearing = (angle + pi) % (2 * pi) - pi
        signed_turn = bearing * 180 / pi
        turn = abs(signed_turn)
        for (start, first), (end, last) in zip(hairline, hairline[1:]):
            if turn <= end:
                mix = (turn - start) / (end - start)
                mix = mix * mix * (3 - 2 * mix)
                base = first + (last - first) * mix
                break
        strands = max(
            length * exp(-((signed_turn - location) / width)**2)
            for location, length, width in fringe
        )
        accent = 1.1 * sin(13 * angle + 0.65) + 0.62 * sin(21 * angle - 1.5)
        accent *= 0.26 if 65 < turn < 106 else 1.0
        right_lift = 2.8 * exp(-((signed_turn - 20) / 13)**2)
        brow_clearance = 1.10 * exp(-(signed_turn / 40)**4)
        brow_clearance += 1.30 * exp(-((signed_turn + 21) / 17)**2)
        return radians(base + strands + accent - right_lift - brow_clearance)

    def scalp_at(angle, polar):
        direction = Vector((sin(angle) * sin(polar), -cos(angle) * sin(polar), cos(polar)))
        point, _, _, _ = scalp.ray_cast(center + direction * 0.3, -direction, 0.3)
        if point is None:
            raise ValueError(f"Scalp fit ray missed at azimuth={angle:.3f}, polar={polar:.3f}")
        return point, direction

    def fullness(angle, polar, progress):
        front = (1 + cos(angle)) / 2
        mid_crown = sin(pi * progress)**2.1
        lift = sin(polar)
        # Bias the full crown a little forward and to one side. The temples and
        # nape retain only the short taper beneath this longer upper layer.
        crown = 0.020 * (1 - progress**1.56)
        crown += (0.001 + 0.0045 * front**3) * mid_crown
        crown *= 1 + lift * (
            0.29 * sin(3 * angle + 0.8)
            + 0.17 * cos(5 * angle - 0.1)
            + 0.14 * cos(angle + 0.67)
        )
        apex_bearing = (angle - 0.84 + pi) % (2 * pi) - pi
        falloff = exp(-((polar - radians(19)) / radians(11))**2)
        crest = 0.0075 * falloff * exp(-(apex_bearing / 0.63)**2) * min(1.0, lift * 5)
        detail = 0.0
        for root, tip, start, end, width, height, drift in flow:
            if start < polar < end:
                t = (polar - start) / (end - start)
                arcing = root + (tip - root) * t + drift * sin(pi * t)
                angle_delta = (angle - arcing + pi) % (2 * pi) - pi
                taper = width * (0.64 + 0.36 * sin(pi * t)) * (1 - 0.26 * t)
                if abs(angle_delta) < taper:
                    cross_section = (cos(pi * angle_delta / taper) + 1) / 2
                    detail += height * cross_section * sin(pi * t)**1.22
        wisps = 0.0
        for root, tip, start, end, width, height, drift in swirls:
            if start < polar < end:
                t = (polar - start) / (end - start)
                bearing = root + (tip - root) * t + drift * sin(pi * t)
                deviation = (angle - bearing + pi) % (2 * pi) - pi
                taper = width * (1.13 - 0.48 * t)
                if abs(deviation) < taper:
                    ridge = (cos(pi * deviation / taper) + 1) / 2
                    wisps += height * ridge * sin(pi * t)**1.2
        bend = 0.58 * sin(polar * 2.15 + angle * 0.19)
        curving_strands = angle + bend + 0.16 * sin(5 * angle + polar * 4)
        fine_relief = (
            0.0012 * sin(26 * curving_strands + polar * 2.8)
            + 0.00075 * sin(41 * curving_strands + 3.1 * sin(4 * angle))
        ) * lift**0.75 * sin(pi * progress)**0.70

        # Preserve a soft proud edge where the fringe hangs forward.
        face_weight = max(0.0, cos(angle))**5
        forelock_wave = 0.5 + 0.5 * sin(19 * (angle + .19 * (1 - progress)) + 0.8)
        fringe_relief = face_weight * progress**5 * (0.0018 + 0.0023 * forelock_wave)
        return (
            0.0028 + crown + crest + detail * (1 - 0.9 * progress**4)
            + wisps * (1 - progress**5) + fine_relief + fringe_relief
        )

    def liner_height(progress):
        return 0.0025 + 0.00115 * sin(pi * progress)**0.70

    def add_face(indices, uvs):
        faces.append(tuple(indices))
        face_uvs.append(tuple(uvs))

    # The cap uses paired UV islands. Both use the fitted head surface, including
    # the lower edge thickness, which is visible at the edge of the fringe.
    outer_steps = 18
    inner_steps = 9
    uniform_steps = 92
    rim_angles = [-pi + 2 * pi * i / uniform_steps for i in range(uniform_steps)]
    rim_angles.extend(
        -pi + 2 * pi * (i + 0.5) / uniform_steps for i in range(38, 54)
    )
    rim_angles.sort()
    angular_steps = len(rim_angles)
    rim_polar_angles = [edge_at(angle) for angle in rim_angles]

    def make_cap(steps, exterior):
        pole, pole_vector = scalp_at(0, 0)
        pole_index = len(vertices)
        vertices.append(pole + pole_vector * (fullness(0, 0, 0) if exterior else liner_height(0)))
        rings = []
        for ring in range(1, steps + 1):
            progress = ring / steps
            if exterior:
                progress = 0.72 * progress + 0.14 * (1 - cos(pi * progress))
            rings.append([])
            for angle, edge in zip(rim_angles, rim_polar_angles):
                polar = progress * edge
                scalp_point, direction = scalp_at(angle, polar)
                height = fullness(angle, polar, progress) if exterior else liner_height(progress)
                rings[-1].append(len(vertices))
                vertices.append(scalp_point + direction * height)

        def cap_face(indices, uvs):
            offset = 0.015 if exterior else 0.51
            packed_uvs = [(offset + u * 0.475, 0.075 + v * 0.90) for u, v in uvs]
            if exterior:
                add_face(indices, packed_uvs)
            else:
                add_face(indices[::-1], packed_uvs[::-1])

        for column in range(angular_steps):
            next_column = (column + 1) % angular_steps
            u = (rim_angles[column] + pi) / (2 * pi)
            next_u = 1.0 if next_column == 0 else (rim_angles[next_column] + pi) / (2 * pi)
            cap_face(
                (pole_index, rings[0][column], rings[0][next_column]),
                ((0.5 * (u + next_u), 1), (u, 1 - 1 / steps), (next_u, 1 - 1 / steps)),
            )
            for ring, (upper, lower) in enumerate(zip(rings, rings[1:]), start=1):
                v, next_v = 1 - ring / steps, 1 - (ring + 1) / steps
                cap_face(
                    (upper[column], lower[column], lower[next_column], upper[next_column]),
                    ((u, v), (u, next_v), (next_u, next_v), (next_u, v)),
                )
        return rings[-1]

    outer_rim = make_cap(outer_steps, True)
    inner_rim = make_cap(inner_steps, False)
    for column in range(angular_steps):
        next_column = (column + 1) % angular_steps
        u = 0.015 + 0.96 * column / angular_steps
        next_u = 0.015 + 0.96 * (column + 1) / angular_steps
        add_face(
            (outer_rim[column], inner_rim[column], inner_rim[next_column], outer_rim[next_column]),
            ((u, 0.045), (u, 0.020), (next_u, 0.020), (next_u, 0.045)),
        )
    return vertices, faces, face_uvs


def hood_ease(value):
    value = min(1.0, max(0.0, value))
    return value * value * (3.0 - 2.0 * value)


def hood_gaussian(value, spread):
    return exp(-(value / spread) ** 2)


def build_hood(reference):
    """Drape a sewn cowl and folded hood over the reference shirt's surface."""
    world = [reference.matrix_world @ vertex.co for vertex in reference.data.vertices]
    shirt_faces = [
        polygon.vertices[:]
        for polygon in reference.data.polygons
        if reference.material_slots[polygon.material_index].name == "Uniform shirt"
    ]
    shirt = BVHTree.FromPolygons(world, shirt_faces, all_triangles=True)
    chest = Vector((0, -0.023, 1.202))
    coordinates, faces, face_uvs = [], [], []
    segments = 102

    def surface(theta, t):
        front = max(0.0, cos(theta))
        rear = max(0.0, -cos(theta))
        side = abs(sin(theta))
        # Scooped throat and high curved shoulder quarters. The rear hem
        # extends underneath a turn of fabric as the sides rise to the neck.
        inner_angle = 27.0 + 11.0 * front**3 + 3.0 * rear - 1.7 * sin(theta)
        outer_angle = (
            51.0 + 17.0 * front**2.4 + 66.0 * rear**1.7
            + 2.3 * sin(theta + 0.4) * (0.4 + 0.6 * front)
            + 1.8 * cos(theta * 3 + 0.6) * rear
        )
        polar = radians(inner_angle + (outer_angle - inner_angle) * t)
        direction = Vector((sin(theta) * sin(polar), -cos(theta) * sin(polar), cos(polar)))
        point, _, _, _ = shirt.ray_cast(chest + direction * 0.55, -direction)
        if point is None:
            raise ValueError(f"Shirt surface is missing at sector {theta:.3f}, cloth coordinate {t:.3f}")

        # Fold radii are eased into the seated neckline and lower hem.
        # The cowl turns diagonally across the throat, and the farther,
        # tighter crease around the back opens into a loosely hanging pocket.
        front_roll = (0.011 + 0.0075 * front) * hood_gaussian(
            t - (0.22 + 0.16 * front * sin(theta + 0.35)), 0.16
        )
        throat_fold = 0.012 * front * hood_gaussian(
            t - (0.57 + 0.18 * sin(theta + 0.48)), 0.145
        )
        shoulder_roll = 0.011 * side * hood_gaussian(t - (0.57 + 0.07 * sin(2.0 * theta)), 0.19)
        seam_angle = atan2(sin(theta), -cos(theta))
        rear_fold = (
            0.017 * hood_gaussian(t - 0.72, 0.30)
            + 0.011 * hood_gaussian(t - (0.30 + 0.13 * side + 0.06 * sin(theta)), 0.095)
            + 0.011 * hood_gaussian(t - (0.53 + 0.23 * side + 0.13 * sin(theta)), 0.11)
        ) * rear**0.8
        rear_quarter = 0.011 * rear * hood_gaussian(
            side - (0.68 - 0.43 * t - 0.10 * sin(theta) + 0.07 * sin(pi * t)), 0.11
        ) * hood_gaussian(t - 0.60, 0.30)
        center_warp = seam_angle - (0.08 * sin(pi * t) - 0.022)
        center_seam = (
            0.0034 * hood_gaussian(center_warp + 0.08, 0.13)
            - 0.0031 * hood_gaussian(center_warp, 0.054)
            + 0.0022 * hood_gaussian(center_warp - 0.075, 0.064)
        ) * hood_gaussian(t - 0.64, 0.27) * rear
        twist = 0.0020 * sin(theta * 5 - t * 5) * sin(pi * t) ** 2
        hem = 0.003 * hood_gaussian(t - 0.93, 0.06)
        seating = hood_ease(t / 0.15) * hood_ease((1.0 - t) / 0.14)
        relief = 0.0034 + seating * (
            0.005 + front_roll + throat_fold + shoulder_roll + rear_fold
            + rear_quarter + center_seam + twist + hem
        )
        # At the back, move bulk out in depth. Raising a fold vertically
        # above the shoulder would leave the lower fabric detached.
        direction = direction.lerp(Vector((0, 1, 0)), hood_ease(rear / 0.51) * 0.94)
        point.z += (0.011 + 0.0020 * sin(theta)) * rear**1.65 * hood_gaussian(t - 0.035, 0.135)
        point.y += 0.0022 * rear**1.6 * hood_gaussian(t - 0.035, 0.135)
        return point, direction.normalized(), relief

    # A closed cross-section, with a thinner inner backing. The bifold,
    # hanging pouch, and neckline share one continuous fabric topology.
    cross_section = [(index / 15, False) for index in range(16)]
    cross_section += [(value, True) for value in (1.0, 0.94, 0.856, 0.756, 0.65, 0.54, 0.43, 0.32, 0.212, 0.108, 0.0)]
    rows = len(cross_section)
    for sector in range(segments):
        theta = 2.0 * pi * sector / segments
        for t, lining in cross_section:
            point, direction, relief = surface(theta, t)
            backing_clearance = 0.0027 + 0.0068 * max(0.0, -cos(theta)) * sin(pi * t) ** 2
            coordinates.append(point + direction * (backing_clearance if lining else relief))
    for sector in range(segments):
        next_sector = (sector + 1) % segments
        u1, u2 = sector / segments, (sector + 1) / segments
        for row in range(rows):
            next_row = (row + 1) % rows
            v1, v2 = 0.82 * row / rows, 0.82 * (row + 1) / rows
            faces.append((
                sector * rows + row, sector * rows + next_row,
                next_sector * rows + next_row, next_sector * rows + row,
            ))
            face_uvs.append(((u1, v1), (u1, v2), (u2, v2), (u2, v1)))

    cowl = BVHTree.FromPolygons(coordinates, faces)

    # Short fabric cords lie close to the chest with an off-center bend
    # and slight difference in length. The sewn ends have a flattened tip.
    for side, root_theta, end_z in ((-1, -0.46, 1.154), (1, 0.48, 1.141)):
        root_t = 0.79 if side < 0 else 0.84
        base, direction, height = surface(root_theta, root_t)
        start = base + direction * (height - 0.0008)
        cord_start = len(coordinates)
        knots = 15
        ring_size = 8
        centers = []
        for knot in range(knots):
            t = knot / (knots - 1)
            z = start.z + (end_z - start.z) * t
            x = start.x + side * (0.011 * t + 0.006 * sin(t * pi)) + 0.0045 * sin(t * pi * 1.7)
            origin = Vector((x, -0.45, z))
            toward_shirt = Vector((0, 1, 0))
            point, _, _, _ = shirt.ray_cast(origin, toward_shirt)
            opening, _, _, _ = cowl.ray_cast(origin, toward_shirt)
            y = point.y - (0.0043 + 0.0066 * (1.0 - t)**2 + 0.0012 * sin(pi * 2 * t))
            y += (start.y - y) * (1.0 - hood_ease(t / 0.54))
            if opening and opening.y < point.y:
                y = min(y, opening.y + 0.0015 - 0.0035 * hood_ease(t / 0.22))
            y = min(y, point.y - 0.004)
            centers.append(Vector((x, y, z)))
        uv_origin = 0.03 if side < 0 else 0.52
        for knot, center in enumerate(centers):
            t = knot / (knots - 1)
            tangent = (centers[min(knot + 1, knots - 1)] - centers[max(0, knot - 1)]).normalized()
            sideways = tangent.cross(Vector((0, 1, 0))).normalized()
            outward = tangent.cross(sideways).normalized()
            width = (0.00255 - 0.0007 * t) * (1 + 0.12 * hood_gaussian(t - 0.86, 0.12))
            thickness = width * (0.85 - 0.15 * t)
            if knot in (0, knots - 1):
                width *= 0.79
                thickness *= 0.79
            for ring in range(ring_size):
                phi = 2.0 * pi * ring / ring_size
                coordinates.append(center + sideways * (width * cos(phi)) + outward * (thickness * sin(phi)))
        for knot in range(knots - 1):
            for ring in range(ring_size):
                a = cord_start + knot * ring_size
                b = a + ring_size
                k = (ring + 1) % ring_size
                faces.append((a + ring, a + k, b + k, b + ring))
                u1 = uv_origin + 0.38 * ring / ring_size
                u2 = uv_origin + 0.38 * (ring + 1) / ring_size
                v1 = 0.86 + 0.13 * knot / (knots - 1)
                v2 = 0.86 + 0.13 * (knot + 1) / (knots - 1)
                face_uvs.append(((u1, v1), (u2, v1), (u2, v2), (u1, v2)))
        for end, order in ((0, tuple(reversed(range(ring_size)))), (knots - 1, tuple(range(ring_size)))):
            faces.append(tuple(cord_start + end * ring_size + ring for ring in order))
            cap_u = uv_origin + (0.42 if end == 0 else 0.455)
            face_uvs.append(tuple(
                (cap_u + 0.014 * cos(2 * pi * ring / ring_size),
                 0.89 + 0.014 * sin(2 * pi * ring / ring_size))
                for ring in order
            ))
    return coordinates, faces, face_uvs

def hex_to_linear(color):
    rgb = [int(color[index:index + 2], 16) / 255 for index in (1, 3, 5)]
    return tuple(
        value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4
        for value in rgb
    )


def glb_json(path):
    with path.open("rb") as glb:
        magic, version, _ = struct.unpack("<4sII", glb.read(12))
        length, chunk = struct.unpack("<I4s", glb.read(8))
        if (magic, version, chunk) != (b"glTF", 2, b"JSON"):
            raise ValueError(f"Invalid glTF 2.0 GLB header in {path}")
        return json.loads(glb.read(length))


def source_bone_origins(path):
    # Retain the precision and world axes of the source glTF node hierarchy.
    nodes = glb_json(path)["nodes"]
    parents = {
        child: index
        for index, node in enumerate(nodes)
        for child in node.get("children", [])
    }

    def world_matrix(index):
        node = nodes[index]
        if "matrix" in node:
            local = np.array(node["matrix"], dtype=float).reshape((4, 4), order="F")
        else:
            x, y, z, w = node.get("rotation", (0, 0, 0, 1))
            local = np.eye(4)
            local[:3, :3] = np.array([
                [1 - 2*(y*y + z*z), 2*(x*y - z*w), 2*(x*z + y*w)],
                [2*(x*y + z*w), 1 - 2*(x*x + z*z), 2*(y*z - x*w)],
                [2*(x*z - y*w), 2*(y*z + x*w), 1 - 2*(x*x + y*y)],
            ]) @ np.diag(node.get("scale", (1, 1, 1)))
            local[:3, 3] = node.get("translation", (0, 0, 0))
        if index in parents:
            return world_matrix(parents[index]) @ local
        return local

    return {
        node["name"]: tuple(map(float, world_matrix(index)[:3, 3]))
        for index, node in enumerate(nodes)
        if node.get("name") in {"Head", "Spine2"}
    }


def import_glb(path):
    previous = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    return set(bpy.data.objects) - previous


def import_reference(path):
    imported = import_glb(path)
    rig, = (obj for obj in imported if obj.type == "ARMATURE")
    body, = (
        obj for obj in imported
        if obj.type == "MESH"
        and {"Skin", "Hair", "Uniform shirt", "Trousers"}
        <= {mat.name for mat in obj.data.materials if mat}
    )
    rig.data.pose_position = "REST"
    for obj in imported - {body, rig}:
        obj.hide_render = True
    bpy.context.view_layer.update()
    return body, rig


def asset_material(name, color, roughness):
    material = bpy.data.materials.new(name)
    material.use_backface_culling = True
    bsdf = material.node_tree.nodes.get("Principled BSDF")
    rgba = (*hex_to_linear(color), 1.0)
    material.diffuse_color = rgba
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Metallic"].default_value = 0
    bsdf.inputs["Roughness"].default_value = roughness
    return material


def build_asset(name, geometry, material, pivot, collection):
    vertices, faces, face_uvs = geometry
    local_vertices = [
        tuple(float(point[axis]) - pivot[axis] for axis in range(3))
        for point in vertices
    ]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(local_vertices, [], faces)
    mesh.update()
    if mesh.validate():
        raise ValueError(f"Invalid mesh geometry in {name}")
    mesh.materials.append(material)
    uv_layer = mesh.uv_layers.new(name="UVMap")
    for face, uvs in zip(mesh.polygons, face_uvs, strict=True):
        face.use_smooth = True
        for loop, uv in zip(face.loop_indices, uvs, strict=True):
            uv_layer.uv[loop].vector = uv
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    return obj


def export_glb(obj, path, color, roughness):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        use_selection=True,
        use_active_scene=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_skins=False,
        export_animations=False,
    )

    # Check the delivered file rather than relying on Blender's pre-export count.
    data = glb_json(path)
    node, = data["nodes"]
    mesh, = data["meshes"]
    primitive, = mesh["primitives"]
    material, = data["materials"]
    position = data["accessors"][primitive["attributes"]["POSITION"]]
    triangles = data["accessors"][primitive["indices"]]["count"] // 3
    size = path.stat().st_size
    pbr = material["pbrMetallicRoughness"]
    if (
        triangles > 6000
        or size >= 300_000
        or material["name"] != obj.name
        or "TEXCOORD_0" not in primitive["attributes"]
        or "NORMAL" not in primitive["attributes"]
        or any(key in node for key in ("translation", "rotation", "scale", "matrix"))
        or not np.allclose(pbr["baseColorFactor"], (*hex_to_linear(color), 1.0))
        or not math.isclose(pbr["roughnessFactor"], roughness, abs_tol=1e-6)
    ):
        raise ValueError(f"Export contract failed for {path}")
    print(f"{path.name}: {triangles} triangles, {size} bytes")
    print(f"  GLTF local bounds: {position['min']} to {position['max']}")


def prepare_reference_preview(body):
    mesh = body.data
    hair_index = next(i for i, mat in enumerate(mesh.materials) if mat.name == "Hair")
    edit = bmesh.new()
    edit.from_mesh(mesh)
    bmesh.ops.delete(
        edit,
        geom=[face for face in edit.faces if face.material_index == hair_index],
        context="FACES",
    )
    edit.to_mesh(mesh)
    edit.free()

    for name, color in (("Uniform shirt", HOOD_COLOR), ("Trousers", TROUSERS_COLOR)):
        material = mesh.materials.get(name)
        bsdf = next(node for node in material.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
        socket = bsdf.inputs["Base Color"]
        for link in list(socket.links):
            material.node_tree.links.remove(link)
        socket.default_value = (*hex_to_linear(color), 1.0)


def preview_camera_and_lights(scene, collection):
    scene.world = bpy.data.worlds.new("Studio")
    background = scene.world.node_tree.nodes["Background"]
    background.inputs["Color"].default_value = (0.24, 0.24, 0.24, 1.0)
    background.inputs["Strength"].default_value = 0.3

    camera = bpy.data.objects.new("Fitting camera", bpy.data.cameras.new("Fitting camera"))
    camera.data.type = "ORTHO"
    collection.objects.link(camera)
    scene.camera = camera

    lights = []
    for name, power, size, color in (
        ("Soft key", 170, 1.02, (1.0, 0.96, 0.90)),
        ("Soft fill", 77, 1.15, (0.88, 0.94, 1.0)),
        ("Hair and cloth edge", 130, 0.73, (0.95, 0.97, 1.0)),
    ):
        data = bpy.data.lights.new(name, "AREA")
        data.energy = power
        data.shape = "DISK"
        data.size = size
        data.color = color
        obj = bpy.data.objects.new(name, data)
        collection.objects.link(obj)
        lights.append(obj)

    return camera, lights


def load_panel(path):
    image = bpy.data.images.load(str(path), check_existing=False)
    image.colorspace_settings.name = "Non-Color"
    width, height = image.size
    rgba = np.empty(width * height * 4, dtype=np.float32)
    image.pixels.foreach_get(rgba)
    bpy.data.images.remove(image)
    return np.flipud(rgba.reshape(height, width, 4))


def write_contact_sheet(paths, output):
    # Assemble the studio renders in scanline order and preserve their sRGB values.
    width, height = PANEL_SIZE
    gutter = 12
    sheet = np.ones((2 * height + 3 * gutter, 2 * width + 3 * gutter, 4), dtype=np.float32)
    sheet[..., :3] = 250 / 255
    x = np.linspace(-1, 1, width, dtype=np.float32)[None, :]
    y = np.linspace(-0.9, 1.1, height, dtype=np.float32)[:, None]
    shade = np.maximum(0, 1.0 - 0.30*x*x - 0.42*y*y)
    background = (np.array([222, 220, 216]) + shade[..., None] * 14.0) / 255
    for index, path in enumerate(paths):
        panel = load_panel(path)
        left = gutter + index % 2 * (width + gutter)
        top = gutter + index // 2 * (height + gutter)
        alpha = panel[..., 3:4]
        composite = panel[..., :3] * alpha + background * (1 - alpha)
        sheet[top:top + height, left:left + width, :3] = np.clip(composite, 0, 1)

    image = bpy.data.images.new("Contact sheet", sheet.shape[1], sheet.shape[0], alpha=False)
    image.colorspace_settings.name = "sRGB"
    image.pixels.foreach_set(np.flipud(sheet).ravel())
    image.filepath_raw = str(output)
    image.file_format = "PNG"
    image.save()
    bpy.data.images.remove(image)


def render_preview(scene, collection, output):
    camera, lights = preview_camera_and_lights(scene, collection)
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = 64
    scene.render.resolution_x, scene.render.resolution_y = PANEL_SIZE
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = -1.72

    views = (
        ("front", 0, (0, -0.035, 1.352), 0.55, 0.026),
        ("three-quarter", 34, (0, -0.035, 1.290), 0.68, 0.070),
        ("back", 180, (0, 0.008, 1.230), 0.76, 0.080),
        ("profile", 90, (0, -0.023, 1.296), 0.65, 0.020),
    )
    with tempfile.TemporaryDirectory(prefix="zimo-panels-") as temp:
        paths = []
        for label, angle, target, scale, elevation in views:
            angle = math.radians(angle)
            out = Vector((math.sin(angle), -math.cos(angle), 0))
            right = Vector((math.cos(angle), math.sin(angle), 0))
            focus = Vector(target)
            camera.location = focus + out * 2.2 + Vector((0, 0, elevation))
            camera.rotation_euler = (focus - camera.location).to_track_quat("-Z", "Y").to_euler()
            camera.data.ortho_scale = scale

            subject = Vector((0, -0.017, 1.32))
            up = Vector((0, 0, 1))
            for light, position in zip(lights, (
                subject + out * 0.85 - right * 0.57 + up * 0.82,
                subject + out * 0.69 + right * 0.72 + up * 0.29,
                subject - out * 0.53 + right * 0.40 + up * 0.68,
            ), strict=True):
                light.location = position
                light.rotation_euler = (subject - position).to_track_quat("-Z", "Y").to_euler()
            path = Path(temp) / f"{label}.png"
            scene.render.filepath = str(path)
            bpy.ops.render.render(write_still=True)
            paths.append(path)
        write_contact_sheet(paths, output)


def run():
    script_dir = Path(__file__).resolve().parent
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reference", type=Path, default=script_dir.parent / "sleeper_ref.glb")
    parser.add_argument("--output", type=Path, default=script_dir)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    args.output.mkdir(parents=True, exist_ok=True)

    scene = bpy.data.scenes.new("Zimo accessory fitting")
    bpy.context.window.scene = scene
    collection = bpy.data.collections.new("Zimo accessories and studio")
    scene.collection.children.link(collection)
    body, rig = import_reference(args.reference)
    source_origins = source_bone_origins(args.reference)

    assets = (
        ("ZimoHair", "zimo-hair.glb", "Head", HAIR_COLOR, 0.9, build_hair),
        ("ZimoHood", "zimo-hood.glb", "Spine2", HOOD_COLOR, 0.92, build_hood),
    )
    with tempfile.TemporaryDirectory(prefix=".zimo-build-", dir=args.output) as staging:
        staging = Path(staging)
        outputs = []
        for name, filename, bone, color, roughness, build in assets:
            x, y, z = source_origins[bone]
            pivot = (x, -z, y)
            rest_head = rig.matrix_world @ rig.data.bones[bone].head_local
            if (rest_head - Vector(pivot)).length > 1e-6:
                raise ValueError(f"Source and Blender disagree on the position of {bone}")
            obj = build_asset(name, build(body), asset_material(name, color, roughness), pivot, collection)
            path = staging / filename
            export_glb(obj, path, color, roughness)
            bpy.data.objects.remove(obj, do_unlink=True)
            mounted, = (obj for obj in import_glb(path) if obj.type == "MESH")
            mounted.location = pivot
            outputs.append(path)
            print(f"  {bone} pivot glTF: {source_origins[bone]}")
            print(f"  {bone} pivot Blender: {pivot}")

        prepare_reference_preview(body)
        sheet = staging / "preview_4view.png"
        render_preview(scene, collection, sheet)
        outputs.append(sheet)
        for path in outputs:
            path.replace(args.output / path.name)


if __name__ == "__main__":
    run()
