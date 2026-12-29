"""Tileable skin: pebbled scales over fine wrinkles. RG = normal, B = height, written as PNG."""
import numpy as np, bpy, math
def voro(N,cells,seed,jit=.85):
    g=np.random.default_rng(seed); P=(g.random((cells,cells,2))-.5)*jit+.5; W=g.random((cells,cells))
    y,x=np.mgrid[0:N,0:N].astype(np.float32)/N*cells; ix=x.astype(int); iy=y.astype(int)
    f1=np.full((N,N),9.,np.float32); f2=f1.copy(); wid=np.zeros((N,N),np.float32)
    for dy in(-1,0,1):
        for dx in(-1,0,1):
            cx=(ix+dx)%cells; cy=(iy+dy)%cells
            d=np.hypot(ix+dx+P[cy,cx,0]-x,iy+dy+P[cy,cx,1]-y); lt=d<f1
            f2=np.where(lt,f1,np.minimum(f2,d)); wid=np.where(lt,W[cy,cx],wid); f1=np.where(lt,d,f1)
    return f1,f2,wid
def fnoise(N,beta,seed):
    g=np.random.default_rng(seed); f=np.fft.fftfreq(N)*N; r=np.hypot(*np.meshgrid(f,f)); r[0,0]=1
    a=np.fft.ifft2(np.fft.fft2(g.standard_normal((N,N)))*r**-beta*(r<N/3)).real; return (a-a.mean())/a.std()
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def build(out,N=1024):
    f1,f2,w=voro(N,22,1); big=ss(0,.30,f2-f1)*(.75+.25*w)*(1-.28*np.clip(f1,0,1)**2)
    g1,g2,w2=voro(N,64,2); small=ss(0,.35,g2-g1)*(.7+.3*w2)
    mask=ss(-.5,.9,fnoise(N,1.7,3)); h=big*(.55+.45*mask)+small*(.42-.22*mask)+fnoise(N,1.1,4)*.035
    h=(h-h.min())/(h.max()-h.min()); s=N*.0085
    nx=(np.roll(h,1,1)-np.roll(h,-1,1))*s; ny=(np.roll(h,1,0)-np.roll(h,-1,0))*s; l=np.sqrt(nx*nx+ny*ny+1)
    px=np.stack([nx/l*.5+.5,ny/l*.5+.5,h,np.ones_like(h)],-1).astype(np.float32)
    im=bpy.data.images.new('skin',N,N,alpha=False); im.colorspace_settings.name='Non-Color'; im.pixels.foreach_set(px.ravel()); im.filepath_raw=out+'/skin.png'; im.file_format='PNG'; im.save()
