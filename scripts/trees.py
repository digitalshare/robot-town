"""Run from the repo root with blender -b -t 2 --factory-startup -P scripts/trees.py."""
import bpy
import json
from math import sin, cos
from random import Random
from mathutils import Vector

rng = Random(17)
models = []
for species in ('oak', 'fir'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    model = dict(vertices=[], faces=[])

    def export(color):
        mesh = bpy.context.object.data
        mesh.calc_loop_triangles()
        offset = len(model['vertices'])
        for v in mesh.vertices:
            x, y, z = bpy.context.object.matrix_world @ v.co
            model['vertices'].append([round(n, 4) for n in (x, z, -y)])
        for tri in mesh.loop_triangles:
            model['faces'].append([color, *(offset + i for i in tri.vertices)])

    def branch(start, end, radius):
        a, b = Vector(start), Vector(end)
        bpy.ops.mesh.primitive_cone_add(vertices=7, radius1=radius, radius2=radius*.38,
            depth=(b-a).length, location=(a+b)/2, rotation=(b-a).to_track_quat('Z', 'Y').to_euler())
        export(0)

    branch((0, 0, 0), (0, 0, 1.95), .155)
    if species == 'oak':
        for i in range(8):
            angle = i * 2.4
            r = .47 if i < 7 else 0
            x, y, z = r*cos(angle), r*sin(angle), 1.23 + .135*i
            if r:
                branch((0, 0, z-.64), (x, y, z), .074)
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=.53, location=(x, y, z))
            for v in bpy.context.object.data.vertices:
                v.co *= rng.uniform(.83, 1.12)
            export(1+i//2)
    else:
        for i in range(5):
            bpy.ops.mesh.primitive_cone_add(vertices=14, radius1=.9-.12*i,
                radius2=.025, depth=1.12, location=(0, 0, 1.08+.31*i), rotation=(0, 0, i*.7))
            for v in bpy.context.object.data.vertices:
                if v.co.z < 0:
                    v.co.z += rng.uniform(-.1, .1)
                    if v.index % 3 == 0:
                        v.co *= .77
            export(5+i)
    models.append(model)

with open('src/town/trees.json', 'w') as out:
    json.dump(models, out, separators=(',', ':'))
    out.write('\n')
