# Godot 4 project rules
- `project.godot`, `export_presets.cfg` and `studio.mjs` already exist. You may add settings, input actions and autoloads to `project.godot`; keep the presets.
- The main scene is `res://main.tscn`. Scripts are typed GDScript in `scripts/`. Prefer small scenes built in code over large hand-written `.tscn` files, which break easily.
- Load models with `load("res://assets/models/x.glb").instantiate()`. Use the models you made; a game made of grey boxes is not finished.
- **Autopilot:** when `OS.get_cmdline_user_args().has("--autoplay")`, the game skips the title after one second and plays itself well enough to show real gameplay for 20 seconds. Playtests and store screenshots depend on it.
- Look: `WorldEnvironment` with a sky or gradient, ACES or AgX tonemapping, soft shadows, glow used lightly, and a coloured key light with a cool fill. The renderer is Mobile, so SSAO, SSR and SDFGI are not available.
- Interface: one `Theme` resource, large rounded controls, anchors rather than fixed positions, and `DisplayServer.get_display_safe_area()` for notches.
- Sound: write 16-bit mono WAV files from a script (`node studio.mjs blender art/sound.py` runs any Python, with the `wave` and `numpy` modules) or synthesise with `AudioStreamWAV`. Layer noise and pitch sweeps for effects, and a short looping tune with bass, chords and melody. Mix music well below the effects.
- Save progress in `user://save.json`.
- Common errors: a typed variable assigned from an untyped expression needs an explicit type; `await` inside `_ready` can outlive the node; signals connect with `signal.connect(callable)`.
