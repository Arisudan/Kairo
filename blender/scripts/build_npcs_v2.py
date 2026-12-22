"""Build 4 distinct MPFB2 + Rigify NPC archetype .blend sources."""
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "blender", "characters", "shared"))

from rig_common import build_and_save_character  # noqa: E402

if __name__ == "__main__":
    for key in ("npc_male_eng", "npc_female_res", "npc_male_senior", "npc_female_casual"):
        build_and_save_character(key, ROOT)
