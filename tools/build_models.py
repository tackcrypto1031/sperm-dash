"""寫實模型：網格 + 程序化材質 → 烘焙貼圖 → GLB。
  python build_models.py            全部零件平行建好，再合併（npm run assets）
  python build_models.py --part X   只做一個零件
座標：Blender +Y = 前進方向，+Z = 上；障礙物原點在底部。
"""
import sys, os, subprocess, math, random
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PARTS = os.path.join(ROOT, ".cache/parts"); ICONS = os.path.join(ROOT, "public/assets/icons")
NAMES = ["sperm_head","meat","bokchoy","corn","boba","pill","fishbone","mucus","wbc","acid","cilia","iud","poop","enoki","gas","probiotic","egg","toilet","rock"]
OB = NAMES[1:16]
if "--part" not in sys.argv:
    os.makedirs(PARTS, exist_ok=True); os.makedirs(ICONS, exist_ok=True)
    def go(n):
        r = subprocess.run([sys.executable, __file__, "--part", n], capture_output=True, text=True)
        ok = os.path.exists(f"{PARTS}/{n}.ok"); print(("✔ " if ok else "✖ ") + n, "" if ok else (r.stdout[-300:] + r.stderr[-900:]), flush=True); return ok
    for n in NAMES:
        if os.path.exists(f"{PARTS}/{n}.ok"): os.remove(f"{PARTS}/{n}.ok")
    todo = sys.argv[1:] or NAMES
    sys.exit(0 if all(list(ThreadPoolExecutor(5).map(go, todo))) else 1)

import bpy, bmesh, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from meshkit import *
NAME = sys.argv[sys.argv.index("--part") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
rnd = random.Random(sum(map(ord, NAME))); W = lin("#ffffff"); K = lin("#120d0d")
sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.render.threads_mode = "FIXED"; sc.render.threads = 2

# ---------- 程序化材質 ----------
def surf(name, rough=.4, rvar=.15, tint=(3, .18), coarse=None, fine=None, crack=None, vein=None, stretch=(1,1,1), pits=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; L = nt.links.new; b = nt.nodes["Principled BSDF"]
    def n(t, **k):
        x = nt.nodes.new(t)
        for a, v in k.items():
            if a in x.inputs: x.inputs[a].default_value = v
            else: setattr(x, a, v)
        return x
    def math_(op, a, c, clamp=False):
        x = nt.nodes.new("ShaderNodeMath"); x.operation = op; x.use_clamp = clamp
        for i, v in enumerate((a, c)): (L(v, x.inputs[i]) if hasattr(v, "links") else setattr(x.inputs[i], "default_value", v))
        return x.outputs[0]
    co = n("ShaderNodeTexCoord"); mp = n("ShaderNodeMapping"); mp.inputs["Scale"].default_value = stretch; L(co.outputs["Object"], mp.inputs["Vector"]); V = mp.outputs[0]
    def nz(scale, detail=6): x = n("ShaderNodeTexNoise", Scale=scale, Detail=detail, Roughness=.62); L(V, x.inputs["Vector"]); return x.outputs["Fac"]
    vc = n("ShaderNodeVertexColor"); vc.layer_name = "Col"; col = vc.outputs["Color"]; h = 0.0
    t = nz(tint[0]); val = math_("ADD", math_("MULTIPLY", math_("SUBTRACT", t, .5), tint[1]*4), 1.0)
    hs = n("ShaderNodeHueSaturation"); L(col, hs.inputs["Color"]); L(val, hs.inputs["Value"]); col = hs.outputs[0]
    if vein:   # (scale, width, color, height)
        a = math_("ABSOLUTE", math_("SUBTRACT", nz(vein[0], 3), .5), 0); mask = math_("SUBTRACT", 1.0, math_("DIVIDE", a, vein[1]), True)
        mx = n("ShaderNodeMix"); mx.data_type = "RGBA"; L(mask, mx.inputs[0]); L(col, mx.inputs[6]); mx.inputs[7].default_value = (*lin(vein[2]), 1); col = mx.outputs[2]; h = math_("ADD", h, math_("MULTIPLY", mask, vein[3]))
    if coarse: h = math_("ADD", h, math_("MULTIPLY", nz(coarse[0], 4), coarse[1]))
    if fine: h = math_("ADD", h, math_("MULTIPLY", nz(fine[0], 8), fine[1]))
    if crack:
        v = n("ShaderNodeTexVoronoi", Scale=crack[0]); v.feature = "DISTANCE_TO_EDGE"; L(V, v.inputs["Vector"]); d = math_("MINIMUM", math_("MULTIPLY", v.outputs["Distance"], 6), 1.0); h = math_("ADD", h, math_("MULTIPLY", d, crack[1]))
        g = n("ShaderNodeMix"); g.data_type = "RGBA"; g.blend_type = "MULTIPLY"; g.inputs[0].default_value = crack[2]; L(col, g.inputs[6]); L(d, g.inputs[7]); col = g.outputs[2]
    if pits:
        v = n("ShaderNodeTexVoronoi", Scale=pits[0]); L(V, v.inputs["Vector"]); h = math_("ADD", h, math_("MULTIPLY", math_("MINIMUM", math_("MULTIPLY", v.outputs["Distance"], 3), 1.0), pits[1]))
    L(col, b.inputs["Base Color"]); r = math_("ADD", math_("MULTIPLY", math_("SUBTRACT", nz(tint[0]*2.3), .5), rvar*3), rough, True); L(r, b.inputs["Roughness"])
    if not isinstance(h, float): bp = n("ShaderNodeBump", Strength=1.0, Distance=.12); L(h, bp.inputs["Height"]); L(bp.outputs[0], b.inputs["Normal"])
    return m
def raw(name, rough, metal=0, alpha=1):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]; a = m.node_tree.nodes.new("ShaderNodeVertexColor"); a.layer_name = "Col"; m.node_tree.links.new(a.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal; b.inputs["Alpha"].default_value = alpha
    if alpha < 1: m.surface_render_method = "BLENDED"
    return m
UNBAKED = {"clear": lambda: raw("Clear", .06, alpha=.45), "metal": lambda: raw("Metal", .28, 1), "wet": lambda: raw("Wet", .3)}

def done(b, size=512):
    """依材質分成：可烘焙本體 / __clear / __metal / __wet"""
    out = []
    for grp in ["", *UNBAKED]:
        ks = [i for i, m in enumerate(b.mats) if (m == grp if grp else not (isinstance(m, str) and m in UNBAKED))]
        if not ks: continue
        fi = [i for i, m in enumerate(b.m) if m in ks]; used = sorted({v for i in fi for v in b.f[i]}); mp = {v: i for i, v in enumerate(used)}
        me = bpy.data.meshes.new(b.name); me.from_pydata([b.v[i] for i in used], [], [[mp[v] for v in b.f[i]] for i in fi])
        at = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT"); at.data.foreach_set("color", [x for i in used for x in (*b.c[i], 1)])
        for k in ks: me.materials.append(UNBAKED[grp]() if grp else b.mats[k])
        me.polygons.foreach_set("material_index", [ks.index(b.m[i]) for i in fi]); me.polygons.foreach_set("use_smooth", [True]*len(fi))
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges); bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new(b.name + ("__"+grp if grp else ""), me); sc.collection.objects.link(o); out.append(o)
        if not grp: bake(o, size)
    return out

def bake(o, size):
    bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.004); bpy.ops.object.mode_set(mode="OBJECT")
    w = bpy.data.worlds.new("B"); sc.world = w; w.light_settings.distance = .9; px = {}
    for kind in ("DIFFUSE", "NORMAL", "ROUGHNESS", "AO"):
        im = bpy.data.images.new(kind, size, size, float_buffer=True); im.colorspace_settings.name = "Non-Color"
        for s in o.material_slots:
            nt = s.material.node_tree; t = nt.nodes.get("BK") or nt.nodes.new("ShaderNodeTexImage"); t.name = "BK"; t.image = im; nt.nodes.active = t
        sc.cycles.samples = 40 if kind == "AO" else 6
        bpy.ops.object.bake(type=kind, margin=6, use_clear=True, **({"pass_filter": {"COLOR"}} if kind == "DIFFUSE" else {}))
        a = np.empty(size*size*4, np.float32); im.pixels.foreach_get(a); px[kind] = a.reshape(size, size, 4)[..., :3]
    ao = np.clip(px["AO"], 0, 1); c = np.clip(px["DIFFUSE"] * (.22 + .78*ao**1.15), 0, 1); c = np.where(c <= .0031308, c*12.92, 1.055*np.power(np.maximum(c, 1e-6), 1/2.4) - .055)
    orm = np.stack([ao[..., 0], np.clip(px["ROUGHNESS"][..., 0], .06, 1), np.zeros((size, size))], -1)
    def img(n, a, cs):
        i = bpy.data.images.new(f"{o.name}_{n}", size, size); i.colorspace_settings.name = cs; i.pixels.foreach_set(np.concatenate([a, np.ones((size, size, 1))], -1).astype(np.float32).ravel()); i.pack(); return i
    m = bpy.data.materials.new("Baked_" + o.name); m.use_nodes = True; nt = m.node_tree; L = nt.links.new; b = nt.nodes["Principled BSDF"]
    def tx(i): t = nt.nodes.new("ShaderNodeTexImage"); t.image = i; return t
    L(tx(img("c", c, "sRGB")).outputs[0], b.inputs["Base Color"]); nm = nt.nodes.new("ShaderNodeNormalMap"); L(tx(img("n", px["NORMAL"], "Non-Color")).outputs[0], nm.inputs["Color"]); L(nm.outputs[0], b.inputs["Normal"])
    sp = nt.nodes.new("ShaderNodeSeparateColor"); L(tx(img("orm", orm, "Non-Color")).outputs[0], sp.inputs[0]); L(sp.outputs[1], b.inputs["Roughness"]); b.inputs["Metallic"].default_value = 0
    o.data.materials.clear(); o.data.materials.append(m); o.data.color_attributes.remove(o.data.color_attributes["Col"])

# ================= 零件 =================
def sperm_head():
    """蝌蚪體型：圓潤飽滿的頭，往後一路平滑收細成尾根。顏色近白，遊戲裡再染色。"""
    b = B("sperm_head"); M = surf("skin", .24, .08, (1.6, .11), coarse=(1.5, .07), fine=(16, .018))
    seg, n = 64, 120; rows = []; Y0, Y1, YM = 1.20, -2.20, .22
    for i in range(n):
        t = i/(n-1); y = YM+(Y0-YM)*math.cos(t/.34*math.pi/2) if t < .34 else YM-(YM-Y1)*((t-.34)/.66)**1.08
        if y >= YM: r = .88*math.sqrt(max(0, 1-((y-YM)/(Y0-YM))**2))**.94
        else: k = (YM-y)/(YM-Y1); r = .225+.655*(1-k*k*(3-2*k))**1.25
        back = min(1, max(0, (-y-.55)/1.0)); row = []
        for j in range(seg):
            a = TAU*j/seg; c, z = math.cos(a), math.sin(a); belly = 1+.05*max(0, -z)*(1-back)                     # 肚子微微鼓起
            myo = .006*back*min(1, max(0, (y-Y1)/.3))*math.sin(y*13+abs(z)*3.2)*abs(c)                                                  # 尾根 V 字形肌節
            rr = r*belly+myo; row.append(Vector((rr*c, y, rr*z*(.94+.06*min(1, max(0, (-y-.3)/1.2))))))
        rows.append(row)
    def col(p):
        base = mix(lin("#f4f2f0"), lin("#cfcbd2"), .5+.55*p.z+.5*fbm(p*1.6)); core = math.exp(-((p.y-.05)/.52)**2-(p.x/.62)**2)*max(0, .35+p.z)   # 透出來的細胞核
        return mix(mix(base, lin("#8d8594"), .62*core), lin("#ffffff"), .5*max(0, p.y-.66)/.5)
    b.grid(rows, seg, n, col, M); return done(b, 1024)

def meat():
    b = B("ob_meat"); M = surf("meat", .34, .2, (4, .26), coarse=(2.2, .45), fine=(9, .5), vein=(1.5, .030, "#f0d3bd", .35), stretch=(1.1, 1.1, 3.4)); F = surf("fat", .38, .15, (5, .14), coarse=(4, .5), fine=(16, .2)); Bn = surf("bone", .5, .1, (6, .12), pits=(16, .25))
    def slab(p, d): e = .52+.10*fbm(p*1.1); return Vector((p.x*(1+.10*math.sin(p.z*1.3)), max(-e, min(e, p.y)), p.z))
    b.blob((0,0,1.72), (1.85,1.5,1.66), lambda p: mix(lin("#8c2a22"), lin("#571410"), .5+fbm(p*1.2)), M, amp=.26, freq=1.2, seed=2, seg=84, shape=slab)
    pth = []                                                            # 外圈油花
    for i in range(61):
        a = -.5+3.5*i/60; d = Vector((math.cos(a), 0, math.sin(a))); k = 1+.26*fbm(d*1.2+Vector((14.6, 6.2, 0))); pth.append((d.x*1.83*k*(1+.10*math.sin(d.z*1.66*k*1.3)), 0, 1.72+d.z*1.64*k))
    b.tube(pth, lambda t: .30*math.sin(math.pi*min(1, max(.04, t)))**.4+.03, lin("#eed9bd"), F, seg=18, flat=1.9, amp=.22, freq=2.4)
    b.torus((-.45,-.48,1.95), .34, .15, lin("#eadfc6"), Bn, axis='Y', seg=40); b.blob((-.45,-.42,1.95), (.30,.14,.30), lin("#a5543f"), F, seg=20, amp=.2, freq=3); return done(b)

def bokchoy():
    b = B("ob_bokchoy"); M = surf("leaf", .36, .16, (5, .20), coarse=(5, .45), fine=(18, .18)); S = surf("stem", .28, .1, (6, .10), coarse=(3, .2), fine=(30, .15), stretch=(3,3,.6))
    for i in range(11):
        a = TAU*i*.382+.3; ca, sa = math.cos(a), math.sin(a); inner = i/11; h = 3.3-.7*inner+.35*rnd.random(); rows = []; cols = {}
        for j in range(34):
            t = j/33; out = (.62-.42*inner)*(1-.25*math.sin(t*2.6))+(.95-.5*inner)*max(0, t-.42)**1.5*2.2; w = (.62-.18*inner)*(1-.35*min(1, t*2)); w += (1.05-.25*inner)*math.sin(math.pi*min(1, max(0, t-.36)/.66))**.8 if t > .36 else 0; w = max(w*(1 if t < .97 else .6), .05); row = []
            for k in range(-10, 11):
                u = k/10; ruf = (.14*math.sin(u*11+t*17+i)+.08*math.sin(u*23-t*9))*max(0, t-.42)*abs(u)**1.4*2.4; r = out-.34*u*u*(1-t*.6)+ruf; p = Vector((ca*r-sa*u*w, sa*r+ca*u*w, .08+h*t-.9*max(0, t-.72)**1.3*2.2)); row.append(p)
                rib = max(0, 1-abs(u)/(.16*(1.25-t))); side = max(0, 1-abs(((t*7-abs(u)*2.3) % 1)-.5)/.10)*.7 if t > .4 else 0
                g = mix(lin("#2c7a2a"), lin("#0f4a1b"), .5+1.2*fbm(p*2.2)); g = mix(g, lin("#a9cf7f"), max(rib, side*.55)); cols[tuple(p)] = mix(mix(lin("#eef3de"), lin("#c4dda0"), t*1.9), g, (t-.36)*6)
            rows.append(row)
        f = lambda p: cols[tuple(p)]; n = 21; b.grid(rows, n, 34, f, M, False)
        off = [[p+Vector((-ca*.055, -sa*.055, 0)) for p in r] for r in rows]; c2 = {tuple(q): cols[tuple(p)] for r, o in zip(rows, off) for p, q in zip(r, o)}; b.grid(off, n, 34, lambda p: c2[tuple(p)], M, False, True)
    b.lathe([(.0,.0),(.45,.02),(.72,.16),(.80,.42),(.70,.75),(.55,.95)], lambda p: mix(lin("#e9ead2"), lin("#f6f8ec"), p.z), S, seg=36, rfn=lambda u, z: .06*math.cos(u*TAU*8)); return done(b)

def kernel(b, c, r, rot, M, seed=0):
    R = Matrix.Rotation(rot[2],3,'Z') @ Matrix.Rotation(rot[1],3,'Y') @ Matrix.Rotation(rot[0],3,'X'); c = Vector(c)
    def sh(p, d):
        k = 1+.20*max(0, d.z)-.46*max(0, -d.z)**1.4; q = Vector((p.x*k, p.y*k, p.z)); hy = math.hypot(d.x, d.y); sq = (abs(d.x)**4+abs(d.y)**4)**.25/hy if hy > 1e-3 else 1; q.x /= sq**.55; q.y /= sq**.55
        if d.z > .35: q.z -= .46*r*max(0, 1-(math.hypot(d.x*1.1, d.y*1.6)/.62)**2)*(d.z-.35)
        return q
    def cc(p):
        z = (R.transposed() @ (p-c)).z/r; g = mix(lin("#f6b51c"), lin("#e58a04"), .4+.8*fbm(p*1.7)); return mix(lin("#f7ecc9"), g, (z+.78)*2.6)
    b.blob(c, (r*.90, r*.60, r*1.14), cc, M, rot=rot, seg=40, shape=sh, amp=.05, freq=2, seed=seed)
CORN = lambda: surf("corn", .20, .10, (3, .14), coarse=(3, .22), fine=(26, .035))
def corn():
    b = B("ob_corn"); M = CORN()
    for i, (c, r, ro) in enumerate([((-1.02,.05,.92),1.0,(.25,-.6,.3)), ((1.02,.1,.90),.98,(-.2,.75,-.4)), ((.02,-.35,1.02),.98,(1.25,.1,.15)), ((-.42,.2,2.18),.98,(.1,.35,.5)), ((.62,-.05,2.12),.86,(.5,-.5,-.5)), ((.1,.95,.8),.82,(.5,2.4,.9))]): kernel(b, c, r, ro, M, i)
    return done(b)

def boba():
    b = B("ob_boba"); M = surf("boba", .12, .06, (1.6, .30), coarse=(1.8, .35), fine=(8, .05)); c = lambda p: mix(lin("#1c0a06"), lin("#4a2010"), .4+.9*fbm(p*.9))
    b.blob((0,0,1.5), 1.5, c, M, seg=64, amp=.055, freq=1.3); b.blob((1.25,-.75,.52), .56, c, M, seg=36, amp=.06, freq=1.5, seed=2); b.blob((-1.3,-.55,.46), .50, c, M, seg=36, amp=.06, freq=1.5, seed=4); return done(b)

def pill():
    b = B("ob_pill"); M = surf("gel", .16, .05, (3, .04), coarse=(2, .04)); R = (0, math.pi/2+.10, .12)
    def cap(r, z0, z1, col): 
        s = 1 if z1 > z0 else -1; b.lathe([(r*.985, z0)]+[(r, z0+(z1-z0)*k/6+s*.02) for k in range(7)]+[(r*math.cos(a), z1+s*r*math.sin(a)) for a in [math.pi/2*k/14 for k in range(1, 15)]], col, M, seg=56, c=(0,0,1.12), rot=R)
    cap(1.0, .1, 1.05, lin("#f3ead6")); cap(1.05, .22, -1.0, lin("#b3122a")); b.lathe([(1.0,.20),(1.05,.22),(1.052,.19)], lin("#8c0c20"), M, seg=56, c=(0,0,1.12), rot=R)
    for z in (-.35, -.52): b.lathe([(1.050,z-.04),(1.066,z),(1.050,z+.04)], lin("#c9a24a"), M, seg=56, c=(0,0,1.12), rot=R)
    return done(b)

def fishbone():
    b = B("ob_fishbone"); M = surf("bone", .46, .16, (5, .22), coarse=(6, .3), fine=(24, .16), pits=(13, .16)); c = lambda p: mix(lin("#e8dcbf"), lin("#a98d5e"), .30+.9*fbm(p*1.4)); sp = lambda u: Vector((-1.35+3.15*u, .10*math.sin(u*5), 1.62+.42*math.sin(u*math.pi)))
    n = 19
    for i in range(n):                                                  # 一節節脊椎
        p, q = sp(i/n), sp((i+1)/n); r = .19-.10*i/n; b.tube([p+(q-p)*t for t in (0,.12,.3,.5,.7,.88,1)], lambda t, r=r: r*(1-.42*math.sin(math.pi*t)), c, M, seg=14)
        l = (1.32-.95*i/n)*(1 if i > 1 else .75)
        for sg in (1, -1): b.tube([p+Vector((.07*k+.045*k*k*.35, (.06*math.sin(k) if sg > 0 else .16*math.sin(k*.5)), sg*l*(k/6))) for k in range(7)], lambda t: .055*(1-t)+.014, c, M, seg=7)
    def skull(p, d): k = 1-.38*max(0, -d.x)**1.5; return Vector((p.x, p.y*k, p.z*k))
    b.blob((-1.75,0,1.66), (.82,.36,.66), c, M, seg=44, amp=.16, freq=2.6, shape=skull)
    for sy in (-1, 1): b.torus((-1.86, sy*.31, 1.86), .20, .055, lin("#cdb98d"), M, axis='Y', seg=24); b.blob((-1.86, sy*.29, 1.86), (.17,.06,.17), lin("#1b120c"), M, seg=14)
    b.tube([(-1.3,0,1.12),(-1.8,0,1.02),(-2.3,0,1.16),(-2.55,0,1.36)], lambda t: .15-.08*t, c, M, seg=12, flat=.6)
    for k in range(9): b.tube([(-1.95-.065*k,-.02,1.13+.022*k),(-1.96-.065*k,-.02,1.25+.022*k)], lambda t: .028*(1-t)+.004, c, M, seg=6)
    for sg in (1, -1):
        for k in range(8): b.tube([sp(1), sp(1)+Vector((.28,0,sg*(.05+.05*k))), sp(1)+Vector((.80+.035*k,.03*k,sg*(.10+.125*k)))], lambda t: .045*(1-t)+.012, c, M, seg=6)
    return done(b)

def mucus():
    b = B("ob_mucus"); c = lambda p: mix(lin("#e3ead6"), lin("#b7cfae"), .5+fbm(p*.9)); b.blob((0,0,.62), (2.0,1.15,.80), c, "clear", amp=.55, freq=1.5, seg=56)
    top = [(-1.6,3.1),(-1.0,3.7),(-.35,3.3),(.3,4.0),(.9,3.4),(1.5,3.0)]
    for i, (x, h) in enumerate(top):
        x0 = x*.8+rnd.uniform(-.3,.3); y = rnd.uniform(-.4,.3); b.tube([(x0+(x-x0)*t+.10*math.sin(t*6+i), y, .5+(h-.5)*t) for t in [k/26 for k in range(27)]], lambda t: .46*(1-t)**3+.075+.13*math.exp(-((t-.95)/.05)**2)+.06*math.exp(-((t-.5-.08*math.sin(i*2))/.06)**2), c, "clear", seg=14)
        if i: x1, h1 = top[i-1]; q = rnd.uniform(.45,.8); b.tube([(x1+(x-x1)*t, y*t, .5+((h1-.5)*(1-t)+(h-.5)*t)*q-.40*math.sin(math.pi*t)) for t in [k/16 for k in range(17)]], lambda t: .035+.22*abs(t-.5)**2.2*2.4, c, "clear", seg=10)
    for i in range(26): b.blob((rnd.uniform(-1.5,1.5), rnd.uniform(-.7,.5), rnd.uniform(.3,1.1)), rnd.uniform(.03,.13), lin("#f4f7ee"), "clear", seg=12)
    return done(b)

def wbc():
    b = B("ob_wbc"); M = surf("cell", .42, .16, (3, .16), coarse=(3.2, .5), fine=(11, .42), crack=(3.4, .16, .22)); c0 = Vector((0,0,1.78))
    f = lambda d: .16*ridge(d*1.9)+.07*ridge(d*4.6+Vector((3,0,0)))
    b.blob(c0, 1.46, lambda p: mix(lin("#7b6a92"), lin("#e9dfe6"), (f((p-c0).normalized())+.02)*4.6), M, seg=110, shape=lambda p, d: p*(1+f(d)))
    for i in range(190):                                                # 微絨毛
        a = i*2.39996; z = 1-2*(i+.5)/190; r = math.sqrt(1-z*z); d = Vector((r*math.cos(a), r*math.sin(a), z)); p = c0+d*1.46*(1+f(d)); l = rnd.uniform(.12,.34); k = Vector((rnd.uniform(-1,1), rnd.uniform(-1,1), rnd.uniform(-1,1)))*.10
        if p.z > .2: b.tube([p-d*.05, p+d*l*.5+k*.4, p+d*l+k], lambda t: .046*(1-t*.35), lin("#efe6ec"), M, seg=7)
    return done(b)

def acid():
    b = B("ob_acid"); c = lambda p: mix(lin("#c8d62a"), lin("#7f9c0a"), .5+fbm(p*1.1)); b.blob((0,0,.22), (2.15,1.4,.34), c, "clear", amp=.6, freq=1.7, seg=56)
    pts = [((-.6,0,1.12),.98), ((.72,.12,.98),.80), ((.12,-.35,2.10),.60), ((-1.2,-.4,.62),.42), ((1.42,-.2,.55),.36), ((-.35,.1,2.55),.30), ((.78,-.1,2.12),.26), ((.45,.1,2.95),.15), ((-.1,0,3.25),.10)]
    for i, (p, r) in enumerate(pts): b.blob(p, r, c, "clear", seg=36, amp=.03, freq=1.3, seed=i)
    for i in range(30): b.blob((rnd.uniform(-1.7,1.7), rnd.uniform(-1,.8), rnd.uniform(.25,.6)), rnd.uniform(.03,.11), lin("#e9ef9a"), "clear", seg=10)
    return done(b)

def cilia():
    b = B("ob_cilia"); M = surf("hair", .30, .1, (5, .14), fine=(20, .1)); E = surf("epi", .36, .15, (4, .22), crack=(4.2, .5, .5), fine=(14, .2)); b.blob((0,0,.05), (2.1,1.3,.42), lambda p: mix(lin("#b5474f"), lin("#7d2432"), .5+fbm(p*1.6)), E, seg=44, amp=.2, freq=2)
    for i in range(92):
        a = i*2.39996; r = .198*math.sqrt(i); x, y = r*math.cos(a), r*math.sin(a)*.6; h = rnd.uniform(2.4,3.5)*(1-.10*r); wv = .45*math.sin(x*1.5+.5)
        b.tube([(x+wv*t*t+.06*math.sin(t*5+i), y-.55*t**2.2, .3+h*t*(1-.06*t)) for t in [k/12 for k in range(13)]], lambda t: .078*(1-t*.62), lambda p: mix(lin("#c0565a"), lin("#f0cfae"), p.z/2.6), M, seg=7)
    return done(b)

def iud():
    b = B("ob_iud"); M = surf("plastic", .24, .05, (3, .03), fine=(40, .02)); P = lin("#eef1f2"); Cu = lambda p: mix(lin("#c8713d"), lin("#7d3d20"), .4+1.2*fbm(p*2.4))
    b.tube([(0,0,.42+2.95*k/20) for k in range(21)], .17, P, M, seg=20); b.tube([(1.78*math.sin(a), 0, 3.36+.36*math.cos(a)-.36) for a in [-math.pi*.52+math.pi*1.04*k/40 for k in range(41)]], .17, P, M, seg=20); b.blob((0,0,3.34), (.27,.22,.25), P, M, seg=24)
    b.tube([(.215*math.cos(k*.62), .215*math.sin(k*.62), .72+2.15*k/330) for k in range(331)], .052, Cu, "metal", seg=7)
    for sx in (-1, 1): b.tube([(1.78*math.sin(a)*sx, 0, 3.36+.36*math.cos(a)-.36) for a in [.42+.62*k/12 for k in range(13)]], .235, Cu, "metal", seg=22)
    b.blob((0,0,.36), .30, P, M, seg=28)
    for sx in (-1, 1): b.tube([(sx*(.02+1.45*t), -.95*t+.18*math.sin(t*7), .26*(1-t)**2+.06) for t in [k/24 for k in range(25)]], .026, lin("#4c86c0"), M, seg=7)
    return done(b)

def poop():
    b = B("ob_poop"); M = surf("dung", .40, .34, (3.2, .40), coarse=(3, .75), fine=(12, .70), crack=(2.6, .55, .55), stretch=(1,1,1.5)); c = lambda p: mix(lin("#4a2811"), lin("#1f0f06"), .45+1.2*fbm(p*1.3)); pth = []
    for i in range(150): t = i/149; a = t*TAU*2.75; r = 1.28*(1-t)**.75; pth.append((r*math.cos(a)*1.08, r*math.sin(a), .62+2.05*t**1.15+.05*math.sin(t*31)))
    b.tube(pth, lambda t: .68*(1-t)**.42*(1-.30*t)+.05, c, M, seg=30, amp=.24, freq=1.5); b.blob((0,0,.42), (1.5,1.45,.5), c, M, seg=40, amp=.3, freq=1.8); b.tube([(1.2,-1.1,.36),(1.7,-.75,.40),(2.0,-.2,.34)], lambda t: .36-.10*t, c, M, seg=20, amp=.3, freq=1.8)
    C = CORN(); [kernel(b, p, r, ro, C, i) for i, (p, r, ro) in enumerate([((-1.0,-1.42,.88),.25,(.9,.3,0)), ((.58,-1.42,1.12),.23,(1.2,.6,.5)), ((.1,-1.02,1.92),.20,(1.0,-.5,.2))])]
    for i in range(20): a = rnd.uniform(0,TAU); z = rnd.uniform(.3,1.6); r = 1.9-.5*z; p = Vector((r*math.cos(a), r*math.sin(a), z)); b.tube([p*.93, p*1.0+Vector((0,0,.06)), p*.95+Vector((.15,.1,.14))], .022, lin("#8d7a3a"), M, seg=5)
    return done(b)

def enoki():
    b = B("ob_enoki"); M = surf("shroom", .30, .12, (5, .12), coarse=(3, .2), fine=(26, .12), stretch=(3,3,.7)); R = surf("root", .6, .15, (4, .3), coarse=(4, .6), fine=(16, .5))
    for i in range(58):
        a = i*2.39996; r = .125*math.sqrt(i); x, y = r*math.cos(a), r*math.sin(a)*.78; h = rnd.uniform(2.0,3.9)*(1-.12*r); sp = rnd.uniform(1.4,2.2); ph = rnd.uniform(0,6); w = rnd.uniform(.05,.14)
        f = lambda t: Vector((x*(1+(sp-1)*t*t)+w*math.sin(t*4+ph), y*(1+(sp-1)*t*t)+w*math.cos(t*3+ph), .15+h*t)); b.tube([f(k/14) for k in range(15)], lambda t: .066-.014*t, lambda p: mix(lin("#c9a468"), lin("#f4ecd8"), p.z*.75), M, seg=9, caps=False)
        q = f(1); d = (q-f(.93)).normalized(); s = rnd.uniform(.13,.25); b.lathe([(s*.30,-s*.35),(s*.92,-s*.22),(s,0),(s*.86,s*.38),(s*.5,s*.62),(0,s*.70)], lambda p, q=q, s=s: mix(lin("#e2c48e"), lin("#f8f0dc"), (p-q).length/s*.9), M, seg=16, c=q, rot=(-math.asin(max(-1,min(1,d.y))), math.asin(max(-1,min(1,d.x))), 0))
    b.blob((0,0,.22), (1.05,.82,.36), lambda p: mix(lin("#a98350"), lin("#5e4222"), .5+fbm(p*2)), R, seg=40, amp=.4, freq=2.4); return done(b)

def gas():
    b = B("ob_gas"); c = lambda p: mix(lin("#a9a14a"), lin("#6f6a24"), .5+fbm(p*.9)); pts = [((0,0,1.55),1.38), ((-1.30,-.1,.86),.80), ((1.28,.05,.90),.84), ((.82,-.25,2.62),.62), ((-.78,.1,2.72),.50), ((-1.75,-.2,1.92),.30), ((1.80,-.1,2.05),.34), ((.1,-.1,3.32),.36), ((.55,-1.05,.52),.46), ((-.6,-1.1,.42),.36)]
    for i, (p, r) in enumerate(pts): b.blob(p, r, c, "clear", seg=44, amp=.04, freq=1.2, seed=i)
    for i in range(16): b.blob((rnd.uniform(-1.9,1.9), rnd.uniform(-.9,.5), rnd.uniform(.2,3.4)), rnd.uniform(.05,.15), c, "clear", seg=14)
    return done(b)

def probiotic():
    b = B("ob_probiotic"); M = surf("bact", .34, .14, (4, .18), coarse=(5, .45), fine=(16, .35)); cols = ["#4f9a8f","#8a6bb0","#c98a4b","#5c8fc0","#a85f78"]
    for i, (c, ro, rz, s) in enumerate([((-1.0,.1,.75),.25,.2,1), ((.95,.05,.80),-.30,-.35,1.05), ((0,-.55,.62),.05,.9,.9), ((-.15,.15,1.78),-.18,.1,1.05), ((.9,-.05,2.30),.75,.2,.85), ((-1.1,-.1,2.25),-.80,-.1,.85), ((.05,-.2,2.95),.12,.4,.75)]):
        c = Vector(c); d = Vector((math.cos(ro)*math.cos(rz), math.sin(rz)*math.cos(ro), math.sin(ro))); C = lin(cols[i % 5]); f = lambda p, C=C: mix(C, W, .10+.5*max(0, fbm(p*1.8))); b.tube([c+d*(u*.62*s) for u in [-1+.2*k for k in range(11)]], .44*s, f, M, seg=28, amp=.09, freq=2.2)
        for j in range(54):                                             # 纖毛
            u = rnd.uniform(-1.15,1.15); a = rnd.uniform(0,TAU); e = d.cross(Vector((0,0,1))).normalized(); g = d.cross(e); n = e*math.cos(a)+g*math.sin(a); p = c+d*u*.62*s+n*.42*s; q = p+n*rnd.uniform(.14,.3)+Vector((rnd.uniform(-.1,.1), rnd.uniform(-.1,.1), 0)); b.tube([p, (p+q)/2+Vector((0,0,.03)), q], .013, mix(C, W, .45), M, seg=4, caps=False)
        for sg in (-1, 1): b.tube([c+d*sg*(1.0+.12*k)*s+Vector((0,.10*math.sin(k*1.1),.13*math.sin(k*.9+i))) for k in range(12)], lambda t: .030*(1-t*.6), mix(C, W, .3), M, seg=6)
    return done(b)

def egg():
    b = B("egg"); M = surf("yolk", .34, .1, (.5, .20), coarse=(.7, .9), fine=(3.2, .55), pits=(1.6, .35)); b.blob((0,0,0), 8.0, lambda p: mix(lin("#f0b070"), lin("#c86a3c"), .45+.9*fbm(p*.16)), M, seg=96, amp=.02, freq=2); o = done(b, 1024)
    b = B("egg_shell"); b.blob((0,0,0), 9.4, lin("#f3d3c4"), "clear", seg=72); o += done(b)
    b = B("egg_corona")
    for i in range(640):                                                # 放射冠：一層層抱住卵子的細胞
        a = i*2.39996; z = 1-2*(i+.5)/640; r = math.sqrt(1-z*z); d = Vector((r*math.cos(a), r*math.sin(a), z)); dens = .5+1.5*fbm(d*2.1)
        if rnd.random() > dens+(.35 if d.y > -.55 else -.15): continue
        R = rnd.uniform(9.9,12.0); s = rnd.uniform(.42,.80); q = Vector((0,0,1)).rotation_difference(d).to_euler(); b.blob(d*R, (s, s, s*rnd.uniform(1.1,1.7)), mix(lin("#d98a78"), lin("#f2c3a4"), rnd.random()), "wet", seg=16, amp=.16, freq=1.1, seed=i, rot=tuple(q))
        if rnd.random() < .6: b.tube([d*9.35, d*(R-s*.5)], .06, lin("#e8b09a"), "wet", seg=5, caps=False)
    return o+done(b)

def toilet():
    b = B("toilet"); M = surf("china", .10, .03, (1, .02)); P = lin("#f1f3f2"); S = lin("#e6e8e6"); e = (1, 1.30)
    b.lathe([(0,0),(1.42,0),(1.50,.10),(1.44,.35),(1.22,1.0),(1.24,1.6),(1.60,2.3),(2.20,3.0),(2.46,3.42),(2.48,3.62),(2.40,3.74),(2.20,3.78),(2.02,3.74),(1.95,3.60),(2.00,3.44),(1.92,3.05),(1.62,2.35),(1.15,1.75),(.78,1.35),(.62,.95),(.50,.70),(0,.62)], P, M, seg=88, sc=e)
    b.lathe([(1.70,3.84),(2.05,3.82),(2.46,3.84),(2.52,3.92),(2.42,4.02),(2.05,4.07),(1.74,4.02),(1.66,3.92),(1.70,3.84)], S, M, seg=88, sc=e)
    def rb(p, d, n=6): k = (abs(d.x)**n+abs(d.y)**n+abs(d.z)**n)**(-1/n); return Vector((p.x*k, p.y*k, p.z*k))
    b.blob((0,4.35,4.9), (2.45,.85,2.1), P, M, seg=72, shape=rb); b.blob((0,4.33,7.12), (2.62,.98,.20), S, M, seg=72, shape=rb); b.blob((0,3.2,2.0), (1.35,1.3,1.6), P, M, seg=48, shape=rb)
    b.blob((0,3.30,6.35), (2.32,.16,2.75), S, M, seg=72, shape=lambda p, d: rb(p, d, 3.2))
    b.lathe([(.36,7.30),(.36,7.40),(.31,7.44),(0,7.45)], lin("#b9bdc0"), "metal", seg=36, c=(0,4.33,0)); return done(b, 1024)

def rock():
    b = B("rock"); M = surf("stone", .50, .30, (2.6, .40), coarse=(2.2, .9), fine=(9, .7), crack=(1.7, .6, .6)); b.blob((0,0,0), (1.25,1.0,1.1), lambda p: mix(lin("#5a3a38"), lin("#241419"), .5+1.1*fbm(p*1.1)), M, seg=48, shape=lambda p, d: p*(1+.34*(ridge(d*1.3)-.5)+.10*ridge(d*4))); return done(b)

objs = globals()[NAME]()
bpy.ops.export_scene.gltf(filepath=f"{PARTS}/{NAME}.glb", export_format="GLB", export_yup=True, export_vertex_color="MATERIAL", export_animations=False)

# ---------- 圖示 ----------
if NAME in OB or NAME in ("egg", "toilet"):
    sc.cycles.samples = 48; sc.cycles.use_denoising = True; sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = 256; sc.view_settings.view_transform = "Standard"; sc.render.image_settings.color_mode = "RGBA"
    w = bpy.data.worlds.new("W"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.8,.85,1,1); w.node_tree.nodes["Background"].inputs[1].default_value = .7
    for rot, e, c in (((.8,.2,-.5), 3.6, (1,.95,.88)), ((-.9,0,2.6), 2.2, (.8,.9,1))): l = bpy.data.lights.new("s", "SUN"); l.energy = e; l.color = c; l.angle = .2; o = bpy.data.objects.new("s", l); o.rotation_euler = rot; sc.collection.objects.link(o)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = "ORTHO"; cam.data.clip_end = 200
    d = Vector((-.35,-1,.38) if NAME in OB else (-.1,-1,.1) if NAME == "egg" else (-.5,-1,.75)).normalized(); q = (-d).to_track_quat('-Z','Y'); M = q.to_matrix(); cam.rotation_euler = q.to_euler(); vs = [v.co for o in objs for v in o.data.vertices]; xs = [M.col[0].dot(v) for v in vs]; ys = [M.col[1].dot(v) for v in vs]
    cam.location = M.col[0]*((min(xs)+max(xs))/2)+M.col[1]*((min(ys)+max(ys))/2)+d*60; cam.data.ortho_scale = max(max(xs)-min(xs), max(ys)-min(ys))*1.1; sc.render.filepath = f"{ICONS}/{NAME}.png"; bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=f"{PARTS}/{NAME}.blend"); open(f"{PARTS}/{NAME}.ok", "w").write(str(sum(len(p.vertices)-2 for o in objs for p in o.data.polygons)))
