"""Generate tower and rotor geometry with Blender in background mode."""
import bpy
import json
from math import pi, sin, cos

bpy.ops.wm.read_factory_settings(use_empty=True)
parts = {'tower': [], 'rotor': []}


def emit(group, color):
    obj = bpy.context.object
    mesh = obj.data
    mesh.calc_loop_triangles()
    verts = []
    for v in mesh.vertices:
        x, y, z = obj.matrix_world @ v.co
        verts.extend(round(n, 4) for n in (x, z, -y))
    parts[group].append([color, verts, [i for t in mesh.loop_triangles for i in t.vertices]])


def taper(z, bottom, top, length, color):
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=bottom, radius2=top,
                                    depth=length, location=(0, 0, z))
    emit('tower', color)


taper(.36, 2.4, 2.1, .72, '586b76')
taper(10, .91, .45, 19.8, 'e6f2ed')
taper(1.6, .94, .89, 1.9, '19516a')
taper(2.65, .9, .89, .2, '42d6dc')
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, .35, 20))
bpy.context.object.scale = (1.68, 4, 1.65)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
edge = bpy.context.object.modifiers.new('Rounded housing', 'BEVEL')
edge.width = .38
edge.segments = 3
bpy.ops.object.modifier_apply(modifier=edge.name)
emit('tower', 'bfcfd7')
bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=.85)
emit('rotor', 'dbe4ee')

# Loft each twisted airfoil from the root to a swept, striped tip.
for n in range(3):
    angle = 2 * pi * n / 3
    sections = [(.5, .46, 0), (2.6, 1.18, .1), (8.9, .64, .58),
                (9.55, .58, .7), (10.15, .49, .84), (11, .14, 1.1)]
    for j, (start, end) in enumerate(zip(sections, sections[1:])):
        vertices, faces = [], []
        for radius, width, sweep in [start, end]:
            pitch = .6 - .05 * radius
            for k in range(8):
                a = pi * k / 4
                x = sweep + cos(a) * width * .5
                y = width * (.11 * sin(a) + .5 * cos(a) * pitch)
                vertices.append((x*cos(angle)-radius*sin(angle), y, x*sin(angle)+radius*cos(angle)))
        for k in range(8):
            m = (k+1) % 8
            faces.append((k, m, m+8, k+8))
        if j == 4:
            faces.append(tuple(range(8, 16)))
        mesh = bpy.data.meshes.new('Airfoil')
        mesh.from_pydata(vertices, [], faces)
        obj = bpy.data.objects.new('Blade', mesh)
        bpy.context.collection.objects.link(obj)
        bpy.context.view_layer.objects.active = obj
        emit('rotor', 'ef643d' if j in (2, 4) else 'f2f6fa')
with open('src/town/turbine.json', 'w') as out:
    json.dump(parts, out, separators=(',', ':'))
    out.write('\n')
