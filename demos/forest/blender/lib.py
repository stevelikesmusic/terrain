"""Mesh helpers. All generators work in three.js space (y up, +z forward); commit() converts."""
import bpy, math, random
import numpy as np
from mathutils import Vector, noise

class M:
    def __init__(s): s.v=[]; s.f=[]; s.c=[]; s.uv=[]; s.n=[]
    def add(s,p,c=(0,1,0),uv=(0,0),n=None):
        s.v.append(tuple(p)); s.c.append(tuple(c)); s.uv.append(uv); s.n.append(n); return len(s.v)-1
    def grid(s,rows,wrap=False):
        for a,b in zip(rows[:-1],rows[1:]):
            m=len(a)
            for i in range(m if wrap else m-1):
                j=(i+1)%m; s.f.append((a[i],a[j],b[j],b[i]))
    def merge(s,o,fn=lambda p:p,nfn=None):
        k=len(s.v); s.v+=[tuple(fn(Vector(p))) for p in o.v]; s.c+=o.c; s.uv+=o.uv
        s.n+=[(tuple((nfn or (lambda q:q))(Vector(n))) if n else None) for n in o.n]
        s.f+=[tuple(i+k for i in f) for f in o.f]

def frame(t,up=Vector((0,1,0))):
    t=t.normalized()
    if abs(t.dot(up))>.98: up=Vector((1,0,0))
    x=up.cross(t).normalized(); return x,t.cross(x)

def tube(m,pts,radii,sides=8,col=None,flat=1.0,cap=True,uvs=1.0,disp=None):
    pts=[Vector(p) for p in pts]; rows=[]; n=len(pts); up=Vector((0,1,0)); L=0
    x=None
    for i,p in enumerate(pts):
        t=(pts[min(i+1,n-1)]-pts[max(i-1,0)]).normalized()
        if x is None: x,y=frame(t)
        else:
            x=(x-t*x.dot(t)).normalized(); y=t.cross(x)
        if i: L+=(p-pts[i-1]).length
        u=i/(n-1); c=col(u) if callable(col) else (col or (0,1,.5)); r=[]
        for k in range(sides):
            a=2*math.pi*k/sides; rr=radii[i]*(1+(disp(u,a) if disp else 0))
            r.append(m.add(p+x*math.cos(a)*rr+y*math.sin(a)*rr*flat,c,(k/sides*uvs,L)))
        rows.append(r)
    m.grid(rows,True)
    if cap: m.f.append(tuple(rows[-1])); m.f.append(tuple(reversed(rows[0])))

def leaf(m,pts,width,side,fold=.25,cols=3,col=None,ripple=0,phase=0):
    """Leaf surface along pts; width(u); side = lateral axis hint; folded about the midrib."""
    pts=[Vector(p) for p in pts]; n=len(pts); rows=[]
    for i,p in enumerate(pts):
        t=(pts[min(i+1,n-1)]-pts[max(i-1,0)]).normalized(); u=i/(n-1)
        s=(side-t*side.dot(t)).normalized(); nn=t.cross(s)
        if nn.y<0: nn=-nn
        w=width(u); r=[]
        for k in range(cols):
            q=k/(cols-1)*2-1
            z=abs(q)*w*fold+ripple*math.sin(u*23+phase+q*2)*abs(q)*w
            c=col(u,q) if col else (u,1,0)
            r.append(m.add(p+s*q*w+nn*z,c,(q*.5+.5,u)))
        rows.append(r)
    m.grid(rows)

def commit(name,m,normals=False,solid=False):
    me=bpy.data.meshes.new(name)
    me.from_pydata([(x,-z,y) for x,y,z in m.v],[],m.f); me.update()
    if solid:                                                   # closed forms: make every face point outward
        import bmesh
        bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
    me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    ca=me.color_attributes.new('Col','FLOAT_COLOR','POINT')
    ca.data.foreach_set('color',np.array([(*c,1) for c in m.c],dtype=np.float32).ravel())
    uvl=me.uv_layers.new(name='UVMap'); li=np.empty(len(me.loops),dtype=np.int32); me.loops.foreach_get('vertex_index',li)
    uvl.data.foreach_set('uv',np.array(m.uv,dtype=np.float32)[li].ravel())
    if normals:
        base=[tuple(v.normal) for v in me.vertices]
        me.normals_split_custom_set_from_vertices([((n[0],-n[2],n[1]) if n else base[i]) for i,n in enumerate(m.n)])
    ob=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(ob); return ob

def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
def export(path):
    bpy.ops.export_scene.gltf(filepath=path,export_format='GLB',export_yup=True,export_materials='NONE',
        export_vertex_color='ACTIVE',export_active_vertex_color_when_no_material=True,export_normals=True,export_animations=False)
def fbm(p,o=4,f=1.0):
    a=1;s=0
    for _ in range(o): s+=a*noise.noise(Vector(p)*f); f*=2.03; a*=.5
    return s
