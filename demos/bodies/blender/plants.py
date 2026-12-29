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

def bigleaf(n=8,L=.62,seg=16,cols=9):
    m=M()
    for f in range(n):
        yaw=f*2.399+R.uniform(-.3,.3); st=L*R.uniform(.5,1.1); p,s=arc((0,0,0),yaw,st,R.uniform(1.0,1.42),.5,9)
        tube(m,p,[.016-.006*i/8 for i in range(9)],7,col=lambda u:(u*.35,.35+.4*u,.5),cap=False)
        l=L*R.uniform(.75,1.15); q,s=arc(p[-1],yaw,l,R.uniform(-.05,.35),R.uniform(.9,1.5),seg)
        leaf(m,q,lambda u:l*.40*(math.sin(math.pi*min(1,u**.62*.97+.03))**.75)+.001,s,R.uniform(.15,.4),cols,
             col=lambda u,z:(.35+u*.55,.6+.4*u,.06*(1-abs(z))),ripple=.05,phase=R.random()*6)
    return m

def bellflower(n=7,H=.7,ring=20,rows_=9):
    m=M()
    for f in range(n):
        yaw=f*2.399; h=H*R.uniform(.6,1.15); p,s=arc((R.uniform(-.05,.05),0,R.uniform(-.05,.05)),yaw,h,1.45,R.uniform(.7,1.5),14)
        tube(m,p,[.008-.004*i/13 for i in range(14)],5,col=lambda u:(u*.9,.4+.6*u,.5),cap=False)
        for k in range(3):   # basal leaves
            q,s2=arc((0,0,0),yaw+k*.7,H*.42,R.uniform(.7,1.2),1.4,8); leaf(m,q,lambda u:.032*math.sin(math.pi*(u*.9+.08)),s2,.3,3,col=lambda u,z:(u*.6,.4+.6*u,0))
        for k in range(R.randint(3,6)):
            b=p[13-k*2] if 13-k*2>4 else p[5]; size=.055*(1-.09*k)*R.uniform(.8,1.2); a0=R.random()*6
            c=b+Vector((math.cos(a0)*.03,-.012,math.sin(a0)*.03)); rows=[]
            for i in range(rows_):
                u=i/(rows_-1); rr=size*(.18+.55*math.sin(u*1.7)+.42*u**5); row=[]
                for j in range(ring):
                    a=j/ring*6.2832; lob=1+.22*u**3*math.cos(a*5); row.append(m.add(c+Vector((math.cos(a)*rr*lob,-u*size*1.7*(1+.10*u*math.cos(a*5)),math.sin(a)*rr*lob)),(.9,.55+.45*u,1),(j/ring,u)))
                rows.append(row)
            m.grid(rows,True)
    return m

def capshroom(n=5):
    m=M()
    for f in range(n):
        a=f*2.4; r=.05+.045*f; h=R.uniform(.09,.26); s=h*R.uniform(.32,.55); b=Vector((math.cos(a)*r,0,math.sin(a)*r)); lean=Vector((math.cos(a),0,math.sin(a)))*h*.25
        pts=[b+lean*(u*u)+Vector((0,h*u,0)) for u in [i/7 for i in range(8)]]
        tube(m,pts,[s*.20*(1.35-.6*i/7) for i in range(8)],12,col=lambda u:(0,.4+.5*u,.5))
        rows=[]; c=pts[-1]
        for i in range(15):
            t=i/14; 
            if t<.7: q=t/.7; rr=s*math.sin(q*1.57); y=s*.62*math.cos(q*1.57); ao=1
            else: q=(t-.7)/.3; rr=s*(1-.85*q); y=-s*.05*math.sin(q*3)+.1*s*q; ao=.6-.3*q
            rows.append([m.add(c+Vector((math.cos(k/24*6.2832)*max(rr,.0005),y-.03*s,math.sin(k/24*6.2832)*max(rr,.0005))),(0,ao,1),(k/24,t)) for k in range(24)])
        m.grid(rows,True)
    return m

def clover(n=26,spread=.26):
    m=M()
    for f in range(n):
        a=R.random()*6.28; r=spread*R.random()**.5; h=R.uniform(.04,.11); b=Vector((math.cos(a)*r,0,math.sin(a)*r)); t=b+Vector((0,h,0))
        tube(m,[b,(b+t)/2,t],[.0025]*3,3,col=(.2,.4,.5),cap=False); y0=R.random()*6
        for k in range(3):
            q,s=arc(t,y0+k*2.094,.045*R.uniform(.8,1.2),.35,.6,5); leaf(m,q,lambda u:.021*math.sin(math.pi*min(1,u*.75+.12))**.7,s,.25,3,col=lambda u,z:(.4,.55+.45*u,.03))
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
def vines(tips,seed=1):
    rr=random.Random(seed+90); m=M()
    for c,rad in tips:
        for k in range(4):
            a=rr.random()*6.28; p=c+Vector((math.cos(a)*rad*.7,-rad*.25,math.sin(a)*rad*.7)); L=rr.uniform(.7,2.0)
            q=[p+Vector((.06*math.sin(i*.9+k),-L*i/9,.06*math.cos(i*.7+k))) for i in range(10)]
            tube(m,q,[.010]*10,3,col=lambda u:(.3+.6*u,.6,.05),cap=False)
            for i in range(1,10):
                for sgn in(-1,1):
                    d=Vector((sgn*math.cos(a+i),-.7,sgn*math.sin(a+i))).normalized(); leaf(m,[q[i],q[i]+d*.06,q[i]+d*.13],lambda u:.034*math.sin(math.pi*(u*.85+.12)),Vector((-d.z,0,d.x)),.2,2,col=lambda u,z:(.3+.6*i/10,.7,.08))
    return m

def rock(seed,sub=5,sq=(1,.7,.85)):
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

def build(out):
    reset()
    commit('grassA',grass(13,.20,.13,.0052)); commit('grassB',grass(15,.36,.15,.0065,5)); commit('grassFar',grass(9,.24,.22,.013,3))
    commit('fern',fern()); commit('bigleaf',bigleaf()); commit('bellflower',bellflower()); commit('capshroom',capshroom()); commit('clover',clover())
    for i,H in enumerate((6.6,5.4)):
        t,tips=trunk(H,i+3); commit(f'trunk{i}',t,solid=True); commit(f'canopy{i}',canopy(tips,250,.56,i),True); commit(f'vines{i}',vines(tips,i)); commit(f'canopyFar{i}',canopy(tips,120,.80,i,1),True)
    sh=[(Vector((0,.42,0)),.95),(Vector((.75,.28,.25)),.68),(Vector((-.55,.30,.5)),.74),(Vector((-.1,.25,-.7)),.7)]
    commit('shrub',canopy(sh,150,.46,9),True); commit('shrubFar',canopy(sh,90,.62,10,1),True)
    for i,s in enumerate(((1,.72,.85),(.8,.95,.7),(1.1,.45,.9))): commit(f'rock{i}',rock(i+1,5 if i<2 else 3,s))
    export(out+'/plants.glb')

def build_low(out):
    """Phone set: same species and names, a fraction of the triangles."""
    reset(); R.seed(7)
    commit('grassA',grass(11,.21,.15,.0075,3)); commit('grassB',grass(10,.36,.16,.0095,4)); commit('grassFar',grass(8,.25,.26,.018,2))
    commit('fern',fern(8,.85,13,3,2)); commit('bigleaf',bigleaf(7,.62,8,3)); commit('bellflower',bellflower(5,.7,8,4)); commit('capshroom',capshroom(4)); commit('clover',clover(16,.24))
    for i,H in enumerate((6.6,5.4)):
        t,tips=trunk(H,i+3); commit(f'trunk{i}',t,solid=True); commit(f'canopyFar{i}',canopy(tips,52,1.05,i,1),True)
    sh=[(Vector((0,.42,0)),.95),(Vector((.75,.28,.25)),.68),(Vector((-.55,.30,.5)),.74)]
    commit('shrubFar',canopy(sh,38,.86,10,1),True)
    for i,s in enumerate(((1,.72,.85),(.8,.95,.7),(1.1,.45,.9))): commit(f'rock{i}',rock(i+1,3 if i<2 else 2,s))
    export(out+'/plants_low.glb')
