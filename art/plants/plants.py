"""Plants, trees, rocks. Vertex colour: R = wind flex, G = occlusion, B = part (0 leaf, .5 stem, 1 accent)."""
from lib import *
R=random.Random(7)
def arc(base,yaw,length,rise,droop,n):
    d=Vector((math.cos(yaw),0,math.sin(yaw))); p=[];x=Vector(base);a=rise
    for i in range(n):
        p.append(x.copy()); x=x+(d*math.cos(a)+Vector((0,1,0))*math.sin(a))*(length/(n-1)); a-=droop/(n-1)
    return p,Vector((-math.sin(yaw),0,math.cos(yaw)))

def grass(n,h,spread,w,seg=4):
    m=M()
    for i in range(n):
        a=R.uniform(0,6.28); r=spread*R.random()**.6; hh=h*R.uniform(.55,1.15)
        p,s=arc((math.cos(a)*r,-.01,math.sin(a)*r),a+R.uniform(-1.2,1.2),hh,R.uniform(1.15,1.5),R.uniform(.5,1.5),seg)
        ww=w*R.uniform(.7,1.2); tw=R.uniform(-.8,.8); s=(s+Vector((math.cos(a),0,math.sin(a)))*tw).normalized(); v=R.random()*.25
        rows=[]
        for k,q in enumerate(p):
            u=k/(seg-1); c=(u,.35+.65*u,v)
            if k==seg-1: rows.append([m.add(q,c,(.5,1))])
            else:
                hw=ww*(1-u*.65)*(.75+.25*min(1,u*4)); rows.append([m.add(q-s*hw,c,(0,u)),m.add(q+s*hw,c,(1,u))])
        for A,B in zip(rows[:-1],rows[1:]): m.f.append((A[0],A[1],B[1],B[0]) if len(B)==2 else (A[0],A[1],B[0]))
    return m

def fern(fronds=11,L=.85,n=22,seg=5,cols=3):
    m=M()
    for f in range(fronds):
        yaw=f*2.399+R.uniform(-.2,.2); l=L*R.uniform(.7,1.1)
        p,s=arc((0,0,0),yaw,l,R.uniform(.95,1.3),R.uniform(1.4,2.0),n)
        tube(m,p,[.011*(1-i/n)+.002 for i in range(n)],5 if seg>3 else 3,col=lambda u:(u*.8,.4+.6*u,.5),cap=False)
        for i in range(3,n):
            u=i/(n-1); w=l*.30*math.sin(math.pi*(u*.86+.12))**.8
            t=(p[min(i+1,n-1)]-p[i-1]).normalized(); up=s.cross(t); up=up if up.y>0 else -up
            for sd in(-1,1):
                d=(s*sd+t*.55+up*.12).normalized(); q=[p[i]+d*w*k/(seg-1)-Vector((0,1,0))*w*.22*(k/(seg-1))**2 for k in range(seg)]
                leaf(m,q,lambda x:l*(.021 if seg>3 else .040)*math.sin(math.pi*(x*.88+.12))**.7+.0008,t,.35,cols,col=lambda x,z:(u*.8+x*.15,.45+.55*u*(.6+.4*x),.05*abs(z)))
    return m

def trunk(H=6.2,seed=1,spread=1.0,rise=1.0,limbs=6):
    rr=random.Random(seed); m=M(); tips=[]
    n=18; bend=rr.uniform(.4,.9); yaw=rr.random()*6
    # Straight as high as a creature reaches, where the rules stop it on the plant's own spot. It bends above that.
    def lean(u): y=H*.55*u-.3; s=max(0,min(1,(y-1.4)/(H*.55-.3-1.4))); return bend*math.sin(u*2.4)*s*s*(3-2*s)
    P=[Vector((math.cos(yaw)*lean(i/(n-1)),H*.55*i/(n-1)-.3,math.sin(yaw)*lean(i/(n-1)))) for i in range(n)]
    tube(m,P,[.17+.30*math.exp(-i*.55)+.06*(1-i/n) for i in range(n)],22,col=(0,1,.5),uvs=2,cap=False,
         disp=lambda u,a:.42*math.exp(-u*7)*max(0,math.sin(a*5+u*3))+.05*math.sin(a*3+u*9))
    for b in range(limbs):
        a=b*1.047*2.0+rr.uniform(-.3,.3); st=P[-1-rr.randint(0,5)] if b else P[-1]; l=H*rr.uniform(.30,.50)*spread; k=12; q=[]
        for i in range(k):
            u=i/(k-1); out=l*.95*u**.9; q.append(st+Vector((math.cos(a+u*.5)*out,l*.75*rise*(u**1.5)+.12*math.sin(u*7+b),math.sin(a+u*.5)*out)))
        tube(m,q,[.12*(1-u)**.8+.03 for u in [i/(k-1) for i in range(k)]],9,col=(0,.8,.5)); tips.append((q[-1],rr.uniform(1.1,1.75)))
    tips.append((P[-1]+Vector((0,H*.34,0)),1.7)); return m,tips

def canopy(tips,cards=150,size=.62,seed=1,seg=2,flat=.66):
    """Crown of curved spray cards (see leaf_texture.py): an outer shell plus darker cards inside for depth."""
    rr=random.Random(seed+50); m=M(); cen=sum((t[0] for t in tips),Vector())/len(tips)
    for c,rad in tips:
        for i in range(max(6,int(cards*rad*rad/2))):
            inner=i%4==0; z=rr.uniform(-.55,1); a=rr.random()*6.2832; s=math.sqrt(max(0,1-z*z)); d=Vector((s*math.cos(a),z,s*math.sin(a)))
            lump=1+.20*fbm(d*2.1+c,2); rd=rad*lump*(rr.uniform(.25,.6) if inner else rr.uniform(.70,1.0)); p=c+Vector((d.x*rd,d.y*rd*flat,d.z*rd))
            nrm=(d+(p-cen).normalized()*.5+Vector((0,.25,0))).normalized()
            t=(d*.55+Vector((rr.uniform(-1,1),rr.uniform(-.9,.45),rr.uniform(-1,1)))).normalized(); sd=t.cross(nrm+Vector((rr.uniform(-.6,.6),rr.uniform(-.3,.3),rr.uniform(-.6,.6)))).normalized()
            up=sd.cross(t); up=up if up.dot(d)>0 else -up; l=size*rr.uniform(.75,1.25); w=l*.5; v=rr.random()*.25
            ao=max(.16,min(1,(.50+.50*z)*(.42 if inner else 1)*(rd/rad)**.6+.08)); rows=[]
            for k in range(seg+1):
                u=k/seg; q=p+t*l*(u-.35)-up*l*.26*u*u; row=[]
                for e in(-1,0,1) if seg>1 else (-1,1): row.append(m.add(q+sd*w*e-up*abs(e)*w*.30,(.4+.5*u,ao,v),(e*.5+.5,u),tuple((nrm+sd*e*.35+t*(u-.5)*.3).normalized())))
                rows.append(row)
            m.grid(rows)
    return m
def vines(tips,seed=1):
    """Hanging strings of small leaves, from the undersides of a crown."""
    rr=random.Random(seed+90); m=M()
    for c,rad in tips:
        for k in range(3):
            a=rr.random()*6.28; p=c+Vector((math.cos(a)*rad*.7,-rad*.25,math.sin(a)*rad*.7)); L=rr.uniform(.7,2.0)
            q=[p+Vector((.06*math.sin(i*.9+k),-L*i/9,.06*math.cos(i*.7+k))) for i in range(10)]
            tube(m,q,[.010]*10,3,col=lambda u:(.3+.6*u,.6,.05),cap=False)
            for i in range(1,10):
                for sgn in(-1,1):
                    d=Vector((sgn*math.cos(a+i),-.7,sgn*math.sin(a+i))).normalized(); leaf(m,[q[i],q[i]+d*.06,q[i]+d*.13],lambda u:.04*math.sin(math.pi*(u*.85+.12)),Vector((-d.z,0,d.x)),.2,2,col=lambda u,z:(.3+.6*i/10,.7,.08))
    return m

def bigleaf(n=8,L=.62,seg=9,cols=5):
    m=M()
    for f in range(n):
        yaw=f*2.399+R.uniform(-.3,.3); st=L*R.uniform(.5,1.1); p,s=arc((0,0,0),yaw,st,R.uniform(1.0,1.42),.5,6)
        tube(m,p,[.016-.006*i/5 for i in range(6)],5,col=lambda u:(u*.35,.35+.4*u,.5),cap=False)
        l=L*R.uniform(.75,1.15); q,s=arc(p[-1],yaw,l,R.uniform(-.05,.35),R.uniform(.9,1.5),seg)
        leaf(m,q,lambda u:l*.40*(math.sin(math.pi*min(1,u**.62*.97+.03))**.75)+.001,s,R.uniform(.15,.4),cols,
             col=lambda u,z:(.35+u*.55,.6+.4*u,.06*(1-abs(z))),ripple=.05,phase=R.random()*6)
    return m

def bellflower(n=7,H=.55,ring=8,rows_=4):
    """A clump of stems hung with bells. Part 1 is the bells."""
    m=M()
    for f in range(n):
        yaw=f*2.399; h=H*R.uniform(.6,1.15); p,s=arc((R.uniform(-.05,.05),0,R.uniform(-.05,.05)),yaw,h,1.45,R.uniform(.7,1.5),8)
        tube(m,p,[.008-.004*i/7 for i in range(8)],3,col=lambda u:(u*.9,.4+.6*u,.5),cap=False)
        for k in range(2):
            q,s2=arc((0,0,0),yaw+k*.7,H*.45,R.uniform(.7,1.2),1.4,5); leaf(m,q,lambda u:.036*math.sin(math.pi*(u*.9+.08)),s2,.3,3,col=lambda u,z:(u*.6,.4+.6*u,0))
        for k in range(R.randint(3,5)):
            b=p[max(3,7-k)]; size=.046*(1-.09*k)*R.uniform(.8,1.2); a0=R.random()*6
            c=b+Vector((math.cos(a0)*.035,-.012,math.sin(a0)*.035)); rows=[]
            for i in range(rows_):
                u=i/(rows_-1); rr=size*(.18+.55*math.sin(u*1.7)+.42*u**5)
                rows.append([m.add(c+Vector((math.cos(j/ring*6.2832)*rr,-u*size*1.7,math.sin(j/ring*6.2832)*rr)),(.9,.55+.45*u,1),(j/ring,u)) for j in range(ring)])
            m.grid(rows,True)
    return m

def capshroom(n=5,around=12):
    m=M()
    for f in range(n):
        a=f*2.4; r=.05+.045*f; h=R.uniform(.09,.26); s=h*R.uniform(.32,.55); b=Vector((math.cos(a)*r,0,math.sin(a)*r)); lean=Vector((math.cos(a),0,math.sin(a)))*h*.25
        pts=[b+lean*(u*u)+Vector((0,h*u,0)) for u in [i/3 for i in range(4)]]
        tube(m,pts,[s*.20*(1.35-.6*i/3) for i in range(4)],6,col=lambda u:(0,.4+.5*u,.5))
        rows=[]; c=pts[-1]
        for t in (0,.18,.36,.54,.7,.85,1):
            if t<=.7: q=t/.7; rr=s*math.sin(q*1.57); y=s*.62*math.cos(q*1.57); ao=1
            else: q=(t-.7)/.3; rr=s*(1-.85*q); y=-s*.05*math.sin(q*3)+.1*s*q; ao=.6-.3*q
            rows.append([m.add(c+Vector((math.cos(k/around*6.2832)*max(rr,.0005),y-.03*s,math.sin(k/around*6.2832)*max(rr,.0005))),(0,ao,1),(k/around,t)) for k in range(around)])
        m.grid(rows,True)
    return m

def clover(n=22,spread=.28):
    m=M()
    for f in range(n):
        a=R.random()*6.28; r=spread*R.random()**.5; h=R.uniform(.04,.12); b=Vector((math.cos(a)*r,0,math.sin(a)*r)); t=b+Vector((0,h,0))
        tube(m,[b,t],[.0025]*2,3,col=(.2,.85,.5),cap=False); y0=R.random()*6
        for k in range(3):
            q,s=arc(t,y0+k*2.094,.052*R.uniform(.8,1.2),.35,.6,4); leaf(m,q,lambda u:.025*math.sin(math.pi*min(1,u*.75+.12))**.7,s,.25,3,col=lambda u,z:(.4,.55+.45*u,.03))
    return m

def rock(seed,sub=4,sq=(1,.7,.85)):
    """A broken boulder. Its height is in the vertex colour's second part, darker low down."""
    import bmesh
    rr=random.Random(seed); bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=sub,radius=1); o=Vector((seed*7.1,0,seed*3.3))
    pl=[(Vector((rr.uniform(-1,1),rr.uniform(-.6,1),rr.uniform(-1,1))).normalized(),rr.uniform(.62,.86)) for _ in range(12)]
    m=M()
    for v in bm.verts:
        p=v.co.copy(); r=1+.22*fbm(p+o,3,1.1); q=p*r
        for n,d in pl:
            e=q.dot(n)-d
            if e>0: q-=n*e*.86
        q+=p*(.045*fbm(q*3+o,4,1.6)); q=Vector((q.x*sq[0],q.y*sq[1],q.z*sq[2])); m.add(q,(0,max(.35,min(1,.75+q.y)),0),(0,0))
    m.f=[tuple(v.index for v in f.verts) for f in bm.faces]; bm.free(); return m

# The two wide crowns: a flat umbrella, and a tall one in layers. Height, seed, spread, rise, limbs, flatness.
WIDE=((5.6,11,1.55,.45,7,.46),(8.2,12,1.35,.6,8,.52))

def far_trunk(H):
    """A trunk for trees too far away to show more."""
    m=M(); tube(m,[(0,-.3,0),(0,H*.3,0),(0,H*.62,0)],[.34,.2,.08],5,col=(0,1,.5),uvs=2,cap=False); return m

SHRUB=[(Vector((0,.42,0)),.95),(Vector((.75,.28,.25)),.68),(Vector((-.55,.30,.5)),.74),(Vector((-.1,.25,-.7)),.7)]

def bough(cards,size,seg):
    """The low branch of a tree and the bunch of leaves at its end. The rules hang it: 0 is how high they count its
    lowest leaves, and a little hangs below that. The trunk stands 1.5 metres back along x."""
    q=[Vector((-1.55+1.55*u,.45+.3*math.sin(math.pi*u)*(1-u*.4),0)) for u in [i/7 for i in range(8)]]
    wood=M(); tube(wood,q,[.10*(1-i/7)+.03 for i in range(8)],7,col=(0,.8,.5))
    leaves=canopy([(Vector((0,.45,0)),.72)],cards,size,21,seg,.62)
    lift=-.1-min(v[1] for v in leaves.v)
    out=M(); out.merge(leaves,lambda p:p+Vector((0,lift,0)),lambda n:n)
    raised=M(); raised.merge(wood,lambda p:p+Vector((0,lift*max(0,1+p.x/1.55),0)))
    return raised,out

def build(out):
    reset()
    # Many simple tufts hide the ground far better than a few fine ones: three triangles a blade, and one far off.
    commit('grassA',grass(9,.20,.16,.0075,3)); commit('grassB',grass(9,.34,.18,.009,3)); commit('grassFar',grass(6,.26,.30,.032,2))
    commit('fern',fern())
    for i,H in enumerate((6.6,5.4)):
        t,tips=trunk(H,i+3); commit(f'trunk{i}',t,solid=True); commit(f'trunkFar{i}',far_trunk(H))
        commit(f'canopy{i}',canopy(tips,250,.56,i),True); commit(f'canopyFar{i}',canopy(tips,120,.80,i,1),True)
    commit('shrub',canopy(SHRUB,150,.46,9),True); commit('shrubFar',canopy(SHRUB,90,.62,10,1),True)
    for i,H in enumerate((6.6,5.4)): commit(f'vines{i}',vines(trunk(H,i+3)[1],i))
    for i,(H,seed,spread,rise,limbs,flat) in enumerate(WIDE,2):
        t,tips=trunk(H,seed,spread,rise,limbs); commit(f'trunk{i}',t,solid=True); commit(f'trunkFar{i}',far_trunk(H))
        commit(f'canopy{i}',canopy(tips,200,.58,i,flat=flat),True); commit(f'canopyFar{i}',canopy(tips,90,.86,i,1,flat),True)
        commit(f'vines{i}',vines(tips,i))
    commit('bigleaf',bigleaf()); commit('bellflower',bellflower()); commit('capshroom',capshroom()); commit('clover',clover())
    commit('rock0',rock(1,4,(1,.72,.85)),solid=True); commit('rock1',rock(2,3,(1.1,.5,.9)),solid=True)
    wood,leaves=bough(220,.46,2); commit('boughWood',wood,solid=True); commit('boughLeaves',leaves,True)
    export(out+'/plants.glb')

def build_low(out):
    """Phone set: same species and names, a fraction of the triangles."""
    reset(); R.seed(7)
    commit('grassA',grass(11,.21,.15,.0075,3)); commit('grassB',grass(10,.36,.16,.0095,4)); commit('grassFar',grass(8,.25,.26,.018,2))
    commit('fern',fern(8,.85,13,3,2))
    for i,H in enumerate((6.6,5.4)):
        t,tips=trunk(H,i+3); commit(f'trunk{i}',t,solid=True); commit(f'trunkFar{i}',far_trunk(H)); commit(f'canopyFar{i}',canopy(tips,52,1.05,i,1),True)
    commit('shrubFar',canopy(SHRUB[:3],38,.86,10,1),True)
    wood,leaves=bough(70,.66,1); commit('boughWood',wood,solid=True); commit('boughLeaves',leaves,True)
    export(out+'/plants_low.glb')
