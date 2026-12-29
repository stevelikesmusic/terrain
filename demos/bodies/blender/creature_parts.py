"""Eye, claw, horn, ear membrane, teeth, tongue, eyelid. Unit sized; the page places them on the live body."""
from lib import *

def claw(rings=0,curve=.55,flat=.8,r=.24,n=28,sides=18):
    m=M(); pts=[]; rad=[]
    for i in range(n):
        u=i/(n-1); a=u*curve
        pts.append((0,-(1-math.cos(a))/curve*1.0,math.sin(a)/curve)); 
        q=(1-u)**.72*(1-.12*math.exp(-u*18)); rad.append(max(.004,r*q*(1+rings*.10*max(0,math.sin(u*34))*(1-u))))
    tube(m,pts,rad,sides,col=lambda u:(u,1,0),flat=flat); return m

def eye(N=48,S=64):
    m=M(); rows=[]
    for i in range(N+1):
        t=math.pi*i/N; r=1+.07*math.exp(-(t/.42)**4)
        rows.append([m.add((r*math.sin(t)*math.cos(2*math.pi*k/S),r*math.sin(t)*math.sin(2*math.pi*k/S),r*math.cos(t)),(0,1,0),(k/S,i/N)) for k in range(S)])
    m.grid([list(r) for r in rows],True); return m

def lid():
    """Half shell with a thick rolled rim, hinged on x. Covers y>0 when closed over +z."""
    m=M(); rows=[]; S=40; prof=[]
    for i in range(20): prof.append((1.05+.05*math.sin(i/19*math.pi*.5),math.pi*(1-i/19)))      # outer, back->rim
    for i in range(9):  a=i/8*math.pi; prof.append((1.10-.045*(1-math.cos(a)),-.055*math.sin(a)-0.0)) # rolled rim
    for i in range(8):  prof.append((1.012,math.pi*.35*i/7))
    for r,th in prof:
        row=[]
        for k in range(S+1):
            ph=math.pi*k/S; x=math.cos(ph); s=math.sin(ph)
            row.append(m.add((r*x,r*s*math.sin(th),r*s*math.cos(th)),(0,1,0),(k/S,0)))
        rows.append(row)
    m.grid(rows); return m

def ear(U=120,V=44):
    """Bat/fin-like fan: ribs carry a thin membrane. Colour R=rib, G=distance out, B=across."""
    m=M(); ribs=5; fr=[]; bk=[]
    def pt(u,v):
        ang=math.radians(-58+112*u)
        cell=u*(ribs-1); d=abs(cell-round(cell))*2
        L=(.34+.70*math.sin(math.pi*(.10+.84*u**.9))**.9)*(1-.085*(1-math.cos(math.pi*d))*.5*min(1,v*1.5)*(1 if 0<u<1 else 0))
        w=v**.9*L
        stem=.15*(1-v)**2.2
        bow=.16*math.sin(v*2.2)*(u-.35)                      # leading edge sweeps, no straight cuts
        x=math.sin(ang)*w+(u-.5)*2*stem+bow*L; y=math.cos(ang)*w*1.02
        cup=.46*v*(1-v*.62)*(1-(2*u-1)**2)-.05*v*v
        bil=.040*math.sin(math.pi*d*.5)**2*math.sin(v*2.8)
        curl=.16*v**4*(.4+u*.6)
        wd=.10+.16*(1-v); rib=max(0,1-(d/wd)**2) if d<wd else 0
        edge=max(0,1-min(u,1-u)/.035)                          # fleshy rolled rim on both sides
        return Vector((x,y,-cup-bil+curl+.010*math.sin(u*27+v*8)*v)),max(rib,edge)
    for j in range(V+1):
        v=j/V; a=[];b=[]
        for i in range(U+1):
            u=i/U; p,rib=pt(u,v); t=(.004+.020*rib*(1-.72*v)+.075*(1-v)**4)
            if j==V or i in(0,U): t*=.35
            a.append(m.add(p+Vector((0,0,t)),(rib,v,u),(u,v))); b.append(m.add(p-Vector((0,0,t)),(rib,v,u),(u,v)))
        fr.append(a); bk.append(b)
    m.grid(fr); m.grid([list(reversed(r)) for r in bk])
    rim=[(fr[j][0],bk[j][0]) for j in range(V+1)]+[(fr[V][i],bk[V][i]) for i in range(1,U+1)]+[(fr[j][U],bk[j][U]) for j in range(V-1,-1,-1)]
    for (a,b),(c,d) in zip(rim[:-1],rim[1:]): m.f.append((a,b,d,c))
    return m

def tongue():
    m=M(); rows=[]; n=26; S=24
    for i in range(n):
        u=i/(n-1); w=.30*(1-(max(0,u-.72)/.28)**2.4)**.5 if u<1 else .004; w=max(w,.004)*(.8+.2*u); h=.11*(1-.35*u)*min(1,w/.12)
        r=[]
        for k in range(S):
            a=2*math.pi*k/S; x=math.cos(a)*w; y=math.sin(a)*h
            if y>0: y-=h*.55*math.exp(-(x/.055)**2)
            r.append(m.add((x,y+.10*math.sin(u*2.6),u),(u,1,0),(k/S,u)))
        rows.append(r)
    m.grid(rows,True); m.f.append(tuple(rows[-1])); m.f.append(tuple(reversed(rows[0]))); return m

def build(out):
    reset()
    commit('claw',claw(),solid=True); commit('horn',claw(1,.9,1.0,.30),solid=True); commit('tooth',claw(0,.25,.85,.34),solid=True)
    commit('eye',eye(),solid=True); commit('lid',lid()); commit('ear',ear()); commit('tongue',tongue(),solid=True)
    export(out+'/creature.glb')
    reset(); lo=dict(n=9,sides=8)
    commit('claw',claw(**lo),solid=True); commit('horn',claw(1,.9,1.0,.30,**lo),solid=True); commit('tooth',claw(0,.25,.85,.34,n=5,sides=6),solid=True)
    commit('eye',eye(24,32),solid=True); commit('lid',lid()); commit('ear',ear(48,14)); commit('tongue',tongue(),solid=True)
    export(out+'/creature_low.glb')
