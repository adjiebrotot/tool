# The box truck, or the tractor with its 40 ft skeletal trailer: python truck.py truck|ctruck out.raw
import sys,pickle
from vg import *
from cab import cab,D,AY as CA
K,OUT=sys.argv[1:3]
def tyre(c,w,R=.5,r=.285,n=32,fine=True):
    h=[(-w+.02,r-.004),(-w+.001,r+.02),(-w-.006,r+.085),(-w+.003,R-.065),(-w+.018,R-.024),(-w+.042,R-.003)];g=[]
    for x in((-.052,0,.052) if fine else ()): g+=[(x-.0075,R),(x-.005,R-.015),(x+.005,R-.015),(x+.0075,R)]
    return lathe([(x+c,q) for x,q in h+g+[(-a,b) for a,b in h[::-1]]],RUBBER,n)
def wheel(X,prof,nut,hole,n=32,r=.285):   # X: the rim's outer edge
    L=[lathe([(X+a,b) for a,b in prof],ALLOY,n)]
    for i in range(10):
        a=i*np.pi/5;c,s=np.cos(a),np.sin(a);L.append(cyl((X+nut[0],nut[1]*c,nut[1]*s),(X+nut[0]+.03,nut[1]*c,nut[1]*s),.0155,CHROME,6))
        a+=np.pi/10;c,s=np.cos(a),np.sin(a);x,q,dx,dq=hole;m=A([dx,dq])/np.hypot(dx,dq);o=A([X+x,q*c,q*s]);d=A([m[0],m[1]*c,m[1]*s]);L.append(cyl(o-d*.01,o+d*.0025,.021,GRILLE,10))
    return L
FR=wheel(.150,[(-.27,.265),(-.03,.262),(-.012,.270),(-.002,.292),(.003,.286),(-.004,.268),(-.035,.250),(-.040,.232),(-.012,.198),(-.004,.170),(-.006,.140),(.030,.124),(.050,.112),(.078,.086),(.086,.060),(.088,0)],(-.012,.166),(-.025,.214,.034,.028))
RR=wheel(1.245,[(-.30,.262),(-.03,.262),(-.012,.270),(-.002,.292),(.003,.286),(-.004,.268),(-.035,.254),(-.155,.246),(-.160,.232),(-.134,.200),(-.128,.170),(-.130,.140),(-.090,.126),(-.030,.118),(-.012,.100),(-.006,.062),(-.005,0)],(-.136,.166),(-.147,.215,.032,.026))
steer=join([tyre(0,.152)]+FR+[lathe([(.02,0),(.02,.262)],UNDER,20)]);side=[tyre(1.095,.146),tyre(.775,.146,n=24,fine=False),lathe([(.64,.0),(.64,.28)],UNDER,20)]+RR
W=dict(steerL=steer,spin=join(side+[p.copy().map(rot(2,np.pi)) for p in side]))
def guard(y,z=.5,r=.575,x0=.60,x1=1.22,a0=12,a1=168,s=BLACK):   # a mudguard: an arc of sheet over a wheel, with rolled edges
    a=np.radians(np.linspace(a0,a1,17));P=[];pr=[(x0,r),(x1-.02,r),(x1,r-.02),(x1,r-.045),(x1-.010,r-.045),(x1-.012,r-.022),(x1-.026,r-.012),(x0,r-.012)];n=len(pr);V=A([[(x,y+q*np.cos(t),z+q*np.sin(t)) for x,q in pr] for t in a]);F=[];g=[]
    for i in range(16):
        for j in range(n): k=(j+1)%n;F+=[(i*n+j,(i+1)*n+k,(i+1)*n+j),(i*n+j,i*n+k,(i+1)*n+k)];g+=[j%7+1]*2
    for e in(0,16): 
        o=[e*n+j for j in range(n)]
        for t in((0,1,6),(0,6,7),(1,2,5),(1,5,6),(2,3,4),(2,4,5)): F.append([o[k] for k in t]);g.append(7)
    m=Mesh(V.reshape(-1,3),np.zeros((17*n,3))+[0,0,1.],A(F),s,0);m.g=A(g);p=m.out();fn=np.cross(p.V[p.F[:,1]]-p.V[p.F[:,0]],p.V[p.F[:,2]]-p.V[p.F[:,0]]);c=p.V[p.F].mean(1);out=(fn*(c-A([0,y,z]))).sum(1)[:32:1]
    if (fn[0]@(c[0]-A([c[0][0],y,z])))<0: p.F=p.F[:,::-1];p.N=-p.N
    return p
def beam(x,y0,y1,z0,z1,w=.09,t=.014,s=FRAME):   # an I section along y
    return [rbox((x-w/2,x+w/2),(y0,y1),(z1-t,z1),.004,s),rbox((x-w/2,x+w/2),(y0,y1),(z0,z0+t),.004,s),rbox((x-.006,x+.006),(y0,y1),(z0,z1),.002,s)]
def tank(x,y0,y1,z,rx=.30,rz=.30,s=ALLOY):   # a fuel tank: a squarish drum with pressed ends, on straps
    def f(p): q=((np.abs((p[:,0]-x)/rx)**4+np.abs((p[:,2]-z)/rz)**4)**.25-1)*min(rx,rz);return smax(q,np.abs(p[:,1]-(y0+y1)/2)-(y1-y0)/2,.05)
    m=surface(f,(x-rx-.05,y0-.05,z-rz-.05),(x+rx+.05,y1+.05,z+rz+.05),.02,False);m.s[:]=s
    for y in(y0+.18,y1-.18): m.sink(lambda p:np.abs(p[:,1]-y)-.028,-.008,FRAME,.004)
    m.gap(lambda p:np.minimum(np.abs(p[:,1]-y0-.045),np.abs(p[:,1]-y1+.045)),.006,.005,s)
    q=simplify(m.out(),.0015);return [q,cyl((x+(.10 if x>0 else -.10),y0+.40,z+rz-.03),(x+(.10 if x>0 else -.10),y0+.40,z+rz+.035),.05,BLACK,18,.008)]
def lampbar(y,z,w,h=.12):
    L=[]
    for s in(1,-1):
        L+=[rbox(sorted((s*w,s*(w-.40))),(y-.05,y),(z-h/2,z+h/2),.014,BLACK,2)]
        for a,b,c in((.02,.13,TAIL),(.145,.245,AMBER),(.26,.31,CHROME),(.32,.385,TAIL)): L.append(rbox(sorted((s*(w-a),s*(w-b))),(y-.012,y+.008),(z-h/2+.016,z+h/2-.016),.007,c,1))
    return L
def flap(y,x0=.60,x1=1.20,z0=.20,z1=.75): return [rbox((x0,x1),(y-.006,y+.006),(z0,z1),.003,RUBBER)]
def lock(x,y,z): return [rbox((x-.07,x+.07),(y-.075,y+.075),(z,z+.022),.006,YELLOW),rbox((x-.032,x+.032),(y-.055,y+.055),(z+.022,z+.06),.018,YELLOW,1),cyl((x,y,z-.10),(x,y,z),.045,YELLOW,12)]
nodes={}
if K=='truck':
    F=-9.725;L,body=cab(F);hull,rest=L[0],L[1:];R=2.275
    def dfl(p):   # the fairing up to the box
        y=p[:,1]-F;x=np.abs(p[:,0]);t=np.clip((y-.55)/1.5,0,1.1);z1=3.02+.70*np.sin(np.minimum(t,1)*np.pi/2)**.9;d=smax((p[:,2]-z1)*.8,x-1.13+.10*(1-t)+.12*ss(3.3,3.8,p[:,2]),.10);d=smax(d,y-2.06,.03);return smax(d,2.99-p[:,2]+0*y,.01) if 0 else np.maximum(smax(d,.50-y,.05),2.985-p[:,2])
    m=surface(dfl,(-1.25,F+.4,2.95),(1.25,F+2.12,3.80),.018,False);m.s[:]=WHITE;m.gap(lambda p:np.maximum(np.abs(p[:,2]-3.075-.0*p[:,1]),0*p[:,1]-1),.007,.008);rest.append(simplify(m.out(),.0016))
    P=[];z=1.02
    for s in(1,-1): P+=beam(s*.42,F+.55,R-.12,.74,1.02,.085,.016)
    for y in(-7.3,-5.9,-4.4,-3.0,-1.55,0,1.5,2.1): P.append(rbox((-.40,.40),(y-.04,y+.04),(.80,.98),.01,FRAME))
    for y in(-.675,.675): P.append(cyl((-.80,y,.5),(.80,y,.5),.075,FRAME,14));P.append(lathe([(-.19,0),(-.15,.16),(-.05,.215),(.05,.215),(.15,.16),(.19,0)],FRAME,20).move((0,y,.5)))
    P.append(tube([(0,-6.9,.72),(0,-3.8,.62),(0,-.9,.55)],.05,FRAME,12))   # the shaft
    H=tank(.86,-7.05,-5.55,.70,.30,.31);T=tank(-.86,-5.35,-4.20,.70,.30,.31);P+=H+T
    P+=[rbox((-1.16,-.56),(-7.05,-5.60),(.42,.98),.03,BLACK,2),rbox((-1.17,-1.15),(-6.98,-5.67),(.47,.93),.01,FRAME,1)]
    for i,y in enumerate((-4.9,-4.35)): P.append(cyl((.75,y-.24,.76),(.75,y+.24,.76),.13,BLACK,20,.03))
    for s in(1,-1):
        for zz in(.47,.74): P.append(rbox(sorted((s*1.175,s*1.205)),(-5.35 if s>0 else -4.05,-1.35),(zz,zz+.15),.010,SILVER,1))
        for y in((-5.0,-3.2,-1.6) if s>0 else(-3.8,-2.7,-1.6)): P.append(rbox(sorted((s*1.13,s*1.177)),(y,y+.05),(.46,1.06),.006,FRAME))
        for y in(-.675,.675): P.append(guard(y) if s>0 else guard(y).mirror())
        q=flap(1.30);P+=q if s>0 else [k.mirror() for k in q]
    P+=lampbar(R-.02,.90,1.18)+[rbox((-1.18,1.18),(R-.16,R-.06),(.44,.56),.02,SILVER,1),rbox((-.27,.27),(R-.05,R-.025),(.84,.96),.004,PLATE)]+[rbox(sorted((s*.55,s*.62)),(R-.16,R-.10),(.50,1.0),.01,FRAME) for s in(1,-1)]
    # the box: panels in an aluminium frame, on a blue sill
    y0,y1,z0,z1=-7.325,R,1.06,3.80;B=[rbox((-1.235,1.235),(y0+.02,y1-.02),(z0+.10,z1-.02),.02,WHITE,2),rbox((-1.25,1.25),(y0,y1),(z0,z0+.15),.012,BLUE,2)]
    for s in(1,-1):
        B+=[rbox(sorted((s*1.18,s*1.25)),(y0,y1),(z1-.075,z1),.022,SILVER,2),rbox(sorted((s*1.185,s*1.25)),(y0,y0+.065),(z0+.15,z1-.03),.020,SILVER,2),rbox(sorted((s*1.185,s*1.25)),(y1-.075,y1),(z0+.15,z1-.03),.020,SILVER,2)]
        for y in np.linspace(y0+1.2,y1-1.2,7): B.append(rbox(sorted((s*1.232,s*1.2385)),(y-.022,y+.022),(z0+.15,z1-.07),.003,WHITE))
        for y in np.linspace(y0+.5,y1-.4,5): B.append(rbox(sorted((s*1.245,s*1.262)),(y-.055,y+.055),(z0+.045,z0+.105),.008,AMBER,1))
    B+=[rbox((-1.20,1.20),(y0,y0+.06),(z1-.075,z1),.02,SILVER,2),rbox((-1.20,1.20),(y1-.075,y1),(z1-.085,z1),.02,SILVER,2),rbox((-.006,.006),(y1-.03,y1-.012),(z0+.16,z1-.09),.002,GRILLE)]
    for x in(-.95,-.32,.32,.95):
        B.append(cyl((x,y1+.018,z0+.10),(x,y1+.018,z1-.10),.0165,SILVER,10))
        for zz in(z0+.24,z0+.95,z0+1.75,z1-.22): B.append(rbox((x-.045,x+.045),(y1-.03,y1+.026),(zz-.022,zz+.022),.006,SILVER))
    for x in(-.32,.32,.95,-.95): B.append(rbox(sorted((x,x+(.26 if x<0 else -.26) if abs(x)<.5 else x-np.sign(x)*.26)),(y1+.012,y1+.030),(z0+.93,z0+.965),.007,SILVER,1))
    for s in(1,-1):
        for zz in(z0+.45,z0+1.35,z0+2.25): B.append(rbox(sorted((s*1.06,s*1.235)),(y1-.03,y1+.010),(zz-.035,zz+.035),.006,SILVER))
        B.append(rbox(sorted((s*1.03,s*1.13)),(y1-.01,y1+.012),(z1-.066,z1-.028),.006,TAIL))
    nodes=dict(body=[hull]+rest+P+B,L=F+CA,wheels=[('steer',F+CA),('spin',-.675),('spin',.675)])
else:
    F=-4.80;L,body=cab(F);hull,rest=L[0],L[1:];P=[]
    for s in(1,-1): P+=beam(s*.42,F+.55,1.32,.72,.98,.085,.016)
    for y in(-2.55,-1.30,1.05,1.28): P.append(rbox((-.40,.40),(y-.04,y+.04),(.76,.94),.01,FRAME))
    for y in(-.67,.67): P.append(cyl((-.80,y,.5),(.80,y,.5),.075,FRAME,14));P.append(lathe([(-.19,0),(-.15,.16),(-.05,.215),(.05,.215),(.15,.16),(.19,0)],FRAME,20).move((0,y,.5)))
    P+=tank(.86,-2.60,-1.42,.68,.30,.30)+tank(-.86,-2.10,-1.42,.68,.30,.30)+[rbox((-1.15,-.57),(-2.62,-2.16),(.42,.96),.03,BLACK,2)]
    # the fifth wheel: a plate with its slot, sloped behind
    fw=surface(lambda p:np.maximum(smax(np.hypot(p[:,0],p[:,1]*.92)-.46,np.abs(p[:,2]-1.085+.10*np.maximum(0,p[:,1]-.12))-.022,.012),-np.maximum(np.abs(p[:,0])-.035-.42*np.maximum(0,p[:,1]-.14),-.04-p[:,1])),(-.5,-.55,.95),(.5,.55,1.13),.012,False);fw.s[:]=DECK;P.append(simplify(fw.out(),.0012));P+=[rbox(sorted((s*.30,s*.44)),(-.12,.12),(.96,1.07),.012,FRAME,1) for s in(1,-1)]
    P.append(rbox((-.42,.42),(-2.50,-1.10),(.982,1.0),.004,DECK))   # the walk plate
    P+=[rbox((-1.02,1.02),(-2.66,-2.60),(1.20,1.27),.01,FRAME,1)]
    for i,(x,c) in enumerate(((-.16,RED),(0,BLUE),(.16,YELLOW))):   # the coiled lines
        t=np.linspace(0,1,86);a=t*2*np.pi*10;r=.034*np.sin(np.clip(t*6,0,1)*np.pi/2)*np.sin(np.clip((1-t)*6,0,1)*np.pi/2);y=-2.62+t*1.52;zz=1.62-.42*t-.30*np.sin(np.pi*t);P.append(tube(np.stack([x+r*np.cos(a),y,zz+r*np.sin(a)],1),.0085,c,4));P.append(rbox((x-.03,x+.03),(-2.72,-2.60),(1.59,1.65),.01,FRAME,1))
    for s in(1,-1):
        for y in(-.67,.67): P.append(guard(y,.5,.565,.62,1.20,28,152) if s>0 else guard(y,.5,.565,.62,1.20,28,152).mirror())
        q=flap(1.25,z1=.70);P+=q if s>0 else [k.mirror() for k in q]
    P+=lampbar(1.36,.86,1.12,.11)+[rbox((-.75,.75),(1.28,1.33),(.80,.92),.01,FRAME,1)]
    # ---- the trailer: a skeletal 40 ft chassis, empty
    T=[];Y0,Y1=-.95,11.25;TX=(7.75,9.06,10.37)
    for s in(1,-1):
        T+=beam(s*.47,Y0+.05,2.35,1.12,1.30,.13,.016,STEEL)+beam(s*.47,2.10,Y1-.05,.86,1.30,.13,.018,STEEL)
        for y in np.arange(2.6,Y1-.3,.72): T.append(rbox(sorted((s*.476,s*.53)),(y-.004,y+.004),(.88,1.285),.002,STEEL))   # stiffeners
        T.append(rbox(sorted((s*.405,s*.535)),(2.08,2.13),(.86,1.28),.004,STEEL))
    bol=lambda y,w=.09,z=1.30:[rbox((-1.21,1.21),(y-w,y+w),(z-.13,z+.045),.012,STEEL,1)]
    for y in(Y0+.11,5.02,5.30,Y1-.11): T+=bol(y,.095)
    for y in(Y0+.11,Y1-.11):
        for s in(1,-1): T+=lock(s*1.13,y,1.345)
    for y in(5.02,5.30):
        for s in(1,-1): T+=lock(s*1.13,y,1.345)
    for y in(.25,1.35,2.45,3.55,4.45,6.2,7.1,8.4,9.72,10.75): T.append(rbox((-.47,.47),(y-.045,y+.045),(1.03 if y>2.3 else 1.15,1.16 if y>2.3 else 1.27),.008,STEEL,1))
    for a,b in((2.6,3.55),(3.6,4.45),(5.4,6.2)):
        for s in(1,-1): T.append(tube([(-s*.40,a,1.10),(s*.40,b,1.10)],.026,STEEL,8))
    for y in(1.5,3.3,6.75,8.4,9.72):   # outriggers
        for s in(1,-1): T.append(rbox(sorted((s*.47,s*1.17)),(y-.03,y+.03),(1.20,1.29),.008,STEEL,1))
    for s in(1,-1): T.append(rbox(sorted((s*1.165,s*1.225)),(Y0+.2,Y1-.2),(1.20,1.30),.010,STEEL,1))
    for s in(1,-1):
        for y in np.arange(-.45,10.8,1.25): T.append(rbox(sorted((s*1.222,s*1.2285)),(y,y+.42),(1.225,1.275),.002,RED if int(round((y+.45)/1.25))%2 else SILVER))
        for y in(.8,3.2,6.6,9.1): T.append(rbox(sorted((s*1.222,s*1.240)),(y+.62,y+.72),(1.228,1.272),.006,AMBER,1))
        # landing legs
        x=s*.78;T+=[rbox((x-.065,x+.065),(2.50,2.64),(.62,1.22),.008,FRAME,1),rbox((x-.05,x+.05),(2.515,2.625),(.40,.64),.004,ALLOY),rbox((x-.12,x+.12),(2.44,2.70),(.36,.40),.008,FRAME,1),rbox(sorted((s*.47,s*.78)),(2.52,2.62),(1.02,1.14),.006,FRAME)]
        # the side guard, a board with the name
        T.append(rbox(sorted((s*1.180,s*1.212)),(3.05,6.85),(.52,1.12),.012,WHITE,1))
        for y in(3.25,4.95,6.60): T.append(rbox(sorted((s*1.13,s*1.182)),(y,y+.06),(.55,1.24),.006,FRAME));T.append(tube([(s*.50,y+.03,.95),(s*1.14,y+.03,.62)],.02,FRAME,8))
        for y in TX: T.append(rbox(sorted((s*.40,s*.54)),(y-.62,y-.48),(.52,.90),.01,FRAME,1));T.append(cyl((s*.47,y+.30,.62),(s*.47,y+.30,.88),.115,RUBBER,18,.02));T.append(rbox(sorted((s*.42,s*.52)),(y-.60,y+.40),(.55,.62),.01,FRAME,1));T.append(guard(y,.5,.565,.62,1.20,28,152) if s>0 else guard(y,.5,.565,.62,1.20,28,152).mirror())
        q=flap(Y1-.22,z1=.86);T+=q if s>0 else [k.mirror() for k in q]
    T.append(cyl((0,2.58,.60),(0,2.58,.60),.0,FRAME)) if 0 else None
    T+=[tube([(-.78,2.57,.86),(.78,2.57,.86)],.018,FRAME,8),tube([(.78,2.57,.86),(1.10,2.57,.86),(1.10,2.57,.70)],.012,SILVER,8)]
    for y in(4.1,): T+=[cyl((-.36,y,.98),(.36,y,.98),.14,BLACK,22,.03),cyl((-.36,y+.42,.98),(.36,y+.42,.98),.14,BLACK,22,.03)]
    for y in TX: T.append(cyl((-.80,y,.5),(.80,y,.5),.07,FRAME,14))
    T.append(cyl((0,0,1.00),(0,0,1.13),.045,DECK,16));T.append(rbox((-.46,.46),(-.55,.75),(1.112,1.124),.003,DECK))
    T+=lampbar(Y1+.0,1.02,1.20,.13)+[rbox((-1.20,1.20),(Y1-.09,Y1-.03),(.94,1.10),.01,FRAME,1),rbox((-1.18,1.18),(Y1-.14,Y1-.04),(.46,.58),.02,SILVER,1),rbox((-.27,.27),(Y1-.035,Y1-.012),(.965,1.085),.004,PLATE)]+[rbox(sorted((s*.5,s*.57)),(Y1-.14,Y1-.08),(.5,1.0),.008,FRAME) for s in(1,-1)]
    for k in range(-5,6): T.append(rbox((k*.21-.08,k*.21+.08),(Y1-.041,Y1-.036),(.49,.55),.001,RED))
    sp=W['spin'].copy()
    nodes=dict(body=[hull]+rest+P,L=F+CA,trailer=T,wheels=[('steer',F+CA),('spin',-.67),('spin',.67)]+[('spinT',y) for y in TX])
nodes['W']=W;pickle.dump(nodes,open(OUT,'wb'))
if __name__=='__main__':
    print(K,'hull',len(hull.F),'others',sum(len(p.F) for p in nodes['body'][1:]),'trailer',sum(len(p.F) for p in nodes.get('trailer',[])),{k:len(v.F) for k,v in W.items()})
