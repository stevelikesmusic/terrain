"""Leafy spray card, painted leaf by leaf. R = light/dark detail, G = per-leaf tint, A = cut-out."""
import numpy as np, bpy, math, random
def build(out,N=512):
    rr=random.Random(4); y,x=np.mgrid[0:N,0:N].astype(np.float32)/N; img=np.zeros((N,N,4),np.float32); img[...,0]=.55; img[...,1]=.5
    def put(m,r,g): img[...,0]=np.where(m,r,img[...,0]); img[...,1]=np.where(m,g,img[...,1]); img[...,3]=np.where(m,1,img[...,3])
    def leaf(px,py,a,L,W,shade,tint):
        c,s=math.cos(a),math.sin(a); u=((x-px)*c+(y-py)*s)/L; v=(-(x-px)*s+(y-py)*c)/L; v=v-.10*np.sin(u*3.1)
        w=W*np.sin(np.pi*np.clip(u,0,1)**.72)*(1-.18*np.clip(u,0,1)); m=(u>0)&(u<1)&(np.abs(v)<w); q=np.abs(v)/np.maximum(w,1e-3)
        rib=np.exp(-(v/.012)**2)*.30; side=np.clip(np.sin((u-np.abs(v)*1.1)*46),0,1)**6*.13; half=np.where(v>0,.07,-.07)
        sh=shade+rib+side+half-.16*q**4-.20*np.exp(-u*7); halo=(u>-.02)&(u<1.03)&(np.abs(v)<w+.03)&~m   # soft contact shadow on leaves below
        img[...,0]=np.where(halo,img[...,0]*.62,img[...,0]); put(m,np.clip(sh,0,1),tint)
    def stem(x0,y0,x1,y1,w):
        t=np.clip(((x-x0)*(x1-x0)+(y-y0)*(y1-y0))/((x1-x0)**2+(y1-y0)**2),0,1); put(np.hypot(x-x0-t*(x1-x0),y-y0-t*(y1-y0))<w*(1.2-t),.32,.5)
    tw=[(.5,.02,.5,.80)]+[(.5,.16+.13*i,.5+s*(.36-.045*i),.36+.135*i) for i in range(4) for s in(-1,1)]
    for t in tw: stem(*t,.007)
    L=[]
    for k,(x0,y0,x1,y1) in enumerate(tw):
        a=math.atan2(y1-y0,x1-x0); n=6 if k==0 else 4
        for i in range(n):
            u=(i+1)/n; sd=(-1)**i; px=x0+(x1-x0)*u; py=y0+(y1-y0)*u
            for s2 in((sd,-sd) if i%2 or i==n-1 else (sd,)): L.append((px,py,a+(0 if i==n-1 and s2==sd else s2*rr.uniform(.55,1.05)),rr.uniform(.125,.175),rr.uniform(.155,.20)))
    rr.shuffle(L)
    for i,(px,py,a,l,w) in enumerate(L):
        ex,ey=px+math.cos(a)*l*1.02,py+math.sin(a)*l*1.02
        if not(.015<ex<.985 and .015<ey<.985): l*=.6
        leaf(px,py,a,l,w,.26+.46*i/len(L)+rr.uniform(-.09,.09),rr.random())
    img[:4]=img[-4:]=0; img[...,2]=0; e=img[...,3]==0; img[e,0]=.5; img[e,1]=.5
    im=bpy.data.images.new('spray',N,N,alpha=True); im.colorspace_settings.name='Non-Color'; im.alpha_mode='CHANNEL_PACKED'; im.pixels.foreach_set(img.ravel()); im.filepath_raw=out+'/spray.png'; im.file_format='PNG'; im.save()
