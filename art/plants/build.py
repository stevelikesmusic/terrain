"""Writes the plant models and the leaf picture:
  Blender --background --factory-startup --python art/plants/build.py
"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
sys.dont_write_bytecode = True
import leaf_texture, plants
out = os.path.join(here, '..', '..', 'client', 'public', 'plants')
os.makedirs(out, exist_ok=True)
plants.build(out)
plants.build_low(out)
leaf_texture.build(out)
