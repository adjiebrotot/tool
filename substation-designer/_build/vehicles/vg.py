# The walk's vehicles are made here: bodies as smooth implicit surfaces, with the glass, lamps and gaps cut
# into them, and the small parts round them. build.sh runs it all.
import numpy as np, json, struct
from scipy.ndimage import map_coordinates
from skimage.measure import marching_cubes
SW=['white','blue','black','frame','glass','alloy','rubber','head','tail','amber','plate','deck','red','silver','grille','yellow','led','chrome','under','lens','caliper','steel']
WHITE,BLUE,BLACK,FRAME,GLASS,ALLOY,RUBBER,HEAD,TAIL,AMBER,PLATE,DECK,RED,SILVER,GRILLE,YELLOW,LED,CHROME,UNDER,LENS,CALIPER,STEEL=range(22)
A=np.array
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def smax(a,b,k): h=np.maximum(k-np.abs(a-b),0)/k; return np.maximum(a,b)+h*h*k/4
def smin(a,b,k): return -smax(-a,-b,k)
def spl(xs,ys):
    from scipy.interpolate import PchipInterpolator as P
    p=P(xs,ys); return lambda x: p(np.clip(x,xs[0],xs[-1]))
# A polygon's corners rounded: points (u,v,r)
def rounded(pts,n=7):
    out=[];m=len(pts)
    for i in range(m):
        a,b,c=[A(pts[(i+k)%m][:2],float) for k in(-1,0,1)];r=pts[i][2] if len(pts[i])>2 else 0
        u,v=a-b,c-b;lu,lv=np.linalg.norm(u),np.linalg.norm(v)
        if r<=0: out.append(b);continue
        u,v=u/lu,v/lv;d=min(r,lu*.48,lv*.48);p,q=b+u*d,b+v*d
        for t in np.linspace(0,1,n): out.append((1-t)**2*p+2*t*(1-t)*b+t*t*q)
    return A(out)
def polysdf(P,x,y):   # signed distance to a closed polygon, inside negative
    sh=np.broadcast(x,y).shape;x=np.broadcast_to(x,sh).ravel();y=np.broadcast_to(y,sh).ravel();d=np.full(x.shape,1e9);s=np.zeros(x.shape,bool);Q=np.roll(P,-1,0)
    for (ax,ay),(bx,by) in zip(P,Q):
        ex,ey=bx-ax,by-ay;L=ex*ex+ey*ey
        if L<1e-14: continue
        t=np.clip(((x-ax)*ex+(y-ay)*ey)/L,0,1);d=np.minimum(d,(x-ax-t*ex)**2+(y-ay-t*ey)**2)
        c=(ay>y)!=(by>y);xi=ax+(y-ay)*ex/(ey if ey else 1e-12);s^=c&(x<xi)
    return (np.sqrt(d)*np.where(s,-1,1)).reshape(sh)
class Tab:   # the same read off a table, for a grid's worth of points
    def __init__(s,P,h=.008,pad=.7):
        s.lo=P.min(0)-pad;s.h=h;n=np.ceil((P.max(0)+pad-s.lo)/h).astype(int)+1
        s.g=polysdf(P,(s.lo[0]+h*np.arange(n[0]))[:,None],(s.lo[1]+h*np.arange(n[1]))[None,:])
    def __call__(s,x,y):
        x,y=np.broadcast_arrays(x,y);return map_coordinates(s.g,[((x-s.lo[0])/s.h).ravel(),((y-s.lo[1])/s.h).ravel()],order=1,mode='nearest').reshape(x.shape)
def poly(pts,n=7): return Tab(rounded(pts,n),.004,.3)
def pline(pts,x,y):   # distance to an open line
    d=np.full(x.shape,1e9);p=A(pts,float)
    for a,b in zip(p,p[1:]):
        e=b-a;t=np.clip(((x-a[0])*e[0]+(y-a[1])*e[1])/(e@e),0,1);d=np.minimum(d,np.hypot(x-a[0]-t*e[0],y-a[1]-t*e[1]))
    return d
def curve(pts,n=8):   # an open line with its corners rounded
    q=rounded([(*p,0) if len(p)<3 else p for p in pts],n);return q
def grad(f,p,e=1.5e-3):
    g=np.stack([f(p+d)-f(p-d) for d in np.eye(3)*e],1)/(2*e);return g
class Mesh:
    # P where a point is on the smooth surface, N its normal there, D how far it is sunk; F faces, s their swatch, g their smoothing group
    def __init__(m,P,N,F,s=0,g=0):
        m.P=np.asarray(P,float);m.N=np.asarray(N,float);m.F=np.asarray(F,int);m.D=np.zeros(len(m.P));k=len(m.F);m.s=np.full(k,s) if np.isscalar(s) else np.asarray(s);m.g=np.full(k,g) if np.isscalar(g) else np.asarray(g)
    V=property(lambda m:m.P-m.N*m.D[:,None])
    def cut(m,f,snap=.12):
        v=f(m.P);E=np.sort(np.concatenate([m.F[:,[0,1]],m.F[:,[1,2]],m.F[:,[2,0]]]),1);E=np.unique(E,axis=0)
        a,b=E[:,0],E[:,1];x=v[a]*v[b]<0
        t=np.where(x,v[a]/np.where(x,v[a]-v[b],1),9);w=np.where(t<.5,a,b);o=np.where(t<.5,b,a);q=np.where(t<.5,t,1-t)
        k=np.where(x&(q<snap))[0];k=k[np.argsort(-q[k])];idx=np.full(len(m.P),-1);idx[w[k]]=k;c=np.where(idx>=0)[0]   # points near the line go onto it
        j=idx[c];m.P[c]+=(m.P[o[j]]-m.P[c])*q[j][:,None];v[c]=0
        x=v[a]*v[b]<0;a,b=a[x],b[x];t0,t1=np.zeros(len(a)),np.ones(len(a));va,vb=v[a].copy(),v[b].copy();t=va/(va-vb)
        for _ in range(4):
            p=m.P[a]+(m.P[b]-m.P[a])*t[:,None];y=f(p);l=y*va>0;t0,va=np.where(l,t,t0),np.where(l,y,va);t1,vb=np.where(l,t1,t),np.where(l,vb,y);d=va-vb;t=np.where(np.abs(d)>1e-12,t0+(t1-t0)*va/np.where(np.abs(d)>1e-12,d,1),t)
        n0=len(m.P);mix=lambda q:q[a]+(q[b]-q[a])*(t[:,None] if q.ndim>1 else t)
        N=mix(m.N);m.N=np.concatenate([m.N,N/np.linalg.norm(N,axis=1)[:,None]]);m.D=np.concatenate([m.D,mix(m.D)]);m.P=np.concatenate([m.P,mix(m.P)]);v=np.concatenate([v,np.zeros(len(a))])
        S=np.sign(v)[m.F];mixd=(S.max(1)>0)&(S.min(1)<0)
        code=a.astype(np.int64)*n0+b;od=np.argsort(code);sc=code[od];F=[m.F[~mixd]];sr=[np.where(~mixd)[0]];i=np.where(mixd)[0];nf=[];ns=[]
        T=m.F[i];Q=S[i]
        def mid(p,q):
            c=np.minimum(p,q).astype(np.int64)*n0+np.maximum(p,q);return n0+od[np.searchsorted(sc,c)]
        z=(Q==0).any(1)   # one on the line, one each side
        if z.any():
            o=(Q[z]==0).argmax(1);w_=np.arange(z.sum());p0,p1,p2=[T[z][w_,(o+k)%3] for k in range(3)];e=mid(p1,p2);nf+=[np.stack([p0,p1,e],1),np.stack([p0,e,p2],1)];ns+=[i[z]]*2
        z=~z
        if z.any():
            q=Q[z];lone=np.where(q.sum(1)>0,-1,1);o=(q==lone[:,None]).argmax(1);w_=np.arange(z.sum());p0,p1,p2=[T[z][w_,(o+k)%3] for k in range(3)];e,g=mid(p0,p1),mid(p2,p0);d=np.sum((m.P[e]-m.P[p2])**2,1)<np.sum((m.P[p1]-m.P[g])**2,1)
            nf+=[np.stack([p0,e,g],1),np.where(d[:,None],np.stack([e,p1,p2],1),np.stack([e,p1,g],1)),np.where(d[:,None],np.stack([e,p2,g],1),np.stack([g,p1,p2],1))];ns+=[i[z]]*3
        F+=nf;sr+=ns
        m.F=np.concatenate(F);sr=np.concatenate(sr);m.s=m.s[sr];m.g=m.g[sr];p=m.P;return np.min(v[m.F],1)<0,v
    def refine(m,f,band,L):   # the mesh made finer where |f| < band: no edge there longer than L
        for _ in range(4):
            v=f(m.P);F=m.F;E=np.sort(np.stack([F,np.roll(F,-1,1)],-1),2);C=E[...,0].astype(np.int64)*len(m.P)+E[...,1];l=np.linalg.norm(m.P[E[...,0]]-m.P[E[...,1]],axis=2);near=(np.minimum(np.abs(v[E[...,0]]),np.abs(v[E[...,1]]))<band+l*.5)&(l>L)
            if not near.any(): return m
            u=np.unique(C[near]);n0=len(m.P);a,b=u//n0,u%n0;N=m.N[a]+m.N[b];m.P=np.concatenate([m.P,(m.P[a]+m.P[b])/2]);m.N=np.concatenate([m.N,N/np.linalg.norm(N,axis=1)[:,None]]);m.D=np.concatenate([m.D,(m.D[a]+m.D[b])/2])
            has=np.isin(C,u);mid=np.where(has,n0+np.searchsorted(u,C).clip(0,len(u)-1),-1);k=has.sum(1);G=[F[k==0]];src=[np.where(k==0)[0]]
            for q in(1,2,3):
                i=np.where(k==q)[0]
                if not len(i): continue
                T,H,Mi=F[i],has[i],mid[i]
                s=H.argmax(1) if q==1 else (~H).argmax(1) if q==2 else np.zeros(len(i),int);at=lambda A,o:A[np.arange(len(i)),(s+o)%3];p0,p1,p2=at(T,0),at(T,1),at(T,2);m0,m1,m2=at(Mi,0),at(Mi,1),at(Mi,2)
                R=[(p0,m0,p2),(m0,p1,p2)] if q==1 else [(p2,m2,m1),(p0,p1,m1),(p0,m1,m2)] if q==2 else [(p0,m0,m2),(p1,m1,m0),(p2,m2,m1),(m0,m1,m2)]
                for x in R: G.append(np.stack(x,1));src.append(i)
            sr=np.concatenate(src);m.F=np.concatenate(G);m.s=m.s[sr];m.g=m.g[sr]
        return m
    def paint(m,f,sw,only=None):
        i,_=m.cut(f)
        if only is not None: i&=np.isin(m.s,only)
        m.s[i]=sw;return m
    def sink(m,f,depth,sw=None,wall=.005,wsw=None,grp=1):   # the region f<0 sunk by depth, its wall as wide as wall
        i,_=m.cut(f);j,_=m.cut(lambda p:f(p)+wall);v=f(m.P);c=v[m.F];ins=c.max(1)<1e-7;fl=c.max(1)<=-wall+1e-7;w=ins&~fl
        d=np.unique(m.F[fl]);m.D[d]+=depth
        if sw is not None: m.s[fl]=sw
        m.s[w]=wsw if wsw is not None else (sw if sw is not None else m.s[w]);m.g[w]=m.g[w]*8+grp;return m
    def gap(m,f,w=.0055,depth=.008,sw=GRILLE):   # a panel gap along f=0
        m.refine(f,w,.0036);return m.sink(lambda p:np.abs(f(p))-w/2-.0012,depth,sw,.0012,sw,2)
    def drop(m,keep):
        m.F=m.F[keep];m.s=m.s[keep];m.g=m.g[keep];return m
    def out(m):   # points split where the swatch or the group changes: V,N,F,s
        k=np.stack([m.F.ravel(),np.repeat(m.s,3),np.repeat(m.g,3)],1);u,i=np.unique(k,axis=0,return_inverse=True);i=i.ravel();V=m.V[u[:,0]];N=m.N[u[:,0]].copy();F=i.reshape(-1,3)
        fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);W=np.zeros_like(V)
        for c in range(3): np.add.at(W,F[:,c],fn)
        q=(u[:,2]%8)>0;L=np.linalg.norm(W,axis=1);ok=q&(L>1e-14);N[ok]=W[ok]/L[ok][:,None];return Part(V,N,F,u[:,1])
class Part:
    def __init__(p,V,N,F,s,keep=False):
        p.V=np.asarray(V,float);p.N=np.asarray(N,float);p.F=np.asarray(F,int);p.s=np.full(len(p.V),s) if np.isscalar(s) else np.asarray(s)
    def move(p,d): p.V=p.V+A(d,float);return p
    def map(p,M):  # a matrix, 3x3
        M=A(M,float);p.V=p.V@M.T;p.N=p.N@np.linalg.inv(M);p.N/=np.linalg.norm(p.N,axis=1)[:,None]
        if np.linalg.det(M)<0: p.F=p.F[:,::-1]
        return p
    def copy(p): return Part(p.V.copy(),p.N.copy(),p.F.copy(),p.s.copy())
    def mirror(p): return p.copy().map(np.diag([-1,1,1]))
def join(L):
    L=[p for p in L if len(p.F)];o=np.cumsum([0]+[len(p.V) for p in L]);return Part(np.concatenate([p.V for p in L]),np.concatenate([p.N for p in L]),np.concatenate([p.F+k for p,k in zip(L,o)]),np.concatenate([p.s for p in L]))
def both(L): return list(L)+[p.mirror() for p in L]
def surface(f,lo,hi,h,mirror=True):
    ax=[np.arange(a,b+h,h) for a,b in zip(lo,hi)];g=f(np.stack(np.meshgrid(*ax,indexing='ij'),-1).reshape(-1,3)).reshape([len(a) for a in ax])
    V,F,_,_=marching_cubes(g,0,spacing=(h,)*3);V=V+A([a[0] for a in ax]);F=F[:,::-1] if False else F
    for _ in range(3): G=grad(f,V);V=V-(f(V)/np.maximum((G*G).sum(1),.05))[:,None]*G
    if mirror:
        m=np.abs(V[:,0])<1e-9
    G=grad(f,V);N=G/np.linalg.norm(G,axis=1)[:,None];fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]])
    if (fn*N[F].mean(1)).sum()<0: F=F[:,::-1]
    # weld what fell together
    k=np.round(V/2e-5).astype(np.int64);u,i,inv=np.unique(k,axis=0,return_index=True,return_inverse=True);inv=inv.ravel();F=inv[F];F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,2]!=F[:,0])]
    return Mesh(V[i],N[i],F)
# ---- plain shapes
def rbox(x,y,z,r=.01,s=0,seg=1):
    c=A([(a+b)/2 for a,b in(x,y,z)]);h=A([abs(b-a)/2 for a,b in(x,y,z)]);r=min(r,h.min()*.999);i=h-r;V=[];N=[];F=[];o=0;tiny=r<.0045
    for a in range(3):
        for sg in(1,-1):
            b,d=(a+1)%3,(a+2)%3
            def line(k):
                if tiny: return A([-h[k],h[k]])
                e=np.tan(np.linspace(-1,0,seg+1)*np.pi/4);return np.concatenate([-i[k]+e*r,i[k]-e[::-1]*r])
            U,W=np.meshgrid(line(b),line(d),indexing='ij');p=np.zeros(U.shape+(3,));p[...,a]=sg*h[a];p[...,b]=U;p[...,d]=W;p=p.reshape(-1,3);q=np.clip(p,-i,i);n=p-q;n/=np.linalg.norm(n,axis=1)[:,None]
            if tiny: n=np.zeros_like(p);n[:,a]=sg;q=p-n*r
            V.append(q+n*r+c);N.append(n);m=U.shape;id=np.arange(m[0]*m[1]).reshape(m)+o;o+=m[0]*m[1];f=np.stack([id[:-1,:-1],id[1:,:-1],id[1:,1:],id[:-1,1:]],-1).reshape(-1,4);f=np.concatenate([f[:,[0,1,2]],f[:,[0,2,3]]]);F.append(f if sg>0 else f[:,::-1])
    return Part(np.concatenate(V),np.concatenate(N),np.concatenate(F),s)
def tube(P,r,s=0,n=10,cap=True):
    P=A(P,float);k=len(P);T=np.gradient(P,axis=0);T/=np.linalg.norm(T,axis=1)[:,None];u=np.cross(T[0],[0,0,1] if abs(T[0][2])<.9 else [1,0,0]);u/=np.linalg.norm(u);R=np.broadcast_to(r,(k,));a=np.arange(n)/n*2*np.pi;V=[];N=[]
    for i in range(k):
        u=u-T[i]*(u@T[i]);u/=np.linalg.norm(u);w=np.cross(T[i],u);q=np.cos(a)[:,None]*u+np.sin(a)[:,None]*w;V.append(P[i]+q*R[i]);N.append(q)
    F=[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n) for i in range(k-1) for j in range(n)]+[(i*n+j,(i+1)*n+(j+1)%n,(i+1)*n+j) for i in range(k-1) for j in range(n)]
    V,N=np.concatenate(V),np.concatenate(N);o=len(V)
    if cap:
        for e,sg in((0,-1),(k-1,1)):
            V=np.concatenate([V,V[e*n:(e+1)*n]]);N=np.concatenate([N,np.tile(T[e]*sg,(n,1))]);F+=[(o,o+j,o+j+1) if sg>0 else (o,o+j+1,o+j) for j in range(1,n-1)];o+=n
    return Part(V,N,F,s)
def cyl(a,b,r,s=0,n=20,ch=0):   # a drum with its edges broken by ch
    a,b=A(a,float),A(b,float);d=b-a;L=np.linalg.norm(d);M=basis(d/L);pr=[(0,0),(0,r-ch),(ch,r),(L-ch,r),(L,r-ch),(L,0)] if ch else [(0,0),(0,r),(L,r),(L,0)];return lathe(pr,s,n,flat=True).map(M).move(a)
def basis(t):   # columns: t, and two square to it
    u=np.cross(t,[0,0,1] if abs(t[2])<.9 else [0,1,0]);u/=np.linalg.norm(u);return np.stack([t,u,np.cross(t,u)],1)
def lathe(pr,s=0,n=32,flat=False,crease=35,phase=0):   # (x, r) turned round x; a swatch for each step if s is a list
    pr=A(pr,float);k=len(pr);d=np.diff(pr,axis=0);nn=np.stack([-d[:,1],d[:,0]],1);nn/=np.maximum(np.linalg.norm(nn,axis=1),1e-12)[:,None];a=phase+np.arange(n+1)/n*2*np.pi;V=[];N=[];F=[];S=[];o=0
    for i in range(k-1):
        def nm(j):
            if flat and True: q=nn[i]+(nn[j] if 0<=j<k-1 and nn[i]@nn[j]>np.cos(np.radians(crease)) else 0)
            else: q=nn[i]+(nn[j] if 0<=j<k-1 and nn[i]@nn[j]>np.cos(np.radians(crease)) else 0)
            return q/np.linalg.norm(q)
        for e,j in((i,i-1),(i+1,i+1)):
            q=nm(j);V.append(np.stack([np.full(n+1,pr[e,0]),pr[e,1]*np.cos(a),pr[e,1]*np.sin(a)],1));N.append(np.stack([np.full(n+1,q[0]),q[1]*np.cos(a),q[1]*np.sin(a)],1))
        c=np.arange(n)+o;t=n+1
        if pr[i+1,1]>1e-9: F.append(np.stack([c,c+t+1,c+t],1))
        if pr[i,1]>1e-9: F.append(np.stack([c,c+1,c+t+1],1))
        S.append(np.full(2*(n+1),s if np.isscalar(s) else s[i]));o+=2*(n+1)
    P=Part(np.concatenate(V),np.concatenate(N),np.concatenate(F),np.concatenate(S))
    fn=np.cross(P.V[P.F[:,1]]-P.V[P.F[:,0]],P.V[P.F[:,2]]-P.V[P.F[:,0]]);bad=(fn*P.N[P.F].mean(1)).sum(1)<0;P.F[bad]=P.F[bad][:,::-1];return P
def rot(ax,a):
    c,s=np.cos(a),np.sin(a);i,j=[(1,2),(2,0),(0,1)][ax];M=np.eye(3);M[i,i]=M[j,j]=c;M[i,j]=-s;M[j,i]=s;return M
# ---- the finish
def tri(part):
    import trimesh;return trimesh.Trimesh(part.V,part.F,process=False)
def split(part,L):   # no edge longer than L
    V,N,F,s=part.V,part.N,part.F,part.s
    for _ in range(12):
        e=np.stack([np.linalg.norm(V[F[:,i]]-V[F[:,(i+1)%3]],axis=1) for i in range(3)],1);w=e.argmax(1)
        # an edge is cut only where it is the longest of every triangle on it, or all of them are cut
        E=np.sort(np.stack([F,np.roll(F,-1,1)],-1),2);ar=np.linalg.norm(np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]),axis=1)/2;lng=((e.max(1)>L)&(ar>.03))|(e.max(1)>3.2)
        if not lng.any(): break
        k=E[np.arange(len(F)),w];pick=k[lng];code=lambda q:q[:,0].astype(np.int64)*len(V)+q[:,1];u=np.unique(code(pick));has=np.stack([np.isin(code(E[:,i]),u) for i in range(3)],1)
        mid={int(c):len(V)+i for i,c in enumerate(u)};a,b=u//len(V),u%len(V);n=N[a]+N[b];n/=np.maximum(np.linalg.norm(n,axis=1),1e-9)[:,None];C=np.stack([code(E[:,i]) for i in range(3)],1)
        V=np.concatenate([V,(V[a]+V[b])/2]);N=np.concatenate([N,n]);s=np.concatenate([s,s[a]]);nf=[F[~has.any(1)]];r=[]
        for f in np.where(has.any(1))[0]:
            t=[int(x) for x in F[f]];h=[i for i in range(3) if has[f,i]];m={i:mid[int(C[f,i])] for i in h}
            if len(h)==1: i=h[0];r+=[(t[i],m[i],t[(i+2)%3]),(m[i],t[(i+1)%3],t[(i+2)%3])]
            elif len(h)==2:
                i=[j for j in range(3) if j not in h][0];p,q,o=t[i],t[(i+1)%3],t[(i+2)%3];x,y=m[(i+1)%3],m[(i+2)%3];r+=[(o,y,x),(p,q,x),(p,x,y)]
            else: r+=[(t[0],m[0],m[2]),(t[1],m[1],m[0]),(t[2],m[2],m[1]),(m[0],m[1],m[2])]
        F=np.concatenate(nf+[A(r)])
    return Part(V,N,F,s)
def hemi(n,rng):
    i=np.arange(n)+.5;r=np.sqrt(i/n);a=np.pi*(1+5**.5)*i;return np.stack([r*np.cos(a),r*np.sin(a),np.sqrt(1-i/n)],1)
def shade(part,others,n=96,far=2.2,ground=True):   # how open each point is to the sky and the ground's light, 0..1
    import trimesh
    T=trimesh.Trimesh(np.concatenate([others.V]),others.F,process=False);R=T.ray;H=hemi(n,0);V,N=part.V,part.N;u=np.cross(N,np.where(np.abs(N[:,[2]])<.9,A([[0,0,1.]]),A([[1.,0,0]])));u/=np.linalg.norm(u,axis=1)[:,None];w=np.cross(N,u);a=np.zeros(len(V))
    for i in range(n):
        d=u*H[i,0]+w*H[i,1]+N*H[i,2];o=V+N*.004+d*.002;loc,ir,_=R.intersects_location(o,d,multiple_hits=False);t=np.full(len(V),1e9);t[ir]=np.linalg.norm(loc-o[ir],axis=1);v=ss(0,far,t)*.35+ss(0,far*.35,t)*.65
        if ground: g=np.where(d[:,2]<-1e-3,o[:,2]/np.maximum(-d[:,2],1e-3),1e9);v=np.where((g<t),.30+.55*ss(0,1.6,g),v)
        a+=v
    return a/n

def simplify(part,err,ratio=0.,lock=None,nw=.5):   # fewer triangles, the surface within err metres, its seams kept (meshoptimizer)
    import subprocess,os;S=os.environ['WORK'];n=f'{S}/tmp{os.getpid()}'
    np.concatenate([part.V,part.N],1).astype('<f4').tofile(n+'.v');part.F.astype('<u4').tofile(n+'.i')
    subprocess.run(['node',S+'/simplify.mjs',n,str(err),str(ratio),str(nw)],check=True);F=np.fromfile(n+'.o','<u4').reshape(-1,3).astype(int)
    for e in 'vio': os.unlink(n+'.'+e)
    u,i=np.unique(F,return_inverse=True);return Part(part.V[u],part.N[u],i.reshape(-1,3),part.s[u])
