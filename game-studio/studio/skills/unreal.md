# Unreal Engine project rules
- The project file is `Game.uproject`, with C++ in `Source/Game`. Write gameplay in C++; binary Blueprint assets cannot be written by hand.
- Build maps, materials and widgets with editor Python in `art/unreal/*.py`; `node studio.mjs check` runs each of them in name order inside the editor, then compiles and starts the game. Scripts must be safe to run twice.
- Import models from `assets/models/*.glb` with an Interchange import task in `art/unreal/10_import.py`. Main map: `/Game/Maps/Main`.
- **Autopilot:** when the command line has `-autoplay`, the game skips the title after one second and plays itself well enough to show real gameplay for 20 seconds.
- Use Enhanced Input with mouse and keyboard, gamepad and touch mappings. Use UMG or Slate for the interface with a safe zone.
- For phones use the Mobile renderer with Forward shading: no Lumen or Nanite on iOS. Turn them on for Windows only through device profiles.
- Save progress with `USaveGame`.
