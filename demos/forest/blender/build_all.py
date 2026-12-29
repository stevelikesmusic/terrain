import sys,os; here=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,here)
import creature_parts,plants,skin_texture,leaf_texture
out=os.path.join(here,'..','public','gen'); os.makedirs(out,exist_ok=True)
only=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['parts','plants','skin','leaf']
if 'parts' in only: creature_parts.build(out)
if 'plants' in only: plants.build(out); plants.build_low(out)
if 'leaf' in only: leaf_texture.build(out)
if 'skin' in only: skin_texture.build(out)
