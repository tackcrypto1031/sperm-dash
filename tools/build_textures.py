"""可無縫拼接的黏膜貼圖：法線 + 明度（血管/細胞紋）。FFT 雜訊天生可拼接。"""
import numpy as np, os
from PIL import Image
OUT=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),"public/assets")
N=512; rng=np.random.default_rng(4)
fx,fy=np.meshgrid(np.fft.fftfreq(N)*N,np.fft.fftfreq(N)*N)
def band(f0,w):
    k=np.hypot(fx,fy); s=np.fft.fft2(rng.standard_normal((N,N)))*np.exp(-((k-f0)/w)**2)
    n=np.fft.ifft2(s).real; return n/n.std()
def worley(n):
    p=rng.random((n,2))*N; yy,xx=np.mgrid[0:N,0:N]; d=np.full((N,N),1e9); d2=d.copy()
    for px,py in p:
        dx=np.abs(xx-px);dx=np.minimum(dx,N-dx);dy=np.abs(yy-py);dy=np.minimum(dy,N-dy);q=np.hypot(dx,dy)
        d2=np.where(q<d,d,np.minimum(d2,q)); d=np.minimum(d,q)
    return d,d2
def blur(a,s): return np.fft.ifft2(np.fft.fft2(a)*np.exp(-2*(np.pi*s/N)**2*(fx**2+fy**2))).real
d,d2=worley(120); cell=blur(np.clip((d2-d)/26,0,1)**.8,4.5)   # 圓潤的小丘，不要銳利裂紋
h=cell*2.6+band(5,2.5)*.55+band(13,5)*.16
gx=(np.roll(h,-1,1)-np.roll(h,1,1))*3.2; gy=(np.roll(h,-1,0)-np.roll(h,1,0))*3.2
nz=1/np.sqrt(gx**2+gy**2+1); n=np.stack([-gx*nz,gy*nz,nz],-1)
Image.fromarray(((n*.5+.5)*255).astype('uint8')).save(OUT+"/tissue_n.webp",quality=88)
v=np.exp(-(np.abs(band(5,2.2)+.35*band(16,5))/.07)**1.2); v2=np.exp(-(np.abs(band(10,3)+.3*band(24,6))/.08)**1.2)
g=.80+.12*cell+.05*band(4,2)
col=np.stack([g-.05*v-.02*v2,g-.30*v-.13*v2,g-.20*v-.08*v2],-1)
Image.fromarray((np.clip(col,0,1)*255).astype('uint8')).save(OUT+"/tissue_c.webp",quality=85)
