"""把操控介面的原圖（透明 PNG）縮小成遊戲用的 webp：python tools/pack_ui.py <原圖資料夾>"""
import os, sys
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public/assets/ui"); os.makedirs(OUT, exist_ok=True)
for n, px in dict(pad=440, chevron=240, ring=440, bolt=260, knob=150).items():
    im = Image.open(os.path.join(sys.argv[1], n + ".png")).convert("RGBA"); k = px / max(im.size)
    im = im.convert("RGBa").resize((round(im.width*k), round(im.height*k)), Image.LANCZOS).convert("RGBA"); im.save(os.path.join(OUT, n + ".webp"), quality=90, method=6); print(n, im.size)
