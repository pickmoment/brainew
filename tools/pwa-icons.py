"""Generate the PWA and iOS icons from the game's original fox sprite."""
from pathlib import Path
from PIL import Image, ImageDraw

out = Path(__file__).resolve().parents[1] / 'public' / 'art'
fox = Image.open(out / 'fox.png').convert('RGBA')
for size, mask in [(180, False), (192, False), (512, False), (512, True)]:
    icon = Image.new('RGB', (size, size))
    draw = ImageDraw.Draw(icon)
    for row in range(64):
        color = tuple(round(a+(b-a)*row/63) for a,b in zip((59, 60, 141),(25, 181, 190)))
        draw.rectangle((0, row*size//64, size, (row+1)*size//64), fill=color)
    def box(x, y, w, h, color):
        draw.rectangle((x*size//64, y*size//64, (x+w)*size//64-1, (y+h)*size//64-1), fill=color)
    for x,y,r in [(10,14,2),(53,8,2),(58,31,1),(50,51,3),(7,43,1),(31,7,1),(17,56,2)]:
        box(x-r, y, 2*r+1, 1, '#ffffce')
        box(x, y-r, 1, 2*r+1, '#ffffce')
    width = int(size * (0.62 if mask else 0.82))
    img = fox.resize((width, width), Image.Resampling.NEAREST)
    pad = (size-width)//2
    icon.paste(img, (pad, pad+size//32), img)
    name = 'maskable' if mask else 'app'
    icon.save(out / f'{name}-{size}.png', optimize=True)
