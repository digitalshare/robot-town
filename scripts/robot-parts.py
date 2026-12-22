"""Regenerate the articulated shells with blender -b -t 2 -P scripts/robot-parts.py."""
import bpy
import json

bpy.ops.wm.read_factory_settings(use_empty=True)
parts = {}


def shell(part, color, center, size, bevel):
    # Author in town coordinates. Objects are relative to their joint pivot.
    x, y, z = center
    w, h, d = size
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, -z, y))
    obj = bpy.context.object
    obj.scale = w, d, h
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    modifier = obj.modifiers.new('Edge radius', 'BEVEL')
    modifier.width = bevel
    modifier.segments = 2 if bevel > .05 else 1
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    mesh = obj.data
    mesh.calc_loop_triangles()
    vertices = []
    for v in mesh.vertices:
        x, y, z = obj.matrix_world @ v.co
        vertices.extend(round(n, 4) for n in (x, z, -y))
    faces = [i for tri in mesh.loop_triangles for i in tri.vertices]
    parts.setdefault(part, []).append([color, vertices, faces])


white, steel, black = 'e4edf2', '617585', '152433'
shell('helmet', white, (0, 0, 0), (.78, .46, .61), .12)
shell('helmet', black, (0, 0, .247), (.71, .33, .19), .077)
shell('chest', steel, (0, 0, 0), (.65, .55, .48), .07)
shell('chest', white, (0, .05, .07), (.73, .43, .47), .09)
shell('chest', black, (0, .07, .302), (.35, .12, .03), .01)
shell('chest', black, (0, .01, -.29), (.5, .42, .18), .04)
for i in range(3):
    shell('chest', steel, (0, .12 - i*.11, -.38), (.41, .037, .04), .01)
shell('arm', steel, (0, -.16, 0), (.14, .32, .14), .03)
shell('arm', white, (0, -.05, 0), (.215, .24, .26), .05)
shell('wrist', white, (0, -.12, 0), (.18, .24, .21), .045)
shell('wrist', black, (0, -.25, 0), (.16, .09, .17), .02)
shell('thigh', steel, (0, -.14, 0), (.21, .31, .22), .04)
shell('shin', white, (0, -.14, 0), (.24, .25, .27), .04)
shell('shin', black, (0, -.29, .05), (.285, .14, .43), .04)
shell('crawler', black, (0, 0, 0), (1.26, .38, 1.12), .12)
shell('crawler', white, (0, .24, 0), (1.12, .34, 1.04), .07)
for sign in (-1, 1):
    shell('helmet', steel, (sign*.39, 0, -.025), (.09, .23, .23), .03)
    shell('crawler', steel, (sign*.5, .43, -.16), (.12, .18, .71), .03)
with open('src/interior/robotParts.json', 'w') as out:
    json.dump(parts, out, separators=(',', ':'))
    out.write('\n')
