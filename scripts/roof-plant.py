"""Build the cooling plant mesh. Run blender -b -t 2 -P scripts/roof-plant.py."""
import bpy
import json
from math import pi

bpy.ops.wm.read_factory_settings(use_empty=True)
parts = []


def export(color):
    obj = bpy.context.object
    mesh = obj.data
    mesh.calc_loop_triangles()
    vertices = []
    for v in mesh.vertices:
        x, y, z = obj.matrix_world @ v.co
        vertices.extend(round(n, 4) for n in (x, z, -y))
    parts.append([color, vertices, [i for tri in mesh.loop_triangles for i in tri.vertices]])


def plate(center, size, color):
    bpy.ops.mesh.primitive_cube_add(location=center, size=1)
    obj = bpy.context.object
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bevel = obj.modifiers.new('Chamfer', 'BEVEL')
    bevel.width = .025
    bevel.segments = 1
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    export(color)


plate((0, 0, .47), (2.4, 2.1, .94), '7b909e')
plate((0, 0, .07), (2.5, 2.2, .14), '293d48')
plate((0, 0, .92), (2.48, 2.16, .13), 'cfdee2')
for side in [-1, 1]:
    for i in range(5):
        plate((0, side * 1.05, .22 + i * .132), (2.06, .09, .085), '233b49')
bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=.84, depth=.07, location=(0, 0, .99))
export('152432')
bpy.ops.mesh.primitive_torus_add(major_segments=32, minor_segments=6, major_radius=.87, minor_radius=.06, location=(0, 0, 1.04))
export('506878')
for i in range(3):
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=.08, depth=2.7, location=(1.3, 0, .24 + i*.22), rotation=(pi/2, 0, 0))
    export('ce7435')
with open('src/buildings/cooling.json', 'w') as out:
    json.dump(parts, out, separators=(',', ':'))
    out.write('\n')
