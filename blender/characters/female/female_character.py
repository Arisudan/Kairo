"""Build editable Female character source (MPFB2 + Rigify + 19 Actions)."""
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "blender", "characters", "shared"))

from rig_common import build_and_save_character

if __name__ == "__main__":
    build_and_save_character("female", ROOT)
