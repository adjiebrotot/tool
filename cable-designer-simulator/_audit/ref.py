"""The referee: the same scenes solved with Gmsh (mesh) and scikit-fem (elements), sharing no code with
the page. Reads cases.json (written by run.mjs --cases) and writes ref/<case>.json.

    python ref.py cases.json out_dir case [case ...]

pip install gmsh scikit-fem scipy. Lengths in metres, y up, ground at y = 0."""
import json, sys, time, math
import numpy as np, gmsh
from skfem import *
from skfem.helpers import dot, grad
from scipy.sparse import bmat, csr_matrix, diags
from scipy.sparse.linalg import splu

MU0, EPS0, TAU = 4e-7*math.pi, 8.854187817e-12, 2*math.pi
RHO = dict(cu=(1.7241e-8, 3.93e-3, 384.6), al=(2.84e-8, 4.03e-3, 237.), pb=(21.4e-8, 4e-3, 33.4), steel=(13.8e-8, 4.5e-3, 36.1), ss=(70e-8, 1e-3, 14.4))
R20 = {('cu', 630): .0283, ('cu', 240): .0754, ('al', 240): .125, ('cu', 1000): .0176, ('cu', 2500): .0072}
JK = dict(pe=3.5, pvc=5., pp=6., semi=2.5)
g = lambda d, *k: (g(d.get(k[0]) or {}, *k[1:]) if len(k) > 1 else d.get(k[0]))

def cable_layers(c):
    """Rings from the centre out: (key, r0, r1, props) for a core and for the whole."""
    U = c['U']; u0 = U if c.get('sys') == 'dc' else U/3**.5; r = c['con']['d']/2; core = [('con', 0, r, {})]; outer = []
    def add(L, key, t, **p):
        nonlocal r
        if t: L.append((key, r, r+t, p)); r += t
    add(core, 'tape', g(c, 'tape', 't') or 0, rho=g(c, 'tape', 'rho') or 6); add(core, 'cs', g(c, 'cs', 't') or 0, rho=2.5)
    add(core, 'ins', c['ins']['t'], rho=3.5); add(core, 'is', g(c, 'is', 't') or 0, rho=2.5)
    def metal(L):
        add(L, 'wb', g(c, 'wb', 't') or 0, rho=g(c, 'wb', 'rho') or 6); m = c.get('ms') or {}
        if m.get('type') == 'wire':
            Dm = 2*r+m['d']; lf = math.sqrt(1+(math.pi*Dm/m['lay'])**2); add(L, 'ms', m['d'], metal=m['mat'], A=m['n']*math.pi*m['d']**2/4, lf=lf, wires=m['n']*m['d']*0+m['n']*math.pi*m['d']**2/4/(math.pi*Dm*m['d']))
        elif m.get('type') == 'tape':
            Dm = 2*r+m['t']; add(L, 'ms', m['t'], metal=m['mat'], A=math.pi*Dm*m['t'], lf=math.sqrt(1+(math.pi*Dm/600)**2))
        s = c['sh']
        if s['type'] != 'none': add(L, 'sh', s['t'], metal=s['type'], A=math.pi*(2*r+s['t'])*s['t'], lf=1)
        if g(c, 'ij', 't'): add(L, 'ij', c['ij']['t'], rho=g(c, 'ij', 'rho') or JK[c['ij']['mat']])
    n = c.get('cores') or 1; metal(core); rcore = r; pos = [(0, 0)]
    if n == 3:
        Rp = rcore/math.sin(math.pi/3); pos = [(Rp*math.cos(math.pi/2+TAU*i/3), Rp*math.sin(math.pi/2+TAU*i/3)) for i in range(3)]; r = (Rp+rcore)*1.002; outer.append(('fill', 0, r, dict(rho=6.)))
    add(outer, 'bed', g(c, 'bed', 't') or 0, rho=6.); a = c.get('arm') or {}
    if a.get('type', 'none') != 'none':
        t = a['d']*(2 if a.get('two') else 1); Dm = 2*r+t; N = a['n']*(2 if a.get('two') else 1); lf = math.sqrt(1+(math.pi*Dm/a['lay'])**2); w = a['w'] if a.get('flat') else a['d']
        add(outer, 'arm', t, metal=a['type'], A=N*(a['w']*a['d'] if a.get('flat') else math.pi*a['d']**2/4), lf=lf, cover=min(1, a['n']*w*lf/(math.pi*Dm)), str=True)
    add(outer, 'jk', c['jk']['t'], rho=JK[c['jk']['mat']])
    return dict(core=core, outer=outer, pos=pos, n=n, R=r, u0=u0, dc=c.get('sys') == 'dc')

def solve(name, doc, H=None):
    t0 = time.time(); cabs = {c['id']: (c, cable_layers(c)) for c in doc['cables']}; sc = dict(type='buried', f=50, tSoil=20., rho=1., layers=[], dry=False, tCrit=50., rhoDry=2.5, surf='iso', hSurf=15., tSea=10., rhoSea=.7) | (doc.get('scene') or {})
    sea = sc['type'] == 'subsea'; amb = sc['tSea'] if sea else sc['tSoil']; rho0 = sc['rhoSea'] if sea else sc['rho']; w = TAU*sc['f']; parts = doc.get('parts') or []; W = 40.
    P = []
    for ci, c in enumerate(doc['circuits']):
        L = cabs[c['cable']][1]; D = 2*L['R']/1000; s = (c.get('s') or 250)/1000; x, d = c.get('x') or 0, c['d']; a = D*1.0005
        pts = [(0, 0)] if L['n'] > 1 else ([(-s/2, 0), (s/2, 0)] if L['dc'] else dict(flat=[(-s, 0), (0, 0), (s, 0)], vert=[(0, -s), (0, 0), (0, s)], tre=[(-a/2, a/2/3**.5), (0, -a/3**.5), (a/2, a/2/3**.5)])[c['form']])
        for i, (u, v) in enumerate(pts): P.append(dict(ci=ci, x=x+u, y=-(d+v), ph=i, c=cabs[c['cable']][0], L=L))
    ducts = [p for p in parts if p['type'] == 'duct']
    for q in ducts: q['in'] = [k for k in P if math.hypot(k['x']-q['x'], k['y']+q['d']) < q['di']/2000]
    # geometry: nested disks and boxes, cut into one another
    gmsh.initialize(); gmsh.option.setNumber('General.Terminal', 0); m = gmsh.model; o = m.occ; tools = []; field = []; regs = []   # regs: (test, tag), innermost last
    def disk(x, y, r, tag, h=None):
        tools.append((2, o.addDisk(x, y, 0, r, r))); regs.append((lambda X, Y, x=x, y=y, r=r: np.hypot(X-x, Y-y) < r*(1-1e-9), tag))
        if h: field.append((x, y, r, h))
    def box(x, d, bw, bh, tag): tools.append((2, o.addRectangle(x-bw/2, -d-bh/2, 0, bw, bh))); regs.append((lambda X, Y: (abs(X-x) < bw/2) & (abs(Y+d) < bh/2), tag))
    soil = o.addRectangle(-W, -W, 0, 2*W, W); air = o.addRectangle(-W, 0, 0, 2*W, W)
    top = 0
    for i, l in enumerate(sc['layers']): box(0, (top+l['d'])/2, 2*W, l['d']-top, ('layer', l['rho'])); top = l['d']
    for p in parts:
        if p['type'] == 'fill': box(p['x'], p['d'], p['w'], p['h'], ('fill', p['rho']))
        if p['type'] == 'plate': box(p['x'], p['d'], p['w'], p['t']/1000, ('plate', p)); field.append((p['x'], -p['d'], p['w'], ('bar', p['t']/1000/6)))
        if p['type'] == 'heat': disk(p['x'], -p['d'], p['dia']/2000+p['ins']/1000, ('rho', p['rhoIns']), .012); disk(p['x'], -p['d'], p['dia']/2000, ('held', p['T']), .012)
    for q in ducts:
        st = q['mat'] == 'steel'; disk(q['x'], -q['d'], q['do']/2000, ('dwall', q), None if st else .008); disk(q['x'], -q['d'], q['di']/2000, ('dfill', q), None if st else .008)
        if st: field.append((q['x'], -q['d'], (q['di']+q['do'])/4000, ('ring', .0016)))
    for i, k in enumerate(P):
        L = k['L']; h = .0024 if L['R'] < 60 else .004
        for key, r0, r1, p in reversed(L['outer'] if L['n'] > 1 else L['core']+L['outer']): disk(k['x'], k['y'], r1/1000, ('cab', i, None if L['n'] > 1 else 0, key, p), h)
        if L['n'] > 1:
            for j, (u, v) in enumerate(L['pos']):
                for key, r0, r1, p in reversed(L['core']): disk(k['x']+u/1000, k['y']+v/1000, r1/1000*.9995 if key == L['core'][-1][0] else r1/1000, ('cab', i, j, key, p), .0024)
    o.fragment([(2, soil), (2, air)], tools); o.synchronize(); f = m.mesh.field; ids = []
    for x, y, r, h in field:
        i = len(ids)*2+1
        if isinstance(h, tuple) and h[0] == 'ring': f.add('MathEval', i); f.setString(i, 'F', f'{h[1]}+.15*Fabs(Sqrt((x-({x}))^2+(y-({y}))^2)-{r})')
        elif isinstance(h, tuple): f.add('MathEval', i); f.setString(i, 'F', f'{h[1]}+.15*(Fabs(y-({y}))+(Fabs(x-({x}))-{r/2}+Fabs(Fabs(x-({x}))-{r/2}))/2)')
        else: f.add('MathEval', i); f.setString(i, 'F', f'{h}+.13*(Sqrt((x-({x}))^2+(y-({y}))^2)-{r}+Fabs(Sqrt((x-({x}))^2+(y-({y}))^2)-{r}))/2')
        ids.append(i)
    f.add('Min', 9999); f.setNumbers(9999, 'FieldsList', ids); f.setAsBackgroundMesh(9999)
    for k in ('ExtendFromBoundary', 'FromPoints', 'FromCurvature'): gmsh.option.setNumber('Mesh.MeshSize'+k, 0)
    gmsh.option.setNumber('Mesh.Algorithm', 6); m.mesh.generate(2); tags, X, _ = m.mesh.getNodes(); et, _, en = m.mesh.getElements(2); en = en[list(et).index(2)].reshape(-1, 3)
    ix = np.full(int(tags.max())+1, -1); ix[tags.astype(int)] = np.arange(len(tags)); Q = X.reshape(-1, 3)[:, :2].T; T = ix[en.astype(int)].T; us = np.unique(T); mp = np.full(Q.shape[1], -1); mp[us] = np.arange(len(us)); mesh = MeshTri(Q[:, us], mp[T]); gmsh.finalize()
    c = mesh.p[:, mesh.t].mean(1); R = np.zeros(mesh.t.shape[1], int); names = [('soil', rho0), ('air',)]; R[c[1] > 0] = 1
    for test, tag in regs: names.append(tag); R[test(c[0], c[1])] = len(names)-1
    B = Basis(mesh, ElementTriP2()); P0 = ElementTriP0(); el = lambda i: np.nonzero(R == i)[0]
    @LinearForm
    def one(v, _): return v
    @BilinearForm
    def stiff(u, v, q): return q.a*u.grad[0]*v.grad[0]+q.b*(u.grad[0]*v.grad[1]+u.grad[1]*v.grad[0])+q.c*u.grad[1]*v.grad[1]
    @BilinearForm
    def massf(u, v, _): return u*v
    # pieces of metal
    dom = []; nur = np.ones((3, len(R)), complex); nur[1] = 0; kt = np.zeros((3, len(R))); th = np.ones(len(R), bool); cavs = []
    aniso = lambda e, rr, tt, x, y: (lambda a: np.array([rr*np.cos(a)**2+tt*np.sin(a)**2, (rr-tt)*np.cos(a)*np.sin(a), rr*np.sin(a)**2+tt*np.cos(a)**2]))(np.arctan2(c[1][e]-y, c[0][e]-x))
    held = {}; dead = set()
    for i, tag in enumerate(names):
        e = el(i); k = 0.
        if not len(e): continue
        if tag[0] in ('soil', 'layer', 'fill', 'rho'): k = 1/tag[1]
        elif tag[0] == 'air': th[e] = False; continue
        elif tag[0] == 'held': k = 50.; held[i] = tag[1]
        elif tag[0] == 'plate' or (tag[0] == 'dwall' and tag[1]['mat'] == 'steel'): r, a, k = RHO['steel']; dom.append(dict(i=i, e=e, rho=r, al=a, kind='plate')); nur[[0, 2], :][:, e]; nur[0, e] = nur[2, e] = 1/tag[1]['mu']
        elif tag[0] == 'dwall': k = 1/3.5
        elif tag[0] == 'dfill':
            if tag[1].get('fill', 'air') == 'water': k = 1/.25
            else: th[e] = False; cavs.append((i, tag[1])); continue
        else:
            _, ci, core, key, p = tag; K = P[ci]; C = K['c']; ux, uy = K['L']['pos'][core or 0] if K['L']['n'] > 1 and core is not None else (0, 0); x0, y0 = K['x']+ux/1000, K['y']+uy/1000
            if key == 'con':
                r0, a, k = RHO[C['con']['mat']]; ks = C['con'].get('ks') or 1; r20 = (C['con'].get('r20') or R20[(C['con']['mat'], C['con']['area'])])/1000; dom.append(dict(i=i, e=e, r20=r20, al=a, kind='con', cab=ci, core=core or 0, ks=ks))
            elif 'metal' in p:
                r0, a, k = RHO[p['metal']]; dom.append(dict(i=i, e=e, r20=r0*p['lf']/(p['A']*1e-6), al=a, kind='arm' if key == 'arm' else 'sh', cab=ci, core=core, str='wires' in p or key == 'arm', ks=1))
                if 'wires' in p or key == 'arm':
                    q = min(.97, p.get('cover', p.get('wires'))); kt[:, e] = aniso(e, q*k+(1-q)*.25, 1/(q/k+(1-q)/.25), x0, y0); k = None
                    if p['metal'] == 'steel':
                        q = min(.985, p['cover']); mu = 400*np.exp(-1j*math.pi/4); z = 1/(q*mu+1-q); t = q/mu+1-q   # nu: radial flux sees them side by side, tangential in series
                        nur[:, e] = aniso(e, t, z, x0, y0)
            else: k = 1/p['rho']
        if k is not None: kt[0, e] = kt[2, e] = k
    for d in dom: d['b'] = B.with_elements(d['e']); d['v'] = one.assemble(d['b']); d['a'] = d['v'].sum(); d['M'] = massf.assemble(d['b'])
    re = [B.with_element(P0).interpolate(nur[i].real) for i in range(3)]; im = [B.with_element(P0).interpolate(nur[i].imag) for i in range(3)]
    KM = stiff.assemble(B, a=re[0], b=re[1], c=re[2])+1j*stiff.assemble(B, a=im[0], b=im[1], c=im[2])
    edge = B.get_dofs(lambda x: (abs(abs(x[0])-W) < 1e-6) | (abs(abs(x[1])-W) < 1e-6)).all(); fr = np.setdiff1d(np.arange(B.N), edge)
    Tm = np.array([80. if d['kind'] == 'con' else 65. if 'cab' in d else 40. for d in dom]); nc = len(doc['circuits']); find = [(cc.get('load') or {}).get('mode', 'amp') == 'amp' for cc in doc['circuits']]; I = np.array([800. if find[i] else doc['circuits'][i]['load']['I'] for i in range(nc)])
    lim = [(k['c'].get('lim') or {}).get('c') or 90. for k in P]; own = [P[d['cab']]['ci'] if 'cab' in d else int(np.argmin([math.hypot(k['x']-c[0][d['e'][0]], k['y']-c[1][d['e'][0]]) for k in P])) for d in dom]; own = [P[q]['ci'] if 'cab' not in d else q for q, d in zip(own, dom)]
    # thermal
    te = np.nonzero(th)[0]; Bt = B.with_elements(te); act = np.unique(Bt.element_dofs[:, te] if Bt.element_dofs.shape[1] == mesh.t.shape[1] else Bt.element_dofs); fix = {int(n): 0. for n in Bt.get_dofs(lambda x: (abs(abs(x[0])-W) < 1e-6) | (abs(x[1]+W) < 1e-6)).all()}
    gr = [int(n) for n in np.intersect1d(act, B.get_dofs(lambda x: abs(x[1]) < 1e-9).all())]
    if sc['surf'] == 'iso' or sea: fix.update({n: 0. for n in gr})
    for i, v in held.items(): fix.update({int(n): v-amb for n in np.unique(B.with_elements(el(i)).element_dofs[:, el(i)] if B.with_elements(el(i)).element_dofs.shape[1] == mesh.t.shape[1] else B.with_elements(el(i)).element_dofs)})
    fd = np.array(sorted(fix)); fv = np.array([fix[n] for n in fd]); it = np.setdiff1d(act, fd)
    films = []; f2t = mesh.f2t; reg2 = lambda j: np.where(f2t[j] >= 0, R[f2t[j]], -1)
    a_, b_ = reg2(0), reg2(1)
    def facets(i, js): return np.nonzero(((a_ == i) & np.isin(b_, js)) | ((b_ == i) & np.isin(a_, js)))[0]
    @BilinearForm
    def fm(u, v, _): return u*v
    Rob = csr_matrix((B.N, B.N))
    if sc['surf'] == 'conv' and not sea: Rob = Rob+sc['hSurf']*fm.assemble(FacetBasis(mesh, ElementTriP2(), facets=np.nonzero(abs(mesh.p[1][mesh.facets]).max(0) < 1e-9)[0]))
    airT = {i: 60. for i, _ in cavs}; cabR = lambda q: [i for i, t in enumerate(names) if t[0] == 'cab' and any(P[t[1]] is k for k in q['in'])]
    Wd = [0. if k['L']['dc'] else (lambda q: w*TAU*2.5*EPS0/math.log(q[2]/q[1])*(k['L']['u0']*1000)**2*(.001 if k['L']['u0'] > 18 else .004))(next(z for z in k['L']['core'] if z[0] == 'ins')) for k in P]
    base = np.zeros(B.N)
    @LinearForm
    def diel(v, q): return v/((q.x[0]-q.x0)**2+(q.x[1]-q.y0)**2)
    for i, t in enumerate(names):
        if t[0] == 'cab' and t[3] == 'ins':
            k = P[t[1]]; u = k['L']['pos'][t[2]] if k['L']['n'] > 1 else (0, 0); z = next(z for z in k['L']['core'] if z[0] == 'ins')
            if Wd[t[1]]: base += Wd[t[1]]/(TAU*math.log(z[2]/z[1]))*diel.assemble(B.with_elements(el(i)), x0=k['x']+u[0]/1000, y0=k['y']+u[1]/1000)
    ph = lambda k: np.exp(-2j*math.pi*k/3); live = [j for j, d in enumerate(dom) if not ('cab' in d and P[d['cab']]['L']['dc'])]; ac = any(not k['L']['dc'] for k in P); Tf = None; kd = None
    for n in range(40):
        loss = np.zeros(len(dom)); lam = {}
        if ac:
            Y = KM/MU0; Cb, Db, grp = [], [], []
            sg = {j: (1/(dom[j]['r20']*(1+dom[j]['al']*(Tm[j]-20))*dom[j]['a'])*dom[j]['ks'] if 'r20' in dom[j] else 1/(dom[j]['rho']*(1+dom[j]['al']*(Tm[j]-20)))) for j in live}
            for j in live:
                if not dom[j].get('str'): Y = Y+1j*w*sg[j]*dom[j]['M']
                if dom[j]['kind'] == 'con': k = P[dom[j]['cab']]; grp.append(([j], I[k['ci']]*ph(dom[j]['core'] if k['L']['n'] > 1 else k['ph'])))
                elif 'cab' not in dom[j]: grp.append(([j], 0))
            for ci, cc in enumerate(doc['circuits']):
                sh = [j for j in live if 'cab' in dom[j] and P[dom[j]['cab']]['ci'] == ci and dom[j]['kind'] in ('sh', 'arm')]
                if cc['bond'] == 'both' and sh: grp.append((sh, 0))
                else: grp += [([j], 0) for j in sh]
            # unknowns: A, then the voltage drop E of every piece (wires: a uniform current density sg (E - jw mean A))
            G = len(live); at = {j: i for i, j in enumerate(live)}; cols = []
            for j in live: cols.append(sg[j]*dom[j]['v'])
            Cm = np.array(cols).T; Yx = Y.tocsr(); low = [(j, dom[j]) for j in live if dom[j].get('str')]
            rows = []; rhs = []
            for js, cur in grp:
                for j in js[1:]: rows.append(({}, {at[js[0]]: 1, at[j]: -1})); rhs.append(0)
                rows.append(({j: 1 for j in js}, {at[j]: sg[j]*dom[j]['a'] for j in js})); rhs.append(cur)
            CA = np.array([sum((-1j*w*sg[j]*dom[j]['v'] for j in r[0]), np.zeros(B.N, complex)) for r in rows]); D = np.zeros((G, G), complex)
            for i, r in enumerate(rows):
                for q, v in r[1].items(): D[i, q] += v
            # wires: replace their eddy term by the mean of A: a low-rank update carried as extra unknowns
            nl = len(low); Uw = np.array([sg[j]*d['v'] for j, d in low]).T if nl else np.zeros((B.N, 0)); Vw = np.array([d['v']/d['a'] for j, d in low]) if nl else np.zeros((0, B.N))
            Z = bmat([[Yx[fr][:, fr], csr_matrix(-Cm[fr]), csr_matrix(1j*w*Uw[fr])], [csr_matrix(CA[:, fr]), csr_matrix(D), None], [csr_matrix(Vw[:, fr]), None, -csr_matrix(np.eye(nl))]] if nl else [[Yx[fr][:, fr], csr_matrix(-Cm[fr])], [csr_matrix(CA[:, fr]), csr_matrix(D)]], 'csc')
            x = splu(Z).solve(np.r_[np.zeros(len(fr)), rhs, np.zeros(nl)].astype(complex)); A = np.zeros(B.N, complex); A[fr] = x[:len(fr)]; E = x[len(fr):len(fr)+G]
            for j in live:
                d = dom[j]; q = at[j]
                if d.get('str'): J = sg[j]*(E[q]-1j*w*(d['v']@A)/d['a']); loss[j] = abs(J)**2/sg[j]*d['a']
                else: J = sg[j]*(E[q]-1j*w*d['b'].interpolate(A).value); loss[j] = ((abs(J)**2/sg[j])*d['b'].dx).sum()*d.get('ks', 1)
                if d['kind'] == 'arm' and abs(nur[0, d['e']].imag).max() > 0:
                    zz = [d['b'].with_element(P0).interpolate(nur[i].imag) for i in range(3)]; G_ = d['b'].interpolate(A).grad; loss[j] += w/MU0*((zz[0]*abs(G_[0])**2+2*zz[1]*(G_[0]*G_[1].conj()).real+zz[2]*abs(G_[1])**2)*d['b'].dx).sum()
        for j, d in enumerate(dom):
            if 'cab' in d and P[d['cab']]['L']['dc'] and d['kind'] == 'con': loss[j] = I[P[d['cab']]['ci']]**2*d['r20']*(1+d['al']*(Tm[j]-20))
        k0 = kt.copy()
        if sc['dry'] and Tf is not None:
            v = Tf[mesh.t].mean(0); u = np.clip(v-sc['tCrit']+.5, 0, 1); e = el(0); want = 1/(rho0+u[e]*(sc['rhoDry']-rho0)); kd = want if kd is None else kd+.7*(want-kd); k0[0, e] = k0[2, e] = kd
        Kt = stiff.assemble(Bt, a=Bt.with_element(P0).interpolate(k0[0]), b=Bt.with_element(P0).interpolate(k0[1]), c=Bt.with_element(P0).interpolate(k0[2]))+Rob; ncv = len(cavs); Ca = np.zeros((B.N, ncv)); Da = np.zeros(ncv)
        for q, (i, z) in enumerate(cavs):
            nk = len(z['in'])
            if nk:
                U_, V_, Y_ = (5.2, 1.4, .011) if z['mat'] == 'steel' else (1.87, .312, .0037); De = 2*z['in'][0]['L']['R']*[1, 1, 1.65, 2.15][nk]; T4 = U_/(1+.1*(V_+Y_*airT[i])*De); hs = [(cabR(z), 2/(T4*math.pi*nk*2*z['in'][0]['L']['R']/1000)), ([names.index(('dwall', z))], 2/(T4*math.pi*z['di']/1000))]
            else: hs = [([names.index(('dwall', z))], 6.)]
            for js, h in hs: fb = FacetBasis(mesh, ElementTriP2(), facets=facets(i, js)); F = fm.assemble(fb); Kt = Kt+h*F; v = np.asarray(F.sum(1)).ravel()*h; Ca[:, q] -= v; Da[q] += v.sum()
        Kt = Kt.tocsr(); Zt = bmat([[Kt[it][:, it], csr_matrix(Ca[it])], [csr_matrix(Ca[it].T), diags(Da)]], 'csc') if ncv else Kt[it][:, it].tocsc(); lu = splu(Zt)
        def ts(b, const):
            r = b[it]-(Kt[it][:, fd]@fv if const else 0); z = lu.solve(np.r_[r, np.zeros(ncv)-(Ca[fd].T@fv if const and ncv else 0)] if ncv else r); u = np.zeros(B.N); u[it] = z[:len(it)]
            if const: u[fd] = fv
            return u, z[len(it):]
        u0, a0 = ts(base, True); uc = [ts(sum((dom[j]['v']*loss[j]/dom[j]['a'] for j in range(len(dom)) if own[j] == ci), np.zeros(B.N)), False) for ci in range(nc)]
        s = np.ones(nc)
        for _ in range(30):
            for ci in range(nc):
                if find[ci]: s[ci] = min((lim[d['cab']]-amb-d['v']@u0/d['a']-sum(s[q]*(d['v']@uc[q][0])/d['a'] for q in range(nc) if q != ci))/((d['v']@uc[ci][0])/d['a']) for d in dom if d['kind'] == 'con' and P[d['cab']]['ci'] == ci)
        u = u0+sum(s[q]*uc[q][0] for q in range(nc)); aT = a0+sum(s[q]*uc[q][1] for q in range(nc)); airT = {i: amb+aT[q] for q, (i, _) in enumerate(cavs)}; nT = np.array([amb+d['v']@u/d['a'] for d in dom]); dT = abs(nT-Tm).max(); nI = I*np.sqrt(s); dI = abs(nI/I-1).max(); I = nI; Tm = nT; Tf = amb+u; loss = loss*np.array([s[q] for q in own])
        if dT < 5e-3 and dI < 2e-5: break
    out = dict(I=I.tolist(), nodes=int(B.N), passes=n+1, seconds=round(time.time()-t0, 1), amb=amb, dom=[dict(kind=d['kind'], cab=d.get('cab'), core=d.get('core'), T=float(Tm[j]), W=float(loss[j])) for j, d in enumerate(dom)])
    pr = B.probes(np.array([[-1.5, -.5, 0., .4, 1., 2.], [1.]*6])) if ac else None
    if ac:
        g_ = []; h = 1e-3
        for x in (-1.5, -.5, 0., .4, 1., 2.): a = B.probes(np.array([[x-h, x+h, x, x], [1., 1., 1.-h, 1.+h]]))@A; g_.append(float(math.sqrt(abs((a[1]-a[0])/2/h)**2+abs((a[3]-a[2])/2/h)**2)*math.sqrt(s[0])*1e6))
        out['B1m'] = g_
    return out

if __name__ == '__main__':
    cases = json.load(open(sys.argv[1]))
    for n in sys.argv[3:]:
        try: r = solve(n, cases[n]); json.dump(r, open(f'{sys.argv[2]}/{n}.json', 'w')); print(n, [round(v, 1) for v in r['I']], r['nodes'], r['passes'], r['seconds'], 's', flush=True)
        except Exception as e: import traceback; print(n, 'FAILED', traceback.format_exc()[-600:], flush=True)
