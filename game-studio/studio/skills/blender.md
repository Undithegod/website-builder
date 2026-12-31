# Blender assets
- Write scripts in `art/*.py` and run them with `node studio.mjs blender art/<name>.py`. Start with `bpy.ops.wm.read_factory_settings(use_empty=True)`.
- Export each model on its own as `assets/models/<name>.glb` with `bpy.ops.export_scene.gltf(filepath=..., export_format='GLB', use_selection=True, export_apply=True)`. Real-world metres, origin at the base centre, front facing -Y in Blender.
- Never leave raw primitives. Bevel edges (Bevel modifier, 2 to 3 segments, weighted normals), vary silhouettes, add secondary shapes and small details. Smooth-shade curved surfaces.
- Materials: Principled BSDF only, using the palette from `game.json`, with different roughness per material. For patterns, paint a texture with numpy into `bpy.data.images.new(...)`, save it as PNG and use it as an Image Texture so that it survives export. Procedural shader nodes do not export.
- Characters: build from joined, subdivided meshes with clear proportions and a face. Animate with an armature or by parts, one action per clip, and export with `export_animations=True`.
- Budget: hero 5k to 15k triangles, prop 300 to 3k.
- Run `node studio.mjs assets`, look at `captures/assets.png`, and improve anything that looks like a plain box.
