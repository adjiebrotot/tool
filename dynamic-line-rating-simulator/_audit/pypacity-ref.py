"""Reference answers from pypacity itself, for the audit (run.mjs reads ref.json).

Run from the repo root with a checkout of https://github.com/gteasoft/pypacity:
    PYPACITY=/path/to/pypacity python3 dynamic-line-rating-simulator/_audit/pypacity-ref.py
It needs numpy and pandas. The answers are written to _audit/ref.json, which is committed,
so the audit itself needs no Python.
"""
import json, os, sys, io, contextlib

sys.path.insert(0, os.path.join(os.environ.get('PYPACITY', '../gteasoft/pypacity'), 'src'))
from pypacity.cable import cable
from pypacity.case import case
from pypacity.ieee738 import ieee738
from pypacity.cigre601 import cigre601

OUT = {'rating': [], 'temperature': [], 'ieeeSolar': [], 'cigreSolar': [], 'transient': []}

def mk_cable(cid, nsel, a, e):
    c = cable.Cable(); c.set_cable(nsel, conductor=cid); c.ABSORP = a; c.EMISS = e
    return c

def mk_case(nsel, ta, v, wd, z1, elev, tc=None, i=None, s=None):
    k = case.Case(); k.demo(nsel)
    k.TAMB = ta; k.VWIND = v; k.DWIND_DEG = wd; k.Z1_DEG = z1; k.CDR_ELEV = elev
    if tc is not None: k.TCDRPRELOAD = tc
    if i is not None: k.XIPRELOAD = i
    k.SOLAR = 0; k.SolarRadiation = s; k.ALBEDO = 0.0; k.beta = 0
    return k

# Steady-state rating. pypacity's IEEE solar with SUN_TIME = 99 uses a meaningless angle, so
# the IEEE solar gain is set to the TB 601 measured form (α·S·D) and the cooling and rating
# are pypacity's own.
CASES = []
for cid in ['DRAKE', 'LA-180', 'LA-280', 'LA-455', 'LA-110']:
    for (ta, v, wd, z1, elev, tc, s) in [(40, 0.61, 90, 0, 0, 100, 1000), (25, 2.0, 30, 10, 300, 75, 600),
                                          (10, 5.0, 170, 45, 1200, 80, 0), (35, 0.3, 10, 0, 50, 90, 900),
                                          (0, 8.0, 95, 130, 0, 60, 200)]:
        CASES.append((cid, ta, v, wd, z1, elev, tc, s))

with contextlib.redirect_stdout(io.StringIO()):
    for (cid, ta, v, wd, z1, elev, tc, s) in CASES:
        for (a, e) in [(0.5, 0.5), (0.8, 0.8)]:
            # IEEE
            c = mk_cable(cid, 2, a, e); k = mk_case(2, ta, v, wd, z1, elev, tc=tc, s=s)
            sv = ieee738.IEEE738(); sv.set_cable(c); sv.set_case(k)
            sv._thermal(); k.QS = a * s * c.D / 1000; k.TCDR = tc; sv._thermal_rating()
            OUT['rating'].append(dict(method='ieee', cond=cid, Ta=ta, V=v, dir=wd, line=z1, elev=elev, Tmax=tc, S=s, alpha=a, eps=e,
                                      I=float(k.TR), qc=float(k.QC), qr=float(k.QR), qs=float(k.QS)))
            # CIGRE
            c = mk_cable(cid, 2, a, e); k = mk_case(2, ta, v, wd, z1, elev, tc=tc, s=s)
            sv = cigre601.CIGRE601(); sv.set_cable(c); sv.set_case(k); sv.cigre601()
            OUT['rating'].append(dict(method='cigre', cond=cid, Ta=ta, V=v, dir=wd, line=z1, elev=elev, Tmax=tc, S=s, alpha=a, eps=e,
                                      I=float(k.TR), qc=float(k.QC), qr=float(k.QR), qs=float(k.QS)))

    # Steady-state conductor temperature at a current (NSELECT = 1).
    for (cid, ta, v, wd, z1, elev, i, s) in [('DRAKE', 40, 0.61, 90, 0, 0, 1000, 1000), ('DRAKE', 20, 3.0, 45, 0, 200, 1200, 500),
                                             ('LA-280', 30, 1.0, 60, 20, 100, 500, 800), ('LA-180', 15, 0.5, 10, 0, 0, 350, 300),
                                             ('LA-455', 35, 2.5, 80, 90, 600, 900, 900)]:
        c = mk_cable(cid, 1, 0.8, 0.8); k = mk_case(1, ta, v, wd, z1, elev, i=i, s=s)
        sv = cigre601.CIGRE601(); sv.set_cable(c); sv.set_case(k); sv.cigre601()
        OUT['temperature'].append(dict(method='cigre', cond=cid, Ta=ta, V=v, dir=wd, line=z1, elev=elev, I=i, S=s, alpha=0.8, eps=0.8, T=float(k.TCDRPRELOAD)))
        c = mk_cable(cid, 1, 0.8, 0.8); k = mk_case(1, ta, v, wd, z1, elev, i=i, s=s)
        sv = ieee738.IEEE738(); sv.set_cable(c); sv.set_case(k)
        sv._thermal(); k.QS = 0.8 * s * c.D / 1000
        k.XIDUMMY = i; k.NFLAG = 0
        # _mueller calls _thermal_rating, which reads QS: keep _solar out of it.
        sv._mueller()
        OUT['temperature'].append(dict(method='ieee', cond=cid, Ta=ta, V=v, dir=wd, line=z1, elev=elev, I=i, S=s, alpha=0.8, eps=0.8, T=float(k.TCDR)))

    # IEEE computed solar gain (pypacity _solar) at real sun times.
    for (lat, N, st, z1, elev, ind) in [(30, 161, 11, 0, 0, 0), (43, 161, 14.5, 90, 500, 0), (-32, 10, 9, 45, 0, 1),
                                        (-6.9, 200, 12.2, 120, 700, 0), (51.5, 355, 13, 0, 0, 1), (60, 172, 7, 30, 0, 0)]:
        c = mk_cable('DRAKE', 2, 0.5, 0.5)
        k = mk_case(2, 30, 1, 90, z1, elev, tc=75, s=0); k.CDR_LAT_DEG = lat; k.NDAY = N; k.SUN_TIME = st; k.A3 = ind
        sv = ieee738.IEEE738(); sv.set_cable(c); sv.set_case(k); sv._solar()
        OUT['ieeeSolar'].append(dict(lat=lat, N=N, sunTime=st, line=z1, elev=elev, industrial=ind, alpha=0.5, D=c.D, qs=float(k.QS)))

    # CIGRE computed solar gain (pypacity solarx, SOLAR = 1).
    for (lat, N, st, z1, elev, ns, alb) in [(30, 161, 10.27, 0, 0, 1.0, 0.1), (43, 161, 14.5, 90, 500, 0.8, 0.2), (-32, 10, 9, 45, 0, 1.0, 0.0),
                                            (-6.9, 200, 12.2, 120, 700, 0.9, 0.15), (51.5, 355, 13, 0, 0, 1.0, 0.1)]:
        c = mk_cable('DRAKE', 2, 0.8, 0.8)
        k = mk_case(2, 30, 1, 90, z1, elev, tc=75, s=0); k.CDR_LAT_DEG = lat; k.NDAY = N; k.SUN_TIME = st; k.Ns = ns; k.ALBEDO = alb; k.SOLAR = 1
        sv = cigre601.CIGRE601(); sv.set_cable(c); sv.set_case(k)
        OUT['cigreSolar'].append(dict(lat=lat, N=N, sunTime=st, line=z1, elev=elev, Ns=ns, albedo=alb, alpha=0.8, D=c.D, qs=float(sv.solarx())))

    # CIGRE transient from a set start (TTfromST = 0), pypacity TCDR_vs_time.
    for (ta, v, wd, i, s, t0) in [(40, 0.6, 60, 800, 400, 40), (32, 1.0, 45, 1200, 350, 70), (34, 1.5, 45, 300, 300, 95)]:
        c = mk_cable('DRAKE', 3, 0.8, 0.8)
        k = case.Case(); k.demo(3)
        k.TTfromST = 0; k.TCDRinitial = t0; k.CDR_LAT_DEG = 30; k.CDR_ELEV = 0; k.ALBEDO = 0.1; k.beta = 0; k.Z1_DEG = 0; k.SOLAR = 0
        k.SolarRadiation = s; k.TAMB = ta; k.DWIND_DEG = wd; k.VWIND = v; k.XISTEP = i; k.SORM = 1; k.TT = 60; k.DELTIME = 10
        sv = cigre601.CIGRE601(); sv.set_cable(c); sv.set_case(k); sv.cigre601()
        OUT['transient'].append(dict(method='cigre', cond='DRAKE', Ta=ta, V=v, dir=wd, line=0, elev=0, I=i, S=s, alpha=0.8, eps=0.8, T0=t0, dt=10, minutes=60,
                                     mAlumC=c.mAlum * c.CAlum20, mSteelC=c.mSteel * c.CSteel20,
                                     T=[float(x) for x in k.ATCDR[::30]]))

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ref.json'), 'w') as f:
    json.dump(OUT, f, separators=(",", ":"))
print('ref.json:', {k: len(v) for k, v in OUT.items()})
