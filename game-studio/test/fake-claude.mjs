#!/usr/bin/env node
// Stands in for Claude Code in tests: writes a tiny but real Godot game, one step at a time.
import fs from 'node:fs';
let p = ''; for await (const c of process.stdin) p += c;
const out = (o) => console.log(JSON.stringify(o));
const say = (o) => { out({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Write', input: { file_path: 'x/game.json' } }] } }); out({ type: 'result', subtype: 'success', is_error: false, result: 'done', total_cost_usd: 0.01, ...o }); };
const step = /Step: (.+)\.\n/.exec(p)?.[1];
fs.appendFileSync(`${process.env.STUDIO_HOME}/prompts.log`, `=== ${step}\n${p}\n`);
if (process.env.FAKE === 'limit') { say({ is_error: true, result: 'Claude usage limit reached.' }); process.exit(1); }
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
if (step === 'Research and concept') {
  fs.writeFileSync('game.json', JSON.stringify({ title: `Test ${process.cwd().slice(-5)}`, hook: 'Tap the cube', assets: [{ file: 'a.glb' }, { file: 'b.glb' }, { file: 'c.glb' }] })); fs.writeFileSync('lessons.json', '["Start small"]');
} else if (step === 'Blender models and world') {
  fs.writeFileSync('art/m.py', 'import bpy\nfor n in "abc":\n    bpy.ops.wm.read_factory_settings(use_empty=True)\n    bpy.ops.mesh.primitive_monkey_add()\n    bpy.ops.export_scene.gltf(filepath=f"assets/models/{n}.glb", export_format="GLB", use_selection=True)\n');
  const { execFileSync } = await import('node:child_process'); execFileSync('node', ['studio.mjs', 'blender', 'art/m.py']);
} else if (step === 'Gameplay code') {
  if (!p.includes('did not pass')) fs.writeFileSync('main.gd', 'extends Node3D\nfunc _ready() -> void:\n\tthis is broken\n');
  else fs.writeFileSync('main.gd', `extends Node3D
var cube: Node3D
func _ready() -> void:
	cube = load("res://assets/models/a.glb").instantiate()
	add_child(cube)
	var cam := Camera3D.new()
	cam.position = Vector3(0, 1, 5)
	add_child(cam)
	var sun := DirectionalLight3D.new()
	sun.rotation = Vector3(-0.8, 0.5, 0)
	add_child(sun)
func _process(delta: float) -> void:
	cube.rotate_y(delta * 2.0)
`);
  fs.writeFileSync('main.tscn', '[gd_scene load_steps=2 format=3]\n\n[ext_resource type="Script" path="res://main.gd" id="1"]\n\n[node name="Main" type="Node3D"]\nscript = ExtResource("1")\n');
} else if (step === 'Playtest and fixes') fs.writeFileSync('qa.md', 'ok');
else if (step === 'Store page and builds') { for (const f of ['steam.md', 'appstore.md']) fs.writeFileSync(`store/${f}`, 'text'); for (const f of ['icon.png', 'capsule.png']) fs.writeFileSync(`store/${f}`, png); }
say({});
