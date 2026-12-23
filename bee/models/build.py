"""
Build every model in the game's own style into one file.

    npm --prefix bee run models

which is `blender -b --factory-startup -P bee/models/build.py`. Needs Blender 4
or later; nothing else. The .glb it writes is checked in, so only somebody
changing a model ever has to run this.
"""

import pathlib
import sys
import time

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True

import characters  # noqa: E402
import kit  # noqa: E402
import nature  # noqa: E402

OUT = HERE.parent / "src" / "assets" / "models" / "bee-models.glb"

start = time.time()
models = {**characters.build(), **nature.build()}
OUT.parent.mkdir(parents=True, exist_ok=True)
kit.write_glb(OUT, models)
print(f"  {time.time() - start:.0f}s -> {OUT}")
