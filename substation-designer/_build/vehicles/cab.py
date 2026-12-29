# The cab both trucks share
from vg import *
D=2.10;AY=1.30;AR=.60
def cab(F):
    PR=Tab(rounded([(.16,.35,.06),(.03,.45,.10),(0,.90,.3),(0,1.35,.3),(.02,1.74,.3),(.06,1.88,.12),(.33,2.80,.14),(.52,2.97,.25),(1.05,3.03,.4),(D,3.05,.12),(D,.98,.06),(.95,.98,.02),(.80,.35,.05)],9),.006)
    HW=spl([.30,.42,.60,1.0,1.75,1.90,2.40,2.85,3.05,3.2],[1.20,1.235,1.245,1.25,1.25,1.243,1.205,1.165,1.10,1.0]);Y=lambda p:p[:,1]-F;X=lambda p:np.abs(p[:,0])
    rho=lambda p:np.hypot(Y(p)-AY,p[:,2]-.5)
    def warp(p): q=np.minimum(X(p)/1.25,1.12);y=Y(p);w=1-ss(.2,1.35,y);return y-(.21*q**4+.05*q*q)*w,p[:,2]+.05*(X(p)/1.2)**2*ss(2.6,2.95,p[:,2])
    def hw(p): return HW(p[:,2])-.012*ss(1.60,1.64,p[:,2])*(1-ss(1.66,1.80,p[:,2]))+.012*(1-ss(.62,.76,rho(p)))
    def body(p): y,z=warp(p);d=smax(PR(y,z),(X(p)-hw(p)),.09+.07*ss(2.4,2.9,p[:,2])-.04*ss(1.4,2.0,Y(p)));return smax(d,-np.maximum(rho(p)-AR,.72-X(p)),.014)
    def fy(x,z):
        a,b=np.full(len(x),F-.3),np.full(len(x),F+1.2)
        for _ in range(30): m=(a+b)/2;i=body(np.stack([x,m,z],1))>0;a=np.where(i,m,a);b=np.where(i,b,m)
        return a
    def sx(y,z):
        a,b=np.full(len(y),1.6),np.full(len(y),.8)
        for _ in range(30): m=(a+b)/2;i=body(np.stack([m,y,z],1))>0;a=np.where(i,m,a);b=np.where(i,b,m)
        return a
    m=surface(body,(-1.34,F-.08,.28),(1.34,F+D+.08,3.14),.0165,False);print('hull',len(m.F));m.s[:]=WHITE;c=m.P[m.F].mean(1);fz=m.N[m.F].mean(1)[:,2]
    m.s[(rho(c)<AR+.003)&(X(c)<1.235)]=UNDER;m.s[(X(c)<.727)&(rho(c)<AR+.02)]=UNDER;m.s[(fz<-.6)&(c[:,2]<1.02)&(rho(c)>AR+.02)]=UNDER
    m.paint(lambda p:p[:,2]-.965,BLUE,[WHITE]);m.sink(lambda p:np.maximum.reduce([rho(p)-AR-.055,.9-X(p),AR-.05-rho(p)]),-.012,BLACK,.006,BLACK)
    # screen and side glass
    ws=lambda p:np.maximum(smax(smax(X(p)-1.085+.05*(p[:,2]-1.93),warp(p)[1]-2.765,.10),1.93-p[:,2],.07),Y(p)-.95)
    m.sink(ws,.006,GRILLE,.005,GRILLE);m.paint(lambda p:ws(p)+.034,GLASS)
    m.sink(lambda p:np.maximum.reduce([np.abs(p[:,2]-1.862)-.042,X(p)-1.10,Y(p)-.6]),.004,GRILLE,.004)
    sw=poly([(.40,1.97,.05),(.615,2.70,.09),(1.36,2.71,.08),(1.36,1.93,.07),(.92,1.86,.2)]);sf=lambda p:np.maximum(sw(Y(p),p[:,2]),.8-X(p));m.sink(sf,.007,GRILLE,.005,GRILLE);m.paint(lambda p:sf(p)+.024,GLASS)
    # front: grille, bumper intake, lamps
    G=poly([(-.3,1.02),(.70,1.02,.06),(.82,1.14,.08),(.77,1.47,.05),(-.3,1.47)]);m.sink(lambda p:np.maximum(G(X(p),p[:,2]),Y(p)-.4),.055,GRILLE,.010,BLACK)
    B=poly([(-.3,.42),(.52,.42,.04),(.60,.52,.04),(.55,.62,.04),(-.3,.62)]);m.sink(lambda p:np.maximum(B(X(p),p[:,2]),Y(p)-.4),.045,GRILLE,.008,BLACK)
    tf=lambda p:X(p)+.9*np.maximum(0,Y(p)-.20);LP=poly([(.70,.70,.03),(.76,.60,.05),(1.10,.60,.10),(1.27,.70,.05),(1.26,.87,.04),(1.05,.885,.08),(.73,.855,.03)]);lamp=lambda p:np.maximum(LP(tf(p),p[:,2]),Y(p)-.68);m.sink(lamp,.012,HEAD,.005,GRILLE)
    dr=lambda p:np.maximum(np.abs(lamp(p)+.024)-.0075,.835-p[:,2]);m.refine(dr,.008,.007);m.paint(dr,LED)
    for a,b,r in((.855,.725,.060),(1.02,.735,.060)): 
        c=lambda p:np.hypot(tf(p)-a,p[:,2]-b);m.sink(lambda p:np.maximum(c(p)-r,Y(p)-.7),-.006,CHROME,.006,CHROME);m.sink(lambda p:np.maximum(c(p)-r+.012,Y(p)-.7),-.006,LENS,.005,GRILLE)
    m.paint(lambda p:np.maximum(lamp(p)+.028,1.13-tf(p)),AMBER)
    m.sink(lambda p:np.maximum(np.hypot(tf(p)-.78,p[:,2]-.505)-.048,Y(p)-.5),.010,HEAD,.005,GRILLE);m.sink(lambda p:np.maximum(np.hypot(tf(p)-.78,p[:,2]-.505)-.032,Y(p)-.5),-.005,LENS,.004)
    # steps
    ST=poly([(.30,.45,.03),(.30,.90,.03),(.63,.90,.03),(.60,.45,.03)]);m.sink(lambda p:np.maximum(ST(Y(p),p[:,2]),.95-X(p)),.17,GRILLE,.012,BLACK)
    # gaps: door, bumper, corner panels, front flap, side panel
    DR=poly([(.27,1.02,.05),(.315,1.95,.2),(.53,2.80,.10),(1.45,2.81,.08),(1.45,1.02,.05)]);m.gap(lambda p:np.maximum(np.abs(DR(Y(p),p[:,2])),.85-X(p)),.007,.010)
    m.gap(lambda p:np.maximum(np.abs(p[:,2]-.965),Y(p)-.72),.007,.010)
    m.gap(lambda p:np.maximum.reduce([np.abs(X(p)-1.0),Y(p)-.5,.965-p[:,2],p[:,2]-1.80]),.006,.009);m.gap(lambda p:np.maximum.reduce([np.abs(p[:,2]-1.535),X(p)-1.0,Y(p)-.5]),.006,.009)
    m.gap(lambda p:np.maximum.reduce([np.abs(Y(p)-1.60),.95-X(p),1.0-p[:,2],p[:,2]-2.84]),.005,.006)
    HD=poly([(1.20,1.285,.02),(1.20,1.355,.02),(1.40,1.355,.02),(1.40,1.285,.02)]);m.sink(lambda p:np.maximum(HD(Y(p),p[:,2]),.9-X(p)),.022,GRILLE,.006)
    L=[m.out()]
    for z in(1.075,1.155,1.235,1.315,1.395):
        w=np.interp(z,[1.02,1.14,1.47],[.68,.80,.76]);x=np.linspace(-w,w,17);y=fy(x,np.full(17,z));q=np.stack([x,y+.014,np.full(17,z)],1);b=tube(q,.021,SILVER,8);b.V[:,2]=z+(b.V[:,2]-z)*.72;L.append(b)
    for z in(.475,.525,.575): w=.52;x=np.linspace(-w,w,13);L.append(tube(np.stack([x,fy(x,np.full(13,z))+.012,np.full(13,z)],1),.010,BLACK,6))
    y0=fy(A([0.]),A([.735]))[0];L+=[rbox((-.27,.27),(y0-.014,y0+.01),(.675,.795),.005,BLACK),rbox((-.26,.26),(y0-.018,y0-.008),(.682,.788),.003,PLATE)]
    # wipers
    for x0,x1,z1 in((-.98,-.30,2.06),(-.30,.38,2.06),(.38,1.02,2.06)):
        x=np.linspace(x0+.08,x1-.02,9);z=np.linspace(1.975,z1,9);y=fy(x,z);L.append(tube(np.stack([x,y-.016,z],1),.009,GRILLE,6));a,b=x1-.06,(x0+x1)/2;L.append(tube([(a,fy(A([a]),A([1.86]))[0]-.012,1.865),(b,y[4]-.032,z[4]+.004)],.010,GRILLE,6))
    H=[]
    for z,d in((.555,.02),(.735,.05)): H+=[rbox((1.10,1.225-d),(F+.33,F+.60),(z-.012,z+.012),.006,DECK)]
    x=sx(A([F+1.3]),A([1.33]))[0];H.append(rbox((x-.012,x+.006),(F+1.215,F+1.385),(1.322,1.345),.006,BLACK,1))
    for y,z0,z1 in((1.53,1.15,2.05),):
        x0,x1=sx(A([F+y]*2),A([z0,z1]));H.append(tube([(x0-.01,F+y,z0-.05),(x0+.045,F+y,z0),(x1+.05,F+y,z1),(x1-.01,F+y,z1+.05)],.014,BLACK,8))
    # mirrors
    c0=A([1.415,F+.20,2.30]);
    def mir(p):
        q=(p-c0)/A([.105,.095,.33]);d=((np.abs(q)**3.2).sum(1)**(1/3.2)-1)*.10;d=smax(d,p[:,1]-c0[1]-.045,.012);return d
    mm=surface(mir,c0-A([.14,.13,.37]),c0+A([.14,.13,.37]),.0125,False);mm.s[:]=GRILLE;mm.paint(lambda p:np.maximum(p[:,1]-c0[1]-.02,-(p[:,1]-c0[1]+.2)),WHITE);RB=lambda a,b,h,k:(lambda p:np.maximum(smax(np.abs(p[:,0]-c0[0])-a,np.abs(p[:,2]-c0[2]-b)-h,k),c0[1]+.02-p[:,1]))
    mm.sink(RB(.080,.085,.195,.04),.006,CHROME,.005,GRILLE);mm.sink(RB(.080,-.215,.070,.04),.006,CHROME,.005,GRILLE);H.append(mm.out())
    for z in(2.02,2.56): x=sx(A([F+.36]),A([z]))[0];H.append(tube([(x-.02,F+.40,z),(1.30,F+.25,z+.01),(1.40,F+.20,z+.01)],.018,GRILLE,8))
    for x in(.50,.95): y=fy(A([x]),A([2.93]))[0];H.append(rbox((x-.055,x+.055),(y-.004,y+.06),(2.925,2.955),.012,AMBER,1))
    for q in(.78,):   # beacons
        L_=lathe([(0,.080),(.035,.080),(.036,.066),(.115,.058),(.140,.030),(.143,0)],[BLACK,BLACK,AMBER,AMBER,AMBER],24).map(A([[0,0,1],[0,1,0],[-1,0,0]]) if 0 else A([[0,0,-1],[0,1,0],[1,0,0]])).move((q,F+1.35,3.015));H.append(L_)
    L+=both(H)
    # the sun visor: a bent sheet off the roof's edge
    n=21;x=np.linspace(-1.09,1.09,n);yt=fy(x,np.full(n,2.90));yb=fy(x,np.full(n,2.76));e=.10*np.ones(n)
    a=np.stack([x,yt-.02,np.full(n,2.915)],1);b=np.stack([x,yb-.10,np.full(n,2.755)],1);t=A([0,-.008,.012]);V=np.concatenate([a,b,a-t*1.2,b-t*1.2]);f=[]
    for i in range(n-1):
        for u,v,s in((0,n,1),(2*n,3*n,-1),(n,3*n,1),(0,2*n,-1)): q=(u+i,v+i,v+i+1,u+i+1);q=q if s>0 else q[::-1];f+=[(q[0],q[1],q[2]),(q[0],q[2],q[3])]
    f+=[(0,2*n,3*n),(0,3*n,n),(n-1,2*n-1,4*n-1),(n-1,4*n-1,3*n-1)];mv=Mesh(V,np.tile([0,-1.,0],(4*n,1)),A(f),GLASS,0);mv.g=np.repeat([1,2,3,4],2).tolist()*(n-1)+[5,5,6,6];mv.g=A(mv.g);mv.s[:]=GLASS;L.append(mv.out())
    for s in(-.7,0,.7): y=fy(A([s]),A([2.88]))[0];L.append(rbox((s-.015,s+.015),(y-.06,y+.02),(2.86,2.885),.005,BLACK))
    return L,body
