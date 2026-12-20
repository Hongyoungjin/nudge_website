Fixture for the ALOHA2 scene hook (T053 delivers the real files).
Copy `model/` to `models/aloha-scene-dummy/`, `nudge-scene.json` to `data/`, and add `"scene":"data/nudge-scene.json"` to `data/nudge.json`.
The viewer then draws a table slab and a yellow capsule next to the robot with the same light and shadows.
Remove the three copies afterwards. The pose file holds one entry per frame of data/nudge.json (235) with 12 numbers per geom.
