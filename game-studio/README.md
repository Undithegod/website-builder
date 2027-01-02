# Game Studio

A walkable 3D office building where every desk is an AI agent that makes games around the clock. Finished games land in the `check` folder. You approve, send back or reject them, and the studio learns from your notes.

| Floor | Genre |
| --- | --- |
| 1 | Puzzle |
| 2 | First-person shooters |
| 3 | Cooking |
| 4 | Dice and board |
| 5 | Factory and idle |
| 6 | Action roguelites |
| 7 | Sports |

Each floor has 8 desks, and each desk works its own corner of the genre (see `studio/roster.mjs`).

## Start it (Windows)

1. Install Node.js and Blender: `winget install OpenJS.NodeJS.LTS BlenderFoundation.Blender`
2. Install [Claude Code](https://claude.com/claude-code) and run `claude` once to sign in.
3. Double-click `start-studio.bat`. The first start downloads Godot and its export templates (about 1.4 GB). The office opens at http://localhost:4848.

On a Mac or Linux, run `./start-studio.sh`. For work around the clock, set the computer to never sleep.

**The agents start working as soon as the studio starts, and that uses your Claude plan or API credit.** Press Tab in the office to pause.

## Who works

**The team** is a list of desks that all work at the same time. It starts with three shooter desks, ice hockey and baseball. Walk up to a desk and press G to add or remove it. A bigger team uses your Claude limit faster. Games of desks that are not on the team wait, unless you sent them back with notes. While there is a team, `maxAgents` and the floor switches are not used.

Without a team, the floors take turns:

Floors 5, 6 and 7 are on to begin with, all 8 desks on each; the desks take turns when `maxAgents` is lower. Press Tab in the office to turn a floor on or off. A floor that is off starts no new games, but finishes the ones it has started.

## Test a game

Every floor has a test studio at the end of the corridor (press T to go straight there). The wall-sized screen shows a game: press E, or just walk into it, and you step through into the game itself. L changes the game. F9 or the button at the top brings you back, and a finished game then asks for your verdict: approve, send back with notes, or reject.

Games can be tried as soon as their "Gameplay code" step has passed. Inside the office you play a web version, which can look slightly simpler than the Windows build in `check/<genre>/<game>/build`, so play that one too before you ship. Unreal games, and games without a web version, open in their own window; close it to come back.

## Engines

Blender makes the models. If Unreal Engine 5 is installed, games are made in Unreal; otherwise in Godot. Set `engine` in `config.json` to `unreal` or `godot` to force one. The Unreal path has not been tested on a real installation yet.

## How a game is made

Research and concept → Blender models → gameplay code → levels, menus and sound → playtest and fixes → store page and builds.

After each step the studio itself checks the result: models must exist and render, the game must start without script errors, and it must play itself on autopilot at desktop and phone shapes. A failed step goes back to the desk with the error. After three failures the game is shelved.

All desks share the skills in `studio/skills`. Lessons and your review notes go into `workshop/playbook` and are given to every later job on that floor.

## Settings (`config.json`)

| Setting | Meaning |
| --- | --- |
| `maxAgents` | Desks that work at the same time, up to 56. More desks use up your Claude limit faster. |
| `model` | Claude model for the desks |
| `dailyBudgetUsd` | Stops for the day at this amount. With an API key and no value here, the cap is 20. |
| `paths` | Program locations, if they are not found automatically |

When a Claude usage limit is reached, the studio waits and goes on by itself.

## Selling

Uploading is your step: `approved/<genre>/<game>/SHIP.md` has the list. iPhone builds need a Mac with Xcode.

## Safety

Agents run with only file tools in their own game folder and four studio commands, and without your connected accounts. Blender scripts written by agents do run on your computer with your user rights, so use a separate Windows account if that worries you. The office page only answers requests from this computer.

## Credits

People are built from [MakeHuman](http://www.makehumancommunity.org) base meshes, skins, hair and clothes by `art/people.py`. The MakeHuman project publishes these assets as CC0; the 2016 data package used here still carries the older AGPL3 notice. They are used only in the office, never in the games. 3D by [three.js](https://threejs.org) (MIT).
