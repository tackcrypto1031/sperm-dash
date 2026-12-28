import bpy, glob, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bpy.ops.wm.read_factory_settings(use_empty=True)
for i, f in enumerate(sorted(glob.glob(ROOT + "/.cache/parts/*.blend"))):
    n = os.path.basename(f)[:-6]
    with bpy.data.libraries.load(f) as (a, b): b.objects = [o for o in a.objects if o not in ("c", "s", "s.001")]
    c = bpy.data.collections.new(n); bpy.context.scene.collection.children.link(c)
    for o in b.objects: c.objects.link(o); o.location = ((i % 5) * 14, (i // 5) * 16, 0); o.hide_render = False
bpy.ops.wm.save_as_mainfile(filepath=ROOT + "/tools/models.blend", compress=True)
