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

def trunk(H=6.2,seed=1):
    rr=random.Random(seed); m=M(); tips=[]
    n=18; bend=rr.uniform(.4,.9); yaw=rr.random()*6
    P=[Vector((math.cos(yaw)*bend*math.sin(i/(n-1)*2.4),H*.55*i/(n-1)-.3,math.sin(yaw)*bend*math.sin(i/(n-1)*2.4))) for i in range(n)]
    tube(m,P,[.17+.30*math.exp(-i*.55)+.06*(1-i/n) for i in range(n)],22,col=(0,1,.5),uvs=2,cap=False,
         disp=lambda u,a:.42*math.exp(-u*7)*max(0,math.sin(a*5+u*3))+.05*math.sin(a*3+u*9))
    for b in range(6):
        a=b*1.047*2.0+rr.uniform(-.3,.3); st=P[-1-rr.randint(0,5)] if b else P[-1]; l=H*rr.uniform(.30,.50); k=12; q=[]
        for i in range(k):
            u=i/(k-1); out=l*.95*u**.9; q.append(st+Vector((math.cos(a+u*.5)*out,l*.75*(u**1.5)+.12*math.sin(u*7+b),math.sin(a+u*.5)*out)))
        tube(m,q,[.12*(1-u)**.8+.03 for u in [i/(k-1) for i in range(k)]],9,col=(0,.8,.5)); tips.append((q[-1],rr.uniform(1.1,1.75)))
    tips.append((P[-1]+Vector((0,H*.34,0)),1.7)); return m,tips

def canopy(tips,cards=150,size=.62,seed=1,seg=2):
    """Crown of curved spray cards (see leaf_texture.py): an outer shell plus darker cards inside for depth."""
    rr=random.Random(seed+50); m=M(); cen=sum((t[0] for t in tips),Vector())/len(tips)
    for c,rad in tips:
        for i in range(max(6,int(cards*rad*rad/2))):
            inner=i%4==0; z=rr.uniform(-.55,1); a=rr.random()*6.2832; s=math.sqrt(max(0,1-z*z)); d=Vector((s*math.cos(a),z,s*math.sin(a)))
            lump=1+.20*fbm(d*2.1+c,2); rd=rad*lump*(rr.uniform(.25,.6) if inner else rr.uniform(.70,1.0)); p=c+Vector((d.x*rd,d.y*rd*.66,d.z*rd))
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
def far_trunk(H):
    """A trunk for trees too far away to show more."""
    m=M(); tube(m,[(0,-.3,0),(0,H*.3,0),(0,H*.62,0)],[.34,.2,.08],5,col=(0,1,.5),uvs=2,cap=False); return m

SHRUB=[(Vector((0,.42,0)),.95),(Vector((.75,.28,.25)),.68),(Vector((-.55,.30,.5)),.74),(Vector((-.1,.25,-.7)),.7)]

def build(out):
    reset()
    # Many simple tufts hide the ground far better than a few fine ones: three triangles a blade, and one far off.
    commit('grassA',grass(9,.20,.16,.0075,3)); commit('grassB',grass(9,.34,.18,.009,3)); commit('grassFar',grass(6,.26,.30,.032,2))
    commit('fern',fern())
    for i,H in enumerate((6.6,5.4)):
        t,tips=trunk(H,i+3); commit(f'trunk{i}',t,solid=True); commit(f'trunkFar{i}',far_trunk(H))
        commit(f'canopy{i}',canopy(tips,250,.56,i),True); commit(f'canopyFar{i}',canopy(tips,120,.80,i,1),True)
    commit('shrub',canopy(SHRUB,150,.46,9),True); commit('shrubFar',canopy(SHRUB,90,.62,10,1),True)
    export(out+'/plants.glb')

def build_low(out):
    """Phone set: same species and names, a fraction of the triangles."""
    reset(); R.seed(7)
    commit('grassA',grass(11,.21,.15,.0075,3)); commit('grassB',grass(10,.36,.16,.0095,4)); commit('grassFar',grass(8,.25,.26,.018,2))
    commit('fern',fern(8,.85,13,3,2))
    for i,H in enumerate((6.6,5.4)):
        t,tips=trunk(H,i+3); commit(f'trunk{i}',t,solid=True); commit(f'trunkFar{i}',far_trunk(H)); commit(f'canopyFar{i}',canopy(tips,52,1.05,i,1),True)
    commit('shrubFar',canopy(SHRUB[:3],38,.86,10,1),True)
    export(out+'/plants_low.glb')
