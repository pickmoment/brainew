"""Draw the village scenery at native resolution. Run with python tools/scenery.py."""
from pathlib import Path
import random
import math
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parents[1] / 'public' / 'art'
OUT.mkdir(parents=True, exist_ok=True)

def begin(w,h,seed):
    global img, d, rng, pick, rnd
    img=Image.new('RGBA',(w,h))
    d=ImageDraw.Draw(img)
    rng=random.Random(seed)
    pick,rnd=rng.choice,rng.randint

def finish(name):
    img.save(OUT/(name+'.png'),optimize=True)

def p(c,x,y):
    d.point((x,y),c)

def r(c,x,y,X,Y):
    d.rectangle((x,y,X,Y),c)

def e(c,x,y,X,Y):
    d.ellipse((x,y,X,Y),c)

def l(c,*a,w=1):
    d.line(a,c,width=w)

def g(c,*a):
    d.polygon(a,c)

def frame(c):
    alpha=img.getchannel('A')
    back=Image.new('RGBA',img.size,c)
    back.putalpha(alpha.filter(ImageFilter.MaxFilter(3)))
    back.alpha_composite(img)
    img.paste(back)

ink='#352744'
deep='#502d41'
wood='#874138'
oak='#b46239'
honey='#ec9348'
gold='#ffc754'
cream='#fff1b8'
wall='#ffdc99'
peach='#efac71'
shade='#cd7955'
tileDark='#8f3040'
red='#cc3c30'
flame='#ee562c'
orange='#ff8735'
stone=['#594559','#86606a','#ad8076','#dfaa83','#ffe1a1']
grass=['#213c46','#296043','#488c39','#91c83a','#d1ea51']

def window(x,y,w,h):
    r(deep,x-2,y-2,x+w+2,y+h+2)
    r(wood,x-1,y-1,x+w+1,y+h+1)
    r(ink,x,y,x+w,y+h)
    r('#226083',x+1,y+1,x+w-1,y+h-1)
    r('#2ba6c1',x+1,y+2,x+w-1,y+h-1)
    r('#5fe1d5',x+1,y+4,x+w-1,y+h-1)
    for i in range(2):
        l('#b4f9e3',x+1+i,y+h-2,x+1+w//2+i,y+3)
    l('#9effdd',x+1,y+h-1,x+w-1,y+h-1)
    p('white',x+2,y+3)
    r(deep,x+w//2,y,x+w//2+1,y+h)
    l(deep,x,y+h//2,x+w,y+h//2)
    l(honey,x+w//2,y+1,x+w//2,y+h-1)
    l(honey,x+1,y+h//2,x+w-1,y+h//2)
    l(cream,x-2,y-3,x+w+2,y-3)
    r(deep,x-3,y+h+1,x+w+3,y+h+3)
    r(honey,x-3,y+h+1,x+w+2,y+h+1)
    r(oak,x-2,y+h+2,x+w+1,y+h+2)

def flower(x,y,c='#ff5470'):
    e(deep,x-2,y-2,x+2,y+2)
    r(c,x-1,y,x+1,y)
    r(c,x,y-1,x,y+1)
    p('#fff386',x,y)

def leaves(x,y,n):
    for i in range(n):
        a,b=x+rnd(-3,3),y+rnd(-2,2)
        e(grass[0],a-2,b-2,a+2,b+2)
        e(grass[1],a-2,b-2,a+1,b+1)
        l(grass[pick([2,3,3])],a-1,b-1,a,b-2)
        p(grass[4],a-1,b-2)

def planter(x,y,w):
    r(deep,x,y,x+w,y+4)
    r(oak,x+1,y+1,x+w-1,y+3)
    l(honey,x+1,y+1,x+w-1,y+1)
    for i in range(x+2,x+w-1,4):
        l(wood,i,y+2,i,y+3)
        e(grass[0],i-2,y-3,i+3,y)
        e(grass[2],i-2,y-3,i+2,y-1)
        p(grass[4],i-1,y-3)
    for i in range(x+2,x+w,4):
        flower(i,y-rnd(1,3),pick(['#ff5262','#fff4d3','#ff7190']))

def chimney(x,y):
    r(ink,x-5,y+2,x+5,y+19)
    r(shade,x-4,y+3,x+4,y+18)
    r(peach,x-4,y+4,x+1,y+18)
    for j in range(y+5,y+18,3):
        l(wood,x-4,j,x+4,j)
        a=x-3+(j%2)*3
        r(wood,a,j+1,a,j+2)
        l(wall,a+1,j+1,a+3,j+1)
    r(wood,x+2,y+4,x+4,y+18)
    for j in range(y+5,y+18,3):
        l(deep,x+2,j,x+4,j)
    r(ink,x-6,y+1,x+6,y+5)
    r(oak,x-5,y+1,x+5,y+3)
    r(peach,x-5,y+1,x+2,y+3)
    r(wall,x-5,y+1,x+3,y+1)
    r(ink,x-5,y-1,x+5,y+1)
    r(peach,x-4,y,x+4,y+1)
    r(deep,x-3,y,x+3,y+1)
    l(cream,x-5,y+2,x+1,y+2)

def roof():
    # Rear roof, shadowed hip and gently scalloped courses of clay tiles
    g(ink,24,9,44,4,80,4,96,41,99,45,98,49,84,57,22,57)
    g(tileDark,67,9,79,5,94,41,98,45,84,51)
    l(red,76,8,92,42,w=2)
    for y in range(11,47,5):
        x=80+round((y-6)*.43)
        l('#652c41',x-12,y+5,x,y)
        l('#be3835',x-9,y+5,x-5,y+3)
    l(wood,85,53,97,47,w=2)
    l(shade,87,51,97,46)
    g(tileDark,27,9,67,9,86,53,46,54)
    for k in reversed(range(9)):
        y=9+5*k
        xmax=67+2*k
        for x in range(xmax-6,25,-7):
            a=pick([red,flame,flame,orange]) if k<=5 else pick([red,red,flame])
            g(tileDark,x,y,x+6,y,x+8,y+5,x+7,y+6,x+1,y+6)
            g(a,x,y,x+5,y,x+7,y+4,x+6,y+5,x+2,y+5)
            l(flame if k>=6 else orange,x+1,y+3,x+2,y+5,x+6,y+5)
            if rnd(0,3):
                l(orange if k>=6 else '#ffb04f',x+2,y+4,x+4,y+4)
    l(deep,67,10,86,53,w=2)
    l(orange,67,10,85,52)
    for x in range(27,69,6):
        g(tileDark,x,8,x+2,6,x+6,6,x+6,10,x,10)
        r(orange,x+1,7,x+5,9)
        l(gold,x+1,7,x+4,7)
        p(cream,x+1,7)
    chimney(72,1)
    g(tileDark,65,21,75,21,79,19,81,23,66,23)
    l(orange,64,22,73,22)
    l(ink,74,21,78,19)
    l(red,69,24,71,27)
    l(deep,46,55,85,55,w=2)
    l(wood,48,56,83,56)
    for x in range(50,85,7):
        l(ink,x,55,x,57)
        p(honey,x+1,55)

def doorway(x,y):
    for offset,c in [(3,deep),(2,oak),(1,honey),(0,ink),(-1,wood),(-2,oak)]:
        e(c,x-8-offset,y-8-offset,x+8+offset,y+8+offset)
        r(c,x-8-offset,y,x+8+offset,87)
    for a in range(x-6,x+7,3):
        l(wood,a,y,a,86)
        l(honey,a+1,y+2,a+1,85)
    e(deep,x-4,y-5,x+4,y+3)
    e('#2387a6',x-3,y-4,x+3,y+2)
    e('#73e9d7',x-3,y-2,x+3,y+2)
    p('white',x-2,y-2)
    l(deep,x-3,y-1,x+3,y-1)
    l(deep,x,y-4,x,y+2)
    for j in [y+5,84]:
        l(deep,x-7,j,x-3,j)
        p(deep,x-4,j-1)
    e(deep,x+2,y+6,x+6,y+10)
    e(gold,x+3,y+7,x+5,y+9)
    p(cream,x+3,y+7)
    r(ink,x-11,87,x+11,90)
    r(stone[3],x-10,87,x+10,88)
    r(ink,x-14,90,x+14,93)
    r(stone[2],x-13,91,x+13,92)
    l(stone[4],x-12,90,x+12,90)
    l(stone[1],x+4,91,x+4,92)

def cottage():
    begin(100,94,18)
    g(ink,8,46,92,39,92,80,79,88,8,88)
    g(shade,76,49,90,46,90,79,76,86)
    r(wall,10,50,78,86)
    r(cream,10,64,78,79)
    r(peach,10,58,78,62)
    for i in range(28):
        x,y=rnd(11,75),rnd(65,79)
        l(wall,x,y,x+rnd(1,3),y)
    r(deep,8,80,79,87)
    for y in [81,84]:
        for x in range(9,76,7):
            r(pick(stone[1:4]),x,y,x+5,y+2)
            l(stone[4],x,y,x+3,y)
    for x in [9,29,52,77]:
        r(deep,x-1,53,x+3,82)
        r(wood,x,56,x+2,79)
        l(honey,x,59,x,79)
    r(deep,8,54,79,59)
    r(wood,9,55,78,58)
    l(oak,10,58,76,58)
    g(deep,80,54,91,47,91,56,80,63)
    g(deep,82,62,89,58,89,72,82,76)
    g('#226083',84,63,87,61,87,71,84,73)
    g('#2ba6c1',84,67,87,65,87,71,84,73)
    l(deep,84,68,87,66)
    l(deep,86,62,86,72)
    l(wood,90,55,90,79,w=2)
    window(14,65,10,11)
    window(59,65,12,11)
    doorway(41,70)
    roof()
    # Projecting timber gable
    g(ink,0,54,7,45,26,6,31,6,50,44,59,54,58,58,0,58)
    g(wood,2,54,10,44,28,10,49,46,57,55,57,57,2,57)
    g(peach,8,54,28,14,50,54)
    g(cream,11,54,28,20,46,54)
    r(deep,26,13,30,54)
    r(oak,27,15,29,54)
    for x in [12,41]:
        r(wood,x,43,x+3,54)
        l(honey,x,45,x,54)
    for x in [9,47]:
        l(deep,x,54,28,36,w=3)
        l(oak,x,53,28,35)
    l(tileDark,1,54,9,43,28,7,48,44,57,54,w=5)
    l(flame,1,52,8,43,27,6,29,6,49,43,58,53,w=3)
    l(orange,1,51,8,42,26,6,28,4,30,6,49,42,58,51)
    l(gold,5,46,9,40,26,6,28,4)
    l(honey,4,55,12,45,28,13,45,45,54,55)
    l(deep,3,56,12,46,28,14,45,46,54,56)
    l(ink,2,58,57,58)
    l(honey,6,55,50,55)
    e(deep,20,27,36,43)
    e(oak,21,28,35,42)
    e(ink,22,29,34,41)
    e('#2387a6',23,30,33,40)
    e('#73e9d7',23,32,33,40)
    l('#ccffec',24,36,28,32,w=2)
    l(deep,22,35,34,35,w=2)
    l(deep,28,29,28,41,w=2)
    l(honey,28,30,28,40)
    l(honey,23,35,33,35)
    l(ink,0,52,7,42,26,5,28,3,30,5,31,7)
    l(ink,0,52,0,56)
    for x,y in [(4,48),(10,38),(15,28),(20,18),(25,8)]:
        l(red,x,y,x+2,y+1)
        l(gold,x,y+1,x+1,y+2)
        l(red,56-x,y,54-x,y+1)
        p(orange,56-x,y+1)
    l(cream,28,5,29,6)
    l(ink,18,49,38,49)
    l(oak,19,50,37,50)
    planter(19,43,18)
    planter(57,77,16)
    for x,y in [(9,55),(14,53),(8,59),(6,63),(50,56),(56,56),(54,60),(80,54),(79,59),(77,63)]:
        leaves(x,y,5)
    for x,y in [(9,54),(53,56),(79,57)]:
        flower(x,y)
    for x,y in [(3+3,85),(10,82),(16,84),(22,85),(75,85),(82,82),(88,78),(92,79),(84,84)]:
        leaves(x,y,8)
    for x,y in [(5,83),(11,80),(13,85),(20,83),(23,86),(73,84),(80,82),(87,79),(91,77)]:
        flower(x,y,pick(['#ff5262','#fff4d3','#ff7190']))
    # Brass lantern at the entry
    l(wood,28,61,32,61,32,64,w=2)
    r(ink,28,64,34,70)
    r(deep,29,63,33,71)
    r(orange,29,65,33,69)
    r(gold,30,65,32,68)
    l('#fffee2',31,66,31,68)
    l(honey,30,63,32,63)
    p(ink,31,72)
    l(cream,15,67,16,67)
    l(cream,60,67,61,67)
    finish('cottage')

OAK=['#253448','#204542','#216249','#318443','#55ab3c','#8acf3c','#c5e84c','#fff27a']
SAKURA=['#453052','#722f56','#aa3e67','#df5281','#ff7f99','#ffa7af','#ffcdbe','#fff4cf']
PINE=['#273245','#19433f','#1c6655','#23885d','#49ac58','#80ce56','#d6ed65','#fff58f']

def trunk(x,y):
    g(deep,x-12,y,x-8,y-4,x-6,y-12,x-9,y-19,x-20,y-23,x-16,y-28,
      x-4,y-24,x-5,y-31,x+6,y-29,x+5,y-21,x+14,y-29,x+20,y-24,
      x+12,y-18,x+6,y-15,x+5,y-7,x+9,y-3,x+11,y,x+4,y-1,
      x+1,y+1,x-3,y-1)
    g(wood,x-10,y-1,x-6,y-5,x-5,y-12,x-8,y-20,x-16,y-23,x-17,y-26,
      x-7,y-23,x+2,y-19,x+9,y-20,x+16,y-25,x+12,y-19,x+4,y-16,
      x+3,y-7,x+8,y-2,x+3,y-3,x+1,y,x-3,y-3)
    g(oak,x-8,y-2,x-4,y-6,x-4,y-13,x-6,y-18,x-2,y-15,x+1,y-14,x-1,y-9,x-2,y-5)
    l(honey,x-7,y-3,x-4,y-7,x-4,y-12)
    l(peach,x-4,y-8,x-4,y-11)
    l(deep,x-2,y-8,x-1,y-13,x+3,y-16)
    l(deep,x+2,y-11,x+1,y-5,x+2,y-2)
    l(oak,x+1,y-10,x,y-7,x,y-4)
    l(oak,x+5,y-5,x+8,y-2)
    l(oak,x+5,y-18,x+11,y-21,x+16,y-26)
    l(oak,x-12,y-23,x-8,y-21)
    p(peach,x-6,y-5)

def tuft(c,x,y):
    l(c,x-2,y,x-1,y+1,x+1,y+1,x+3,y-1)
    l(c,x-1,y,x+2,y)
    p(c,x+1,y-1)

def blossom(x,y):
    l(SAKURA[5],x-2,y+1,x+2,y+1)
    l(SAKURA[6],x-1,y-1,x+1,y+1,w=2)
    l(SAKURA[7],x-1,y+1,x+1,y-1,w=2)
    p('#fff79a',x,y)
    p('#fa8f6d',x,y+1)

def bough(pal,x,y,w,h,level):
    # Several lobes share a silhouette, catching light along the upper-left edge.
    for a,b,k in [(1,1,level-3),(0,0,level-2),(-1,-2,level-1)]:
        e(pal[max(0,k)],x-w+a,y-h+b,x+w+a,y+h+b)
    for i in range(0,360,22):
        theta=math.radians(i)
        a=x+round(math.cos(theta)*(w-1))
        b=y+round(math.sin(theta)*(h-2))
        k=level-(1 if b<y-2 or a<x-5 else 2)
        s=rnd(1,3)
        e(pal[max(0,k-1)],a-s,b-s,a+s,b+s)
        e(pal[k],a-s,b-s,a+s-1,b+s-1)
    for i in range(10):
        theta=rng.random()*math.tau
        a=x+round(math.cos(theta)*(w-4))
        b=y+round(math.sin(theta)*(h-3))
        e(pal[level-1],a-3,b-3,a+3,b+3)
    e(pal[level],x-w+1,y-h-1,x+w-3,y+h-5)
    for i in range(12):
        a=rnd(x-w+1,x+w-3)
        b=rnd(y-h+1,y+h-3)
        if abs(a-x)/w+abs(b-y)/h>1.28: continue
        k=level-(0 if b<y else rnd(0,1))
        tuft(pal[k],a,b)
        if i%3:
            l(pal[k+1],a,b,a+1,b-1)
            p(pal[k+1],a-2,b-1)
        if b<y and a<=x+1:
            p(pal[min(k+2,7)],a+1,b-1)
    for i in range(3):
        a,b=x+rnd(-w+2,0),y-rnd(1,h-1)
        tuft(pal[level+1],a,b)
        p(pal[min(level+2,7)],a,b)
    if pal==SAKURA:
        for i in range(2):
            blossom(x+rnd(-w+2,w-2),y+rnd(-h+1,h-3))

def leafy_tree(cherry):
    if cherry:
        begin(68,74,17)
        pal=SAKURA
        trunk(33,71)
        groups=[
          (20,41,11,8,3),(45,41,13,10,3),(34,31,17,10,4),
          (51,24,10,8,4),(35,16,13,11,5),(18,24,10,8,4),
          (12,37,9,8,4),(54,38,10,8,4),(49,31,9,6,4),
          (29,46,11,6,4),(34,32,12,10,5),(20,36,9,7,5),
          (28,20,10,7,5),(41,23,8,6,5)]
    else:
        begin(58,68,4)
        pal=OAK
        trunk(28,65)
        groups=[
          (17,39,10,8,3),(40,39,10,8,3),(25,33,16,10,3),
          (29,16,13,11,5),(42,23,9,8,4),(15,25,10,8,5),
          (12,36,8,7,4),(44,35,10,8,4),(31,40,10,8,4),
          (35,26,11,9,5),(21,33,9,7,5),(24,18,9,8,5)]
    for group in groups:
        bough(pal,*group)
    # Break up smooth canopy volumes into clusters of leaf tips.
    swatches={bytes.fromhex(c[1:]):i for i,c in enumerate(pal)}
    original=img.copy()
    for y in range(2,img.height-14):
        for x in range(2,img.width-2):
            i=swatches.get(bytes(original.getpixel((x,y))[:3]))
            if not i or i>5: continue
            j=swatches.get(bytes(original.getpixel((x,y-1))[:3]),0)
            if i!=j and j<6 and rnd(0,2)==1:
                if i<j or (not j and rnd(0,1)):
                    k=i if not j else j
                    a=y-1 if not j else y
                    tuft(pal[k],x,a)
                    p(pal[k+1],x+1,a)
                elif j:
                    l(pal[j],x-1,y,x,y+1,x+2,y-1)
            if rnd(1,22)==1:
                k=i+1 if rnd(0,3)>0 else i-1
                l(pal[k],x-1,y,x,y+1,x+1,y)
                p(pal[k],x+2,y-1)
                if k>=4 and rnd(0,1):
                    p(pal[k+1],x+1,y)
    if cherry:
        for x,y in [(10,31),(23,19),(31,40),(20,45),(46,13),(51,34),(57,42),(38,23),(32,8)]:
            blossom(x,y)
    for x in [0,img.width-1]:
        l((0,0,0,0),x,0,x,img.height-1)
    frame(pal[0])
    finish('pinktree' if cherry else 'oak')

def conifer():
    begin(38,60,13)
    r(deep,15,39,22,57)
    r(wood,16,39,20,56)
    l(oak,16,49,16,56)
    l(honey,17,50,17,54)
    l(deep,19,51,19,54)
    l(wood,16,55,14,57)
    l(deep,15,57,13,57)
    for y,w,k in [(47,17,2),(39,15,2),(31,12,3),(22,9,3),(14,6,4)]:
        h=12+w//3
        for shift,col in [(2,1),(0,k)]:
            a=y+shift
            g(PINE[col],19,y-h,19+w-4,a-6,19+w,a-2,19+w-5,a-2,
              19+w-3,a+1,23,a,19,a+3,15,a,19-w+3,a+1,19-w+5,a-2,19-w,a-2,
              19-w+4,a-6)
        g(PINE[k+1],18,y-h+1,20,y-4,17,y-1,15,y-2,19-w+4,y,19-w+6,y-4,19-w+1,y-3)
        for dx in range(-w+3,w,4):
            x=19+dx
            b=y-abs(dx)//4-rnd(0,2)
            c=k+(1 if dx<2 else 0)
            l(PINE[c],x-2,b-1,x,b+1,x+3,b-2,w=2)
            l(PINE[c+1],x-1,b-1,x,b-3)
            p(PINE[c+1],x+1,b-1)
            if dx<0:
                p(PINE[c+2],x,b-3)
                l(PINE[c],x-1,b,x-3,b+1)
    l(PINE[5],19,2,18,7,15,12)
    l(PINE[6],19,2,18,6)
    frame(PINE[0])
    finish('pine')

def mill():
    begin(62,84,3)
    # Tapered whitewashed stone tower
    g(ink,17,26,44,26,51,79,45,82,16,82,10,79)
    g(shade,18,26,43,26,49,78,43,81,16,81,12,78)
    g(peach,18,26,38,26,44,78,41,81,16,81,12,78)
    g(wall,18,26,34,26,37,80,16,81,12,78)
    g(cream,18,27,25,27,22,80,16,80,12,78)
    for i in range(33):
        y=rnd(30,76)
        x=rnd(18-(y-30)//10,40+(y-30)//10)
        c=wall if x<=23 else peach if x<37 else shade if x<42 else wood
        l(c,x,y,x+2,y)
    window(27,37,6,9)
    for x,y in [(12,77),(19,78),(38,78),(44,77)]:
        r(stone[0],x,y,x+6,y+3)
        r(stone[2],x+1,y,x+5,y+2)
        l(stone[3],x+1,y,x+5,y)
    e(deep,23,61,37,76)
    r(deep,23,68,37,81)
    e(oak,25,63,35,74)
    r(oak,25,68,35,81)
    for x in (26,29,32,35):
        l(wood,x,67,x,80)
        l(honey,x-1,69,x-1,76)
    r(deep,25,68,35,69)
    r(deep,25,77,35,78)
    e(ink,31,71,35,75)
    e(gold,32,72,34,74)
    r(ink,21,81,39,83)
    l(stone[3],22,81,38,81)
    l(stone[1],22,82,38,82)
    # Support brackets and gallery
    for x in range(11,51,8):
        l(deep,x,55,x+(-4 if x>30 else 4),61,w=3)
        l(oak,x-1,55,x+(-5 if x>30 else 3),61)
    r(ink,7,52,54,56)
    r(wood,8,53,53,55)
    l(honey,8,53,53,53)
    for x in range(8,54,5):
        r(deep,x-1,46,x+1,52)
        l(oak,x,46,x,51)
    r(deep,7,45,54,47)
    l(honey,8,45,53,45)
    g(ink,10,27,12,20,27,6,33,6,48,20,51,27,50,29,11,29)
    g(tileDark,11,26,13,21,28,7,32,7,47,21,49,26)
    g(red,12,25,14,20,29,7,36,15,42,25)
    g(flame,12,25,14,20,29,7,29,25)
    for i in range(4):
        y=23-i*4
        x=13+i*4
        l(tileDark,x,y,60-x,y)
        l(orange,x,y-1,27,y-1)
        for dx in range(x,60-x,5):
            l(tileDark,dx,y-2,dx,y)
            p(gold if dx<30 else flame,dx+1,y-1)
    l(oak,12,27,48,27)
    p(cream,30,6)
    for x,y in [(11,77),(16,76),(44,77),(49,76)]:
        leaves(x,y,8)
    for x,y in [(9,76),(13,75),(16,78),(43,77),(48,74),(50,78)]:
        flower(x,y,pick(['#ff5376','#ffae42','#fff2db']))
    # Four radial sails with canvas panels tied to their spars
    for n in range(4):
        angle=math.radians(34+n*90)
        a,b=math.cos(angle),math.sin(angle)
        def rot(*points):
            return tuple(t for i,j in zip(points[::2],points[1::2])
                         for t in (round(30+i*a-j*b),round(31+i*b+j*a)))
        g(ink,*rot(0,-2,33,-2,33,8,8,8,7,2,0,2))
        g(wood,*rot(9,0,32,0,32,7,9,7))
        g('#fffacc',*rot(10,1,31,1,31,6,10,6))
        l(peach,*rot(9,6,31,6))
        for i in [9,15,20,26,31]:
            l(oak,*rot(i,0,i,7))
            l(wall,*rot(i-1,1,i-1,5))
        l(deep,*rot(1,0,32,0),w=3)
        l(honey,*rot(1,0,32,0))
    e(ink,24,25,36,37)
    e(wood,25,26,35,36)
    e(oak,25,26,34,34)
    e(honey,26,27,33,33)
    e(ink,27,28,33,34)
    e(gold,28,29,32,33)
    l(cream,29,30,30,30)
    finish('windmill')

if __name__ == '__main__':
    cottage()
    leafy_tree(False)
    leafy_tree(True)
    conifer()
    mill()
