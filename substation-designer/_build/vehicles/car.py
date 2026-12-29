# The car. Metres, z up, facing -y, the origin under the rear axle: python car.py out.raw
import sys
from vg import *
PR=Tab(rounded([(-3.62,.23,.08),(-3.84,.33,.10),(-3.90,.56,.12),(-3.885,.80,.10),(-3.81,1.015,.12),(-3.42,1.115,.40),(-2.72,1.185,.12),(-1.86,1.655,.42),(-1.25,1.735,.55),(-.35,1.725,.6),(.42,1.655,.10),(.50,1.60,.04),(.72,1.16,.12),(.79,1.02,.06),(.775,.68,.05),(.80,.60,.05),(.80,.42,.08),(.70,.27,.08),(.3,.23,.1)],9),.006)
HW=spl([.15,.30,.45,.62,.80,.93,1.02,1.10,1.16,1.40,1.62,1.85],[.84,.885,.915,.932,.940,.937,.922,.888,.862,.772,.672,.56])
AX=[(-3.0,.37),(0,.37)]
def rho(p): return np.minimum(*[np.hypot(p[:,1]-y,p[:,2]-z) for y,z in AX])
def hw(p):
    y,z=p[:,1],p[:,2];w=HW(z)-.010*ss(.915,.955,z-.012*(y+1.5))-.018*np.exp(-((z-.57)/.10)**2)*ss(-2.45,-2.1,y)*(1-ss(-.75,-.45,y))
    return w-.045*ss(-3.0,-3.9,y)-.04*ss(0,.8,y)-.05*ss(-.6,.6,y)*ss(1.1,1.3,z)+.020*(1-ss(.46,.62,rho(p)))
def warp(p):
    x=np.abs(p[:,0]);q=np.minimum(x/.94,1.15);y=p[:,1];wF=1-ss(-3.3,-1.6,y);return y-(.38*q**3+.05*q*q)*wF+.19*q**3*ss(-.4,.6,y),p[:,2]+.05*(x/.8)**2*ss(.8,1.0,p[:,2])
def body(p):
    x=np.abs(p[:,0]);y,z=warp(p);d=smax(PR(y,z),(x-hw(p))*.95,.05+.05*ss(1.3,1.6,p[:,2]));return smax(d,-np.maximum(rho(p)-.425,.60-x),.012)
def front_y(x,z):   # the nose's y at (x, z)
    a,b=np.full(len(x),-4.3),np.full(len(x),-3.0)
    for _ in range(30): m=(a+b)/2;i=body(np.stack([x,m,z],1))>0;a=np.where(i,m,a);b=np.where(i,b,m)
    return a
def side_x(y,z):
    a,b=np.full(len(y),1.3),np.full(len(y),.3)
    for _ in range(30): m=(a+b)/2;i=body(np.stack([m,y,z],1))>0;a=np.where(i,m,a);b=np.where(i,b,m)
    return a
def wheel(R=.36,W=.118,r=.245):
    # the tyre: tread with four grooves, round shoulders, a side wall with a raised band
    g=[(-W+.012,r+.004),(-W+.002,r+.03),(-W-.004,r+.062),(-W+.004,R-.035),(-W+.018,R-.013),(-W+.036,R-.003)]
    T=[(W-.012-0,r+.004)];half=[(-W+.012,r-.004),(-W-.001,r+.012),(-W-.004,r+.05),(-W+.001,R-.040),(-W+.012,R-.018),(-W+.030,R-.005)]
    tr=[]
    for c in(-.056,-.019,.019,.056): tr+=[(c-.006,R-.0005),(c-.0045,R-.009),(c+.0045,R-.009),(c+.006,R-.0005)]
    pr=half+tr+[(-x,y) for x,y in half[::-1]];tyre=lathe(pr,RUBBER,48)
    # x outward: the rim, its barrel and lip
    X=W;rim=lathe([(-X+.02,r-.002),(X-.030,r-.012),(X-.012,r-.006),(X-.004,r+.004),(X-.002,r-.004),(X-.008,r-.014),(X-.030,r-.022),(-X+.03,r-.030)],ALLOY,48)
    # five double spokes, dished
    def f(p):
        x,a,q=p[:,0],np.arctan2(p[:,2],p[:,1]),np.hypot(p[:,1],p[:,2]);k=2*np.pi/5;b=(a+k/2)%k-k/2;t=np.abs(b)*q;sp=np.abs(t-(.030+.030*(q/.22)))-(.0145+.004*(q/.22)**2)
        face=X-.030-.030*np.exp(-(q/.10)**2)*0-.022*(1-(q/.225)**2)
        hub=q-.062;d=smin(sp*.95,hub,.022);d=smin(d,.217-q,.018);d=smax(d,q-.236,.004);d=smax(d,x-face,.012);return smax(d,face-.030-x,.006)
    m=surface(f,(.02,-.245,-.245),(.115,.245,.245),.0042,False);m.s[:]=ALLOY
    m.paint(lambda p:np.maximum(np.hypot(p[:,1],p[:,2])-.030,X-.062-p[:,0]),BLUE)
    for i in range(5):
        a=i*2*np.pi/5+np.pi/5;m.sink(lambda p:np.maximum(np.hypot(p[:,1]-.046*np.cos(a),p[:,2]-.046*np.sin(a))-.008,X-.070-p[:,0]),.006,FRAME)
    disc=lathe([(-.012,.055),(-.012,.165),(.010,.165),(.010,.085),(.03,.08),(.03,0)],DECK,40);cal=join([rbox((-.030,.028),(-.055,.055),(.105,.185),.012,CALIPER,2)]);back=lathe([(-.06,.0),(-.055,.18),(-.045,.225)],UNDER,28)
    return m,[tyre,rim,disc,cal,back]
def build():
    m=surface(body,(-1.02,-4.0,.14),(1.02,.92,1.86),.0125,False);X=lambda p:np.abs(p[:,0])
    print('hull',len(m.F))
    m.s[:]=WHITE;fz=m.N[m.F].mean(1)[:,2];c=m.P[m.F].mean(1)
    # inside the wells and under the floor
    under=lambda p:np.maximum(p[:,2]-.262,0*p[:,0]-1)
    m.s[(rho(c)<.4265)&(np.abs(c[:,0])<.92)]=UNDER;m.s[(np.abs(c[:,0])<.606)&(rho(c)<.44)]=UNDER;m.s[(fz<-.6)&(c[:,2]<.30)]=UNDER
    def zc(y): return .405+.085*ss(-3.1,-3.6,y)+.10*ss(.25,.60,y)
    m.paint(lambda p:smin(rho(p)-.480,p[:,2]-zc(p[:,1]),.05),BLACK,[WHITE]);
    i=m.s==BLACK
    # glass
    dlo=poly([(-2.36,1.168,.03),(-1.72,1.580,.12),(-1.15,1.625,.3),(-.35,1.610,.3),(.20,1.552,.08),(.47,1.215,.07),(.42,1.176,.04)]);fd=lambda p:np.maximum(dlo(p[:,1],p[:,2]),.45-X(p))
    m.sink(fd,.004,GRILLE,.004,GRILLE)
    pil=lambda p:np.minimum(np.abs(p[:,1]+1.215-.05*(p[:,2]-1.2))-.045,np.abs(p[:,1]+.165+.10*(p[:,2]-1.2))-.040)
    m.sink(lambda p:smax(fd(p)+.018,-pil(p),.03),.003,GLASS,.002,GRILLE)
    W=lambda p:warp(p)
    ws=lambda p:np.maximum(smax(smax(X(p)-(hw(p)-.070),W(p)[1]-1.628,.10),1.196-W(p)[1],.05),p[:,1]+1.55)
    m.sink(ws,.003,GRILLE,.003,GRILLE);m.paint(lambda p:ws(p)+.030,GLASS)
    rw=lambda p:np.maximum(smax(smax(X(p)-(hw(p)-.105),W(p)[1]-1.582,.07),1.200-W(p)[1],.07),.30-p[:,1])
    m.sink(rw,.003,GRILLE,.003,GRILLE);m.paint(lambda p:rw(p)+.026,GLASS)
    m.sink(lambda p:np.maximum.reduce([-2.80-W(p)[0],W(p)[1]-1.192,X(p)-.785,p[:,1]+2.30]),.006,GRILLE,.004)
    # lamps and grille
    tf=lambda p:X(p)+.9*np.maximum(0,p[:,1]+3.60);LP=poly([(.44,.875,.02),(.50,.812,.03),(.86,.832,.08),(1.03,.93,.04),(1.00,.990,.04),(.80,.968,.08),(.46,.925,.02)]);lamp=lambda p:np.maximum(LP(tf(p),p[:,2]),p[:,1]+3.05)
    m.sink(lamp,.010,HEAD,.004,GRILLE)
    tz=lambda p:(tf(p),p[:,2])
    def drl(p): t,z=tz(p);return np.maximum(np.abs(lamp(p)+.017)-.0055,.900+.075*(t-.45)-z)
    m.refine(lambda p:drl(p),.006,.005);m.paint(drl,LED)
    for a,b in((.585,.873),(.715,.884)):
        c=lambda p:np.hypot(tf(p)-a,p[:,2]-b);m.sink(lambda p:c(p)-.031,-.004,CHROME,.004,CHROME);m.sink(lambda p:c(p)-.024,-.004,LENS,.004,GRILLE)
    m.paint(lambda p:np.maximum(np.hypot((tf(p)-.90)/1.6,p[:,2]-.905)-.022,lamp(p)+.02),AMBER)
    GP=poly([(-.2,.700),(.33,.700,.05),(.425,.80,.05),(.415,.935,.03),(-.2,.948)]);m.sink(lambda p:np.maximum(GP(X(p),p[:,2]),p[:,1]+3.4),.040,GRILLE,.006,CHROME)
    LI=poly([(-.2,.325),(.50,.325,.05),(.60,.395,.05),(.52,.475,.05),(-.2,.475)]);m.sink(lambda p:np.maximum(LI(X(p),p[:,2]),p[:,1]+3.4),.035,GRILLE,.006,BLACK)
    m.sink(lambda p:np.maximum(np.hypot(tf(p)-.745,p[:,2]-.415)-.042,p[:,1]+3.2),.010,HEAD,.004,GRILLE);m.sink(lambda p:np.maximum(np.hypot(tf(p)-.745,p[:,2]-.415)-.026,p[:,1]+3.2),-.004,LENS,.004)
    m.paint(lambda p:np.maximum.reduce([p[:,2]-.300,X(p)-.44,p[:,1]+3.62]),SILVER,[BLACK,UNDER]);m.paint(lambda p:np.maximum.reduce([p[:,2]-.330,X(p)-.40,.60-p[:,1]]),SILVER,[BLACK,UNDER])
    tr=lambda p:X(p)+.9*np.maximum(0,.52-p[:,1]);TP=poly([(.50,.958,.02),(.86,.922,.05),(1.12,.985,.04),(1.08,1.072,.03),(.80,1.070,.06),(.52,1.018,.02)]);tail=lambda p:np.maximum(TP(tr(p),p[:,2]),.15-p[:,1])
    m.refine(lambda p:np.maximum(np.abs(p[:,2]-.988)-.015,.4-p[:,1]),.008,.007);bar=lambda p:np.maximum.reduce([np.abs(p[:,2]-.988)-.015,X(p)-.53,.4-p[:,1]]);m.sink(lambda p:np.minimum(tail(p),bar(p)),-.006,TAIL,.004,GRILLE)
    m.paint(lambda p:np.maximum(np.abs(tail(p)+.020)-.005,.35-X(p)),RED);m.paint(lambda p:np.maximum(tail(p)+.028,np.abs(tr(p)-.66)-.045),CHROME);m.paint(lambda p:np.maximum(tail(p)+.028,np.abs(tr(p)-.775)-.045),AMBER)
    m.paint(lambda p:np.maximum.reduce([np.abs(p[:,2]-.545)-.014,np.abs(X(p)-.66)-.10,.4-p[:,1]]),RED)
    m.sink(lambda p:np.maximum(smax(X(p)-.300,np.abs(p[:,2]-.475)-.075,.03),.5-p[:,1]),.022,BLACK,.008,BLACK)
    # panel gaps
    door=[curve([(-2.44,1.15),(-2.42,.74,.25),(-2.27,.462,.12),(-1.20,.462)]),A([(-1.215,1.18),(-1.215,.462)]),curve([(-1.3,.462),(-.66,.462,.08),(-.50,.66,.2),(-.30,.90,.25),(-.17,1.02,.15),(-.155,1.18)])]
    m.gap(lambda p:np.maximum.reduce([np.minimum.reduce([pline(l,p[:,1],p[:,2]) for l in door]),.45-X(p),p[:,2]-1.166]))
    bn=curve([(.795,-2.60),(.80,-3.2,.3),(.735,-3.62)]);m.gap(lambda p:np.maximum(pline(bn,X(p),p[:,1]),np.maximum(.985-W(p)[1],p[:,1]+2.62)))
    m.gap(lambda p:np.maximum.reduce([np.abs(W(p)[0]+3.80),X(p)-.80,p[:,1]+3.30,.93-p[:,2]]),.006)
    tg=curve([(.735,1.25),(.745,.98,.2),(.715,.655,.08),(0,.650)]);m.gap(lambda p:np.maximum.reduce([pline(tg,X(p),p[:,2]),.42-p[:,1],p[:,2]-1.25]))
    m.gap(lambda p:np.maximum(np.minimum(pline(A([(-3.44,.48),(-3.40,.86)]),p[:,1],p[:,2]),pline(A([(.44,.58),(.40,.95)]),p[:,1],p[:,2])),.5-X(p)))
    fl=poly([(.06,.93,.03),(.20,.93,.03),(.20,1.035,.03),(.06,1.035,.03)]);m.gap(lambda p:np.maximum(np.abs(fl(p[:,1],p[:,2])),.5-p[:,0]))
    L=[m.out()]
    # ---- what stands on it
    for z in(.738,.780,.822,.864,.906):
        w=np.interp(z,[.70,.80,.935],[.355,.415,.408]);x=np.linspace(-w,w,15);y=front_y(x,np.full(15,z));L.append(tube(np.stack([x,y+.013,np.full(15,z)],1),.0075,CHROME if z in(.822,) else BLACK,6))
    for z in(.375,.425): w=.52;x=np.linspace(-w,w,13);y=front_y(x,np.full(13,z));L.append(tube(np.stack([x,y+.016,np.full(13,z)],1),.008,BLACK,6))
    y0=front_y(A([0.]),A([.585]))[0];L.append(rbox((-.26,.26),(y0-.014,y0+.004),(.530,.642),.005,BLACK,1));L.append(rbox((-.25,.25),(y0-.018,y0-.010),(.537,.635),.003,PLATE,1))
    L.append(rbox((-.255,.255),(.775,.792),(.420,.532),.004,PLATE,1))
    b=cyl((0,y0-.0,.822),(0,y0-.0,.822+.001),.0,GRILLE) if 0 else None
    yb=front_y(A([0.]),A([.822]))[0];L.append(cyl((0,yb+.03,.822),(0,yb-.008,.822),.070,CHROME,32,.006))
    # handles, mirrors, rails, wipers, aerial
    H=[]
    for y in(-1.42,-.36): x=side_x(A([y-.07,y,y+.07]),np.full(3,.99));H.append(tube([(x[0]-.012,y-.105,.988),(x[0]+.022,y-.082,.990),(x[1]+.030,y,.992),(x[2]+.022,y+.082,.994),(x[2]-.012,y+.105,.994)],[.010,.013,.0135,.013,.010],WHITE,8))
    def mir(p):
        q=(p-A([1.035,-2.205,1.222]))/A([.122,.084,.086]);r=np.linalg.norm(np.abs(q)**2.6,axis=1)**(1/2.6) if 0 else (np.abs(q)**2.8).sum(1)**(1/2.8);d=(r-1)*.08;d=smax(d,p[:,1]+2.158+.12*(1.03-p[:,0]),.012);a=np.maximum(np.hypot((p[:,1]+2.215)/1.5,p[:,2]-1.150)-.020,np.maximum(p[:,0]-1.0,.84-p[:,0]));return smin(d,a,.03)
    mm=surface(mir,(.80,-2.32,1.09),(1.19,-2.10,1.33),.008,False);mm.s[:]=WHITE;mm.paint(lambda p:p[:,2]-1.165,GRILLE);mm.sink(lambda p:np.maximum((np.abs((p-A([1.035,0,1.222]))[:,[0,2]]/A([.105,.070]))**3).sum(1)**(1/3)*.06-.06,-2.185-p[:,1]),.005,CHROME,.004,GRILLE);mm.paint(lambda p:np.maximum(np.abs(p[:,2]-1.212)-.007,np.maximum(p[:,1]+2.235,1.03-p[:,0])),AMBER);H.append(mm.out())
    y=np.linspace(-1.62,.18,14);z=np.array([1.60]*14);x=np.full(14,.605);top=[]
    for a in y:
        lo,hi=1.3,2.0
        for _ in range(26): c=(lo+hi)/2;lo,hi=(lo,c) if body(A([[.605,a,c]]))[0]>0 else (c,hi)
        top.append(lo)
    top=A(top);h=top+.052;h[0]=top[0]-.01;h[-1]=top[-1]-.01;h[1]=top[1]+.045;h[-2]=top[-2]+.045;H.append(tube(np.stack([x,y,h],1),.016,BLACK,8))
    for k in(6,): H.append(rbox((.590,.620),(y[k]-.03,y[k]+.03),(top[k]-.01,h[k]),.008,BLACK))
    L+=both(H)
    def onws(x,z):
        a,b=np.full(len(x),-3.4),np.full(len(x),-1.4)
        for _ in range(30): m_=(a+b)/2;i=body(np.stack([x,m_,z],1))>0;a=np.where(i,m_,a);b=np.where(i,b,m_)
        return a
    for x0,x1,z0,z1 in((-.56,.02,1.185,1.235),(.12,.66,1.180,1.245)):
        x=np.linspace(x0,x1,9);z=np.linspace(z0,z1,9);y=onws(x,z);L.append(tube(np.stack([x,y-.012,z+.006],1),.006,GRILLE,6));L.append(tube([(x1-.05 if x0<0 else x1-.10,onws(A([x1-.05]),A([1.165]))[0]-.01,1.170),((x0+x1)/2,y[4]-.022,z[4]+.012)],.006,GRILLE,6))
    fin=surface(lambda p:smax(smax(np.abs(p[:,0])-.020*(1-ss(1.70,1.77,p[:,2])*.75),(p[:,2]-1.762),.02),np.maximum(p[:,1]-.20+.5*(p[:,2]-1.70),2.4*(p[:,2]-1.70)+.03-p[:,1]),.01),(-.04,-.02,1.64),(.04,.28,1.80),.007,False);fin.s[:]=BLACK;L.append(fin.out())
    # the rear wiper
    L.append(tube([(0,.733,1.195),(.02,.725,1.235),(.30,.655,1.262)],.007,GRILLE,6))
    for s in(1,-1): L.append(cyl((s*.47,.66,.300),(s*.47,.792,.300),.032,CHROME,18,.004))
    spokes,rest=wheel()
    return m,L,(spokes,rest)
if __name__=='__main__':
    import pickle;m,L,w=build();pickle.dump(dict(body=L,wheel=[w[0].out()]+w[1]),open(sys.argv[1],'wb'));print('done',len(L[0].F))
