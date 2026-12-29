# From the raw parts to a model: fewer triangles, contact shading and a dirt mask at each point, the livery laid on, a GLB: python finish.py car|truck|ctruck in.raw out.glb
import sys,pickle,json,struct
from vg import *
K,RAW,DEST=sys.argv[1:4];d=pickle.load(open(RAW,'rb'));AS=2048/352;LOGO=(0,0,352/2048,1)
E={'car':(.0015,2.),'truck':(.0018,2.),'ctruck':(.0018,2.)}[K]
body=join([simplify(d['body'][0],E[0],0,E[1])]+[simplify(p,.0009 if K=='car' else .0014,0,1.) if len(p.F)>1500 else p for p in d['body'][1:]])
if K=='car':
    wh=join([simplify(d['wheel'][0],.0013,0,1.)]+d['wheel'][1:]);W={'steer':wh,'spin':wh};wheels=[('steer',-3.0),('spin',0.)];X={'steer':.925-.118,'spin':.925-.118};R=.36;axles=[-3.0,0.]
else: W={'steer':d['W']['steerL'],'spin':d['W']['spin']};wheels=d['wheels'];X={'steer':1.06};R=.5;axles=[y for _,y in wheels]
trailer=join(d['trailer']) if 'trailer' in d else None
placed=[]
for n,y in wheels:
    q=W[n[:4] if n=='spinT' else n]
    if n in X: placed+=[q.copy().map(np.eye(3) if s>0 else rot(2,np.pi)).move((s*X[n],y,R)) for s in(1,-1)]
    else: placed.append(q.copy().move((0,y,R)))
L=.42;body=split(body,L);trailer=split(trailer,L) if trailer else None
allp=join([body]+placed+([trailer] if trailer else []));back=body.V[:,1].max()
def mask(p,ao,own):
    x,y,z=p.V.T;nz=p.N[:,2];low=1-ss(.12,1.25 if K=='car' else 2.3,z);spray=np.zeros(len(z))
    for a in own: spray=np.maximum(spray,np.exp(-((y-a-.62)/.55)**2)*np.exp(-((z-.42)/.42)**2)+.5*np.exp(-((y-a+.35)/.5)**2)*np.exp(-((z-.40)/.33)**2))
    end=own is not None and p.V[:,1].max();rear=ss(.5,.9,p.N[:,1])*ss(end-.5,end-.05,y)*(1-ss(.5,2.6 if K!='car' else 1.5,z))
    m=.40*low**1.3+.42*spray+.30*rear+.20*np.clip(nz,0,1)**3+.34*np.clip(.75-ao,0,1)+.05
    m=np.where(np.isin(p.s,[UNDER,FRAME,RUBBER]),np.minimum(m+.12,.62),m);m=np.where(np.isin(p.s,[GLASS]),m*.55,m);m=np.where(np.isin(p.s,[LED,LENS,CHROME,HEAD,TAIL,AMBER,PLATE]),m*.75,m);return np.clip(m,0,1)
def coat(p,occ,own,ground=True,n=128):
    ao=shade(p,occ,n,2.2,ground)
    # a corner of a wide panel that a trim covers is not dark across the panel
    E=np.concatenate([p.F[:,[0,1]],p.F[:,[1,2]],p.F[:,[2,0]]]);E=np.concatenate([E,E[:,::-1]]);E=E[np.linalg.norm(p.V[E[:,0]]-p.V[E[:,1]],axis=1)>.14]
    for _ in range(5): q=ao.copy();np.maximum.at(q,E[:,0],.86*ao[E[:,1]]);ao=q
    p.ao=ao;p.m=mask(p,ao,own);return p
def wcoat(p):
    ao=shade(p,p,96,.35,False);r=np.hypot(p.V[:,1],p.V[:,2]);p.ao=ao;p.m=np.clip(np.where(p.s==RUBBER,.36+.12*(r>R-.03),.22+.25*(1-ao)),0,1);return p
own=[a for a in axles if a<2] ;coat(body,allp,own);print('body',len(body.F),len(body.V),'ao',body.ao.min().round(2),body.ao.mean().round(2),'m',body.m.mean().round(2))
if trailer: coat(trailer,allp,[y for n,y in wheels if n=='spinT']);print('trailer',len(trailer.F),len(trailer.V))
for k in {id(v):v for v in W.values()}.values(): wcoat(k);print('wheel',len(k.F),len(k.V))
# ---- the livery
import trimesh
RT={'+z':(1,0,0),'+x':(0,1,0),'-x':(0,-1,0),'-y':(1,0,0),'+y':(-1,0,0)};OUT={'+x':(1,0,0),'-x':(-1,0,0),'+y':(0,1,0),'-y':(0,-1,0),'+z':(0,0,1)}
def decal(o,side,c,w,h,uv=(0,0,1,1),n=(1,1),lift=.0035,up=(0,0,1),keep=None):
    T=trimesh.Trimesh(o.V,o.F,process=False);rt,out,up=A(RT[side],float),A(OUT[side],float),A(up,float);a,b=np.meshgrid(np.linspace(0,1,n[0]+1),np.linspace(0,1,n[1]+1));a,b=a.ravel(),b.ravel();p=A(c,float)+rt*((a-.5)*w)[:,None]+up*((b-.5)*h)[:,None]
    loc,ir,it=T.ray.intersects_location(p+out*30,np.tile(-out,(len(p),1)),multiple_hits=False);assert len(ir)==len(p),(side,c,len(ir),len(p));q=np.zeros_like(p);N=q.copy();q[ir]=loc;bc=trimesh.triangles.points_to_barycentric(T.triangles[it],loc);N[ir]=(o.N[o.F[it]]*bc[...,None]).sum(1);N/=np.linalg.norm(N,axis=1)[:,None]
    bad=(N@out)<.25;N[bad]=out;dep=(q@out);med=np.median(dep);
    if keep: q=q+out*np.clip(med-dep,0,None)[:,None]*(dep<med-.004)[:,None]
    uvs=np.stack([uv[0]+a*(uv[2]-uv[0]),1-uv[1]-b*(uv[3]-uv[1])],1);k=n[0]+1;i,j=np.meshgrid(np.arange(n[0]),np.arange(n[1]));e=(j*k+i).ravel();F=np.concatenate([np.stack([e,e+1,e+k+1],1),np.stack([e,e+k+1,e+k],1)]);P=Part(q+out*lift,N,F,0);P.uv=uvs;return P
def signs(L):
    o=np.cumsum([0]+[len(p.V) for p in L]);P=Part(np.concatenate([p.V for p in L]),np.concatenate([p.N for p in L]),np.concatenate([p.F+k for p,k in zip(L,o)]),0);P.uv=np.concatenate([p.uv for p in L]);return P
sd=('+x','-x')
if K=='car':
    w=1.60;lv=signs([decal(body,s,(0,-1.42,.775),w,w/AS,n=(40,10),keep=1) for s in sd]+[decal(body,'+y',(0,0,.815),1.02,1.02/AS,n=(16,4),keep=1),decal(body,'+z',(0,-3.18,0),.46,.46,LOGO,(14,14),up=(0,1,0)),decal(body,'-y',(0,0,.822),.122,.122,LOGO,(2,2),lift=.002)])
elif K=='truck':
    F=-9.725;lv=signs([decal(body,s,(0,-2.5,2.52),8.4,8.4/AS,n=(1,1),lift=.012) for s in sd]+[decal(body,s,(0,F+.90,1.50),.50,.50,LOGO,(8,8),keep=1) for s in sd]+[decal(body,'+y',(0,0,3.10),1.9,1.9/AS,n=(1,1),lift=.05),decal(body,'-y',(0,0,1.665),1.44,1.44/AS,n=(20,2))])
    for p in(): pass
else:
    F=-4.80;lv=signs([decal(body,s,(0,F+.90,1.50),1.02,1.02/AS,n=(14,4),keep=1) for s in sd]+[decal(body,'+y',(0,0,2.30),1.9,1.9/AS,n=(8,2)),decal(body,'-y',(0,0,1.665),1.44,1.44/AS,n=(20,2))]);lt=signs([decal(trailer,s,(0,4.95,.82),3.35,3.35/AS,n=(1,1)) for s in sd])
# ---- out
B=bytearray();J=dict(asset=dict(version='2.0'),scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],accessors=[],bufferViews=[],materials=[dict(name='palette'),dict(name='livery')])
def acc(a,t,tgt):
    a=a.astype('<f4' if t!='SCALAR' else '<u4');J['bufferViews'].append(dict(buffer=0,byteOffset=len(B),byteLength=a.nbytes,target=tgt));B.extend(a.tobytes());q=dict(bufferView=len(J['bufferViews'])-1,componentType=5126 if t!='SCALAR' else 5125,count=len(a) if t!='SCALAR' else a.size,type=t)
    if t=='VEC3': q.update(min=a.min(0).tolist(),max=a.max(0).tolist())
    J['accessors'].append(q);return len(J['accessors'])-1
yup=lambda v:np.stack([v[:,0],v[:,2],-v[:,1]],1)
def mesh(p,name,mat):
    uv=p.uv if mat else np.stack([(p.s+.04+.92*p.m)/32,p.ao],1)
    if mat: uv=uv
    J['meshes'].append(dict(name=name,primitives=[dict(attributes=dict(POSITION=acc(yup(p.V),'VEC3',34962),NORMAL=acc(yup(p.N),'VEC3',34962),TEXCOORD_0=acc(uv,'VEC2',34962)),indices=acc(p.F.reshape(-1),'SCALAR',34963),material=mat)]));return len(J['meshes'])-1
def node(name,m=None,at=(0,0,0),turn=False,kids=None):
    q=dict(name=name,translation=[float(at[0]),float(at[2]),float(-at[1])])
    if m is not None: q['mesh']=m
    if turn: q['rotation']=[0,1,0,0]
    if kids: q['children']=kids
    J['nodes'].append(q);return len(J['nodes'])-1
top=[node('body',mesh(body,'body',0)),node('livery',mesh(lv,'livery',1))];M={id(v):mesh(v,'wheel'+k,0) for k,v in W.items()};kids=[]
for n,y in wheels:
    q=W['spin' if n=='spinT' else n]
    if n in X: top+=[node(n+('L' if s>0 else 'R'),M[id(q)],(s*X[n],y,R),s<0) for s in(1,-1)]
    else: (kids if n=='spinT' else top).append(node(n,M[id(q)],(0,y,R)))
if trailer: kids.append(node('liveryT',mesh(lt,'liveryT',1)));top.append(node('trailer',mesh(trailer,'trailer',0),kids=kids))
J['scenes'][0]['nodes']=top;J['buffers']=[dict(byteLength=len(B))];j=json.dumps(J).encode();j+=b' '*(-len(j)%4);B+=b'\0'*(-len(B)%4)
open(DEST,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(j)+len(B))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(B),b'BIN\0')+bytes(B))
al=join([body]+placed+([trailer] if trailer else []));print(K,'drawn',len(al.F),'box',al.V.min(0).round(3),al.V.max(0).round(3))
