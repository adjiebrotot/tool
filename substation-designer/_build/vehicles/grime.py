# The grime every vehicle wears, 512 px that repeat: red, blotches of dust; green, splashes and specks; blue, runs down a side
import numpy as np,sys
from PIL import Image
from scipy.ndimage import gaussian_filter,gaussian_filter1d
n=512;R=np.random.default_rng(11);f=np.fft.fftfreq(n)*n;fx,fy=np.meshgrid(f,f);k=np.hypot(fx,fy);k[0,0]=1e9
def spec(p,lo=1,hi=256,ax=1,ay=1): q=np.hypot(fx*ax,fy*ay);q[0,0]=1e9;a=np.where((q>=lo)&(q<=hi),q**-p,0);x=np.fft.ifft2(np.fft.fft2(R.normal(size=(n,n)))*a).real;return (x-x.mean())/x.std()
flat=lambda x:(np.argsort(np.argsort(x.ravel(),kind='stable'),kind='stable')/x.size).reshape(x.shape)   # every value as often
r=flat(spec(1.55,2)+.35*spec(.8,24));r=.5+(r-.5)*.96
g=np.zeros((n,n));yy,xx=np.mgrid[:n,:n]
dens=flat(spec(1.8,2,20))
for i in range(2600):
    c=R.integers(0,n,2)
    if R.random()>dens[c[0],c[1]]**2.2: continue
    s=R.pareto(2.2)*1.1+.9;s=min(s,8);a=R.uniform(.35,1);w=int(s*2.5)+2;y,x=np.mgrid[-w:w+1,-w:w+1];b=a/(1+np.exp((np.hypot(x,y*R.uniform(.7,1))-s)*2.2));Y,X=(y+c[0])%n,(x+c[1])%n;g[Y,X]=np.maximum(g[Y,X],b)
g=np.clip(g+.10*spec(.4,60),0,1)
b=np.zeros((n,n))
for i in range(150):
    x0=R.integers(0,n);y0=R.integers(0,n);l=int(R.uniform(40,300));w=R.uniform(.8,3.2);a=R.uniform(.25,1);t=np.arange(l);wob=np.cumsum(R.normal(size=l))*.05;fade=np.minimum(t/6,1)*(1-t/l)**.7
    for dx in range(-8,9): X=(x0+dx+np.round(wob).astype(int))%n;Y=(y0+t)%n;b[Y,X]=np.maximum(b[Y,X],a*fade*np.exp(-(dx/w)**2))
b=np.clip(gaussian_filter(b,.6,mode='wrap')*(.55+.6*flat(spec(1,4))),0,1)
im=np.stack([r,g,b],-1);Image.fromarray((im*255).round().astype(np.uint8)).save(sys.argv[1],quality=72,method=6)
import os;print(os.path.getsize(sys.argv[1]),im.mean((0,1)))
