import glob, os
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
D = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public/assets/icons")
def go(f):
    Image.open(f).resize((192, 192), Image.LANCZOS).save(f[:-4] + ".webp", quality=86, method=6); os.remove(f)
list(ThreadPoolExecutor(8).map(go, glob.glob(D + "/*.png")))
