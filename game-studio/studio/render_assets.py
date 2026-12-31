"""Contact sheet of every GLB in a folder: blender -b --python render_assets.py -- <models> <out.png>"""
import glob, math, os, sys
import bpy
from mathutils import Vector

src, out = sys.argv[sys.argv.index('--') + 1:][:2]
files = sorted(glob.glob(os.path.join(src, '**', '*.glb'), recursive=True))[:24]
if not files: sys.exit('No .glb files in assets/models')
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
cols = math.ceil(math.sqrt(len(files) * 1.6)); rows = math.ceil(len(files) / cols)
for i, f in enumerate(files):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f)
    new = [o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in new if o.type == 'MESH' for c in o.bound_box]
    if not pts: continue
    lo = Vector([min(p[a] for p in pts) for a in range(3)]); hi = Vector([max(p[a] for p in pts) for a in range(3)])
    s = 1.5 / max((hi - lo).length * 0.75, 1e-4)
    root = bpy.data.objects.new('slot', None); sc.collection.objects.link(root)
    for o in new:
        if o.parent is None: o.parent = root
    root.scale = (s, s, s)
    c = (lo + hi) / 2
    x, y = (i % cols) * 2 - (cols - 1), -(i // cols) * 2.3 + (rows - 1) * 1.15
    root.location = (x - c.x * s, y - c.y * s, -lo.z * s)
bpy.ops.mesh.primitive_plane_add(size=200)
m = bpy.data.materials.new('floor'); m.use_nodes = True
m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.32, .34, .37, 1)
bpy.context.object.data.materials.append(m)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (.75, .82, .9, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .7
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3; sun.data.angle = .2
sun.rotation_euler = (.7, .25, .5); sc.collection.objects.link(sun)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = max(cols * 2.05, rows * 2.0 * 16 / 9 * .82) + .3
cam.rotation_euler = (math.radians(52), 0, 0); cam.location = Vector((0, 0, .5)) + Vector((0, -math.sin(math.radians(52)), math.cos(math.radians(52)))) * 40
sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = False
sc.render.resolution_x, sc.render.resolution_y = 1280, 720
sc.view_settings.view_transform = 'AgX'
sc.render.filepath = out; bpy.ops.render.render(write_still=True)
