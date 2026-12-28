"""網格組裝工具：球、管、旋轉體、薄片，頂點色記錄大範圍配色。"""
import math, random
from mathutils import Vector, Matrix, noise
TAU = math.tau
def lin(h):
    h = h.lstrip("#"); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)
def mix(a, b, t):
    t = max(0, min(1, t)); return tuple(x + (y - x) * t for x, y in zip(a, b))
def fbm(p, o=3): return sum(noise.noise(p*2**k + Vector((k*5.1, 0, k*2.7)))*.5**k for k in range(o))
def ridge(p, o=3): return sum((1-abs(noise.noise(p*2**k + Vector((0, k*4.3, 0))))*2.2)*.5**k for k in range(o))/1.75

class B:
    """小型網格組裝器"""
    def __init__(s, name): s.name, s.v, s.f, s.c, s.m, s.mats = name, [], [], [], [], []
    def slot(s, mat):
        if mat not in s.mats: s.mats.append(mat)
        return s.mats.index(mat)
    def grid(s, pts, nu, nv, col, mat, wrap_u=True, flip=False):
        """pts[v][u]"""
        base = len(s.v); sl = s.slot(mat)
        for row in pts:
            for p in row:
                s.v.append(tuple(p)); s.c.append(col(Vector(p)) if callable(col) else col)
        for j in range(nv - 1):
            for i in range(nu if wrap_u else nu - 1):
                a, b = base + j*nu + i, base + j*nu + (i+1) % nu
                q = (a, b, b + nu, a + nu)
                s.f.append(q[::-1] if flip else q); s.m.append(sl)
        return base
    def blob(s, c, r, col, mat="gloss", amp=0, freq=1, rot=None, seg=20, seed=0, shape=None):
        c = Vector(c); r = Vector((r,)*3 if isinstance(r, (int, float)) else r)
        R = Matrix.Identity(3) if rot is None else (Matrix.Rotation(rot[2],3,'Z') @ Matrix.Rotation(rot[1],3,'Y') @ Matrix.Rotation(rot[0],3,'X'))
        nv = max(5, seg // 2 + 1); pts = []
        for j in range(nv):
            th = math.pi * j / (nv-1); row = []
            for i in range(seg):
                ph = TAU * i / seg
                d = Vector((math.sin(th)*math.cos(ph), math.sin(th)*math.sin(ph), -math.cos(th)))
                k = 1 + (amp * fbm(d*freq + Vector((seed*7.3, seed*3.1, 0))) if amp else 0)
                p = Vector((d.x*r.x, d.y*r.y, d.z*r.z)) * k
                if shape: p = shape(p, d)
                row.append(c + R @ p)
            pts.append(row)
        s.grid(pts, seg, nv, col, mat); return s
    def tube(s, path, rad, col, mat="gloss", seg=10, flat=1.0, caps=True, amp=0, freq=1):
        """沿 path 掃掠；rad 可為函式 t→半徑；兩端以圓頂收尾"""
        path = [Vector(p) for p in path]; n = len(path); pts = []
        rf = rad if callable(rad) else (lambda t: rad)
        up = Vector((0,0,1)); prev = None
        fr = []
        for i in range(n):
            t = (path[min(i+1,n-1)] - path[max(i-1,0)]).normalized()
            if prev is None:
                a = up if abs(t.dot(up)) < .9 else Vector((1,0,0)); x = t.cross(a).normalized()
            else:
                x = (prev - t*prev.dot(t)).normalized()
            prev = x; fr.append((path[i], t, x, t.cross(x).normalized(), rf(i/(n-1))))
        rings = []
        if caps:
            p,t,x,y,r = fr[0]
            for k in (0,.35,.7): a=k*math.pi/2; rings.append((p - t*r*math.cos(a), x, y, r*math.sin(a)))
        rings += [(p,x,y,r) for p,t,x,y,r in fr]
        if caps:
            p,t,x,y,r = fr[-1]
            for k in (.7,.35,0): a=k*math.pi/2; rings.append((p + t*r*math.cos(a), x, y, r*math.sin(a)))
        for p,x,y,r in rings:
            row=[]
            for i in range(seg):
                d=x*math.cos(TAU*i/seg)+y*math.sin(TAU*i/seg)*flat; q=p+d*r
                row.append(p+d*r*(1+amp*fbm(q*freq)) if amp else q)
            pts.append(row)
        s.grid(pts, seg, len(pts), col, mat); return s
    def lathe(s, prof, col, mat="gloss", seg=24, c=(0,0,0), rot=None, sc=(1,1), rfn=None):
        R = Matrix.Identity(3) if rot is None else (Matrix.Rotation(rot[2],3,'Z') @ Matrix.Rotation(rot[1],3,'Y') @ Matrix.Rotation(rot[0],3,'X'))
        c = Vector(c)
        pts = [[c + R @ Vector((sc[0]*(r+(rfn(i/seg,z) if rfn else 0))*math.cos(TAU*i/seg), sc[1]*(r+(rfn(i/seg,z) if rfn else 0))*math.sin(TAU*i/seg), z)) for i in range(seg)] for r,z in prof]
        s.grid(pts, seg, len(pts), col, mat); return s
    def torus(s, c, R, r, col, mat="gloss", axis='Z', seg=28, sq=1.0):
        pth=[]
        for i in range(seg):
            a = TAU*i/seg; u,v = math.cos(a)*R, math.sin(a)*R*sq
            pth.append({'Z':(u,v,0),'Y':(u,0,v),'X':(0,u,v)}[axis])
        c = Vector(c); pts=[]
        for i,p in enumerate(pth):
            p=Vector(p); n=p.normalized(); ax=Vector({'Z':(0,0,1),'Y':(0,1,0),'X':(1,0,0)}[axis])
            pts.append([c + p + n*math.cos(TAU*k/10)*r + ax*math.sin(TAU*k/10)*r for k in range(10)])
        pts.append(pts[0]); s.grid(pts, 10, len(pts), col, mat); return s
    def sheet(s, pts, col, mat="matte"):
        """雙面薄片"""
        nu, nv = len(pts[0]), len(pts)
        s.grid(pts, nu, nv, col, mat, False); s.grid(pts, nu, nv, col, mat, False, True); return s
