"""Draw the static layers at their native pixel resolutions."""
from PIL import Image,ImageDraw
from random import randint as R, choice as C,seed,random
from math import pi,sin,cos,sqrt
from pathlib import Path
out=Path('public/art')
out.mkdir(exist_ok=True,parents=True)
seed(734)
def canvas(w,h):
 global im,d
 im=Image.new('RGBA',(w,h))
 d=ImageDraw.Draw(im)
def p(x,y,c):d.point((x,y),c)
def rect(x,y,w,h,c):d.rectangle((x,y,x+w-1,y+h-1),c)
def dot(x,y,r,h,c):d.ellipse((x-r,y-h,x+r,y+h),c)
def line(pts,c,w=1):d.line(pts,c,w)
def poly(pts,c):d.polygon(pts,c)
def save(name):im.save(out/(name+'.png'),optimize=True)
def cloud(x,y,s,tones):
 parts=[(-42,2,16),(-28,-5,18),(-12,-10,20),(5,-14,24),(23,-4,15),(38,0,12),(50,3,9),(-53,5,7)]
 parts=[(x+int((a+R(-3,3))*s),y+int((b+R(-3,3))*s),int((r+R(0,4))*s)) for a,b,r in parts]
 for j,c in enumerate(tones):
  for a,b,r in parts:
   dr=int(r*(1-j*.105))
   dot(a-int(j*s*1.6),b-int(s*(j*4-6)),dr,int(dr*.82),c)
 for i in range(int(40*s)):
  a,b,r=C(parts)
  dot(a+R(-r,r),b-R(0,r//2),R(2,6),R(1,3),C(tones[-2:]))
 for i in range(18):
  rect(x+int(R(-73,61)*s),y+int(R(1,17)*s),int(R(4,19)*s),R(1,2),C(tones[:3]))
canvas(720,400)
for y in range(400):
 a,b,t=((91,179,246),(163,228,255),min(1,y/174)) if y<175 else ((163,228,255),(255,245,215),min(1,(y-175)/151))
 rect(0,y,720,1,tuple(round(l*(1-t)+r*t) for l,r in zip(a,b)))
for i in range(44):
 a,b=R(0,730),R(16,212); rect(a,b,R(2,15),1,C(['#ffffff35','#ffffff18']) if False else tuple(min(255,n+12) for n in im.getpixel((a%720,b))[:3]))
far=['#b0e6fa','#c6edff','#dff6ff','#edfaff']
for x in range(-20,810,49):cloud(x,R(189,251),R(4,13)/10,far)
for x,y,s in [(40,85,1.09),(120,94,.63),(292,52,.46),(683,61,1.24),(581,88,.51),(471,29,.37),(686,165,.8),(22,149,.51)]:
 cloud(x,y,s,['#9edcfa','#b7e8ff','#d9f6ff','#fffef5'])
for x in range(-15,820,64):cloud(x,R(287,333),R(14,28)/10,['#a3d7fa','#bee6ff','#e8faff','#fffef4'])
for x in range(-15,820,64):cloud(x,R(375,423),R(17,31)/10,['#86beee','#b6ddfe','#d9f2ff','#f7ffff'])
save('sky')
canvas(400,260)
# scalloped boundaries of a grassy floating island
bounds=[]
for x in range(22,379):
 u=(x-200)/179
 h=(1-abs(u)**2.38)**.52
 back=int(123-h*60+sin(x/8)*2+cos(x/27)*4)
 front=int(123+63*h+sin(x/9)*2.2+cos(x/17)*2.2+sin(x/3)*.6)
 base=int(front+h*(41+sin(x/14)*7+sin(x/5)*4+sin(x/2)*2)+R(-1,1)+3)
 bounds.append((back,front,base))
for x,(a,b,c) in enumerate(bounds,22):
 rect(x,b-3,1,c-b+5,'#413958')
# chunky crystalline cliff planes
for i in range(3):
 for x in range(24,376,2):
  if random()>.28:continue
  a,b,c=bounds[x-22];w=R(3,11);y=b+R(-4,6)
  bottom=min(c-1,y+R(9,48)-i*5)
  if i==0:bottom=c-1
  k=C([['#694759','#986052','#bb7752'],['#654452','#865353','#a9624e'],['#704756','#aa6150','#d18a58'],['#573d57','#704859','#91615b']])
  for xx in range(-w,w+1):
   if x+xx<23 or x+xx>377:continue
   _,f,m=bounds[x+xx-22]
   end=min(bottom-int((abs(xx)/w)**3*8),m-2)
   if end>f:rect(x+xx,f,1,end-f,k[0 if xx>w//3 else 1 if xx>-w//2 else 2])
  if bottom>y:line([(x-w//2,y),(x+2,y+1),(x+w-2,y+3)],k[2])
for x,(a,b,c) in enumerate(bounds,22):
 if x%2==0:
  for z in range((c-b)//8):
   rect(x,R(b,c-3),R(1,3),R(1,2),C(['#5b4258','#855458','#b27861']))
 # earth and turf
 t=int(6+sin(x*.34)*1.6+sin(x/11)*2+R(0,2))
 rect(x,a-2,1,b-a+t+6,'#353950')
 rect(x,a-1,1,b-a+t+4,'#a25940')
 rect(x,b+t-2,1,3,'#efab5f')
 rect(x,a-1,1,b-a+t+1,'#266359')
 rect(x,a-1,1,b-a+t-1,'#439849')
 rect(x,a,1,b-a+int(t*.59),'#73bd40')
 rect(x,a+1,1,b-a+1,'#addf4c')
 rect(x,b,1,2,'#dcf775')
for i in range(2100):
 x=R(26,373);a,b,c=bounds[x-22]
 y=R(a,b-1)
 dot(x,y,R(1,5),R(0,1),C(['#9fd643','#b9e454','#a0d747','#c4ea56','#afdd4a']))
def grass(x,y):
 line([(x-2,y-2),(x,y),(x+2,y-3)],'#5eae3f')
 p(x,y-1,'#89c240');p(x-2,y-3,'#f2fa82')
def plant(x,y):
 dot(x,y,4,1,'#75b844')
 line([(x-2,y-3),(x,y),(x+2,y-2)],'#338446')
 for i in range(3):
  a,b=x+R(-4,4),y-R(2,5)
  c=C(['#fffdee','#ffef68','#ff8860','#fffef8','#ffa7ca'])
  rect(a-1,b,3,1,c);rect(a,b-1,1,3,c);p(a,b,'#ec943c')
for i in range(270):
 x=R(29,371);a,b,c=bounds[x-22];y=R(a,b)
 grass(x,y)
for x in range(30,376,3):
 if random()<.29:
  a,b,c=bounds[x-22]
  for t in range(R(4,23)):
   xx=x+int(sin(t*.5)*1.5);yy=b+3+t
   rect(xx,yy,2,1,'#285348')
   if t%3==0:
    dot(xx+C([-1,1]),yy,R(1,2),1,C(['#439643','#51923d','#6db841']))
    p(xx-1,yy,'#9ec842')
for i in range(64):
 x=R(32,368);a,b,c=bounds[x-22];plant(x,R(a,b-2))
# paths
paths=[[(168,103),(176,130),(168,144),(141,158),(144,168),(165,177),(167,182)],[(67,126),(90,135),(139,133),(183,142),(214,143),(238,134),(258,134),(320,136),(340,127)]]
for width,c in [(17,'#d5cb55'),(14,'#e5b757'),(12,'#f4ce75'),(9,'#ffdb89')]:
 for path in paths:
  line(path,c,width)
  for x,y in path:dot(x,y,width//2+2,width//2,c)
for _ in range(680):
 x,y=R(60,341),R(117,182)
 if im.getpixel((x,y))[0]>218 and im.getpixel((x,y))[1]<229:
  rect(x,y,R(1,3),R(1,2),C(['#efbd69','#edb361','#ffe499','#ffdf91']))
for x,y in [(173,121),(176,126),(173,131),(175,137),(165,146),(157,150),(149,154)]:
 dot(x,y,5,2,'#ca9262');dot(x,y-1,5,2,'#fff3b6');dot(x,y-1,4,1,'#ecce8d')
# blue pond, stream and waterfall
pond=[(259,100),(276,95),(302,93),(322,101),(327,112),(320,121),(304,125),(295,132),(297,151),(301,163),(294,176),(268,179),(260,169),(268,153),(264,132),(248,125),(242,117),(244,107)]
for width,col in [(8,'#97c646'),(5,'#518653'),(3,'#a87842'),(1,'#edbc65')]:
 line(pond+[pond[0]],col,width)
poly(pond,'#32bce1')
for w,col in [(6,'#83f5ee'),(3,'#47dbec')]:line(pond+[pond[0]],col,w)
for _ in range(135):
 x,y=R(244,326),R(95,176)
 if im.getpixel((x,y))[:2]==(50,188):rect(x,y,R(2,6),1,C(['#9cfafa','#50dce8','#35c8ef','#2baee5']))
for x,y in [(254,113),(260,116),(310,103),(304,107),(292,157)]:
 dot(x,y,4,2,'#12899e');dot(x,y-1,4,2,'#87ce4a');p(x+2,y-1,'#388c65')
 if x%4==0:dot(x,y-3,2,1,'#ffa9c4');p(x,y-3,'#fff48a')
for x in range(265,299):
 top=int(171+2*sin(x/7))
 length=R(64,78)
 rect(x,top,1,length,C(['#64e4ff','#4ab7f2','#3dc8f2','#6ae6ff','#91faff']))
 rect(x,top-1,1,R(2,8),'#caffff')
 if x%5<2:rect(x,top+R(3,15),1,R(10,25),'#acf7ff')
for x in range(262,302,2):dot(x,R(169,173),R(1,3),1,'#fcffff')
for y in range(208,250):
 for x in range(263,302):
  r,g,b,a=im.getpixel((x,y))
  if b>225:im.putpixel((x,y),(r,g,b,int(a*max(0,1-(y-208)/39))))
# cloud spray at the end of the fall
for i in range(47):
 x,y=R(254,313),R(217,242)
 if abs(x-281)<(y-208)*1.45:dot(x,y,R(3,9),R(1,5),C([(234,251,255,168),(255,255,255,203),(209,245,255,174)]))
# bridge
for x in range(253,310,5):
 y=130-int(sin((x-253)*pi/57)*5)
 rect(x,y,6,18,'#673e3d');rect(x,y,5,15,'#bb6b3a');rect(x,y,4,14,'#f8b45d');rect(x,y,4,2,'#ffdf8c')
 rect(x+1,y+R(3,6),1,R(2,6),'#cd8246')
def fence(x,y,n,gap=11):
 for yy in [y-8,y-4]:
  rect(x,yy,n*gap,4,'#76453a');rect(x,yy,n*gap,2,'#d98540');rect(x,yy,n*gap,1,'#ffce7b')
 for xx in range(x,x+n*gap+1,gap):
  rect(xx-2,y-10,5,12,'#78453d');rect(xx-1,y-10,3,11,'#c57943');rect(xx-1,y-10,1,10,'#ffe29c')
  rect(xx-2,y-10,5,2,'#ffd288');rect(xx-1,y-11,3,1,'#fff6b2')
fence(257,129,4,12);fence(257,147,4,12);fence(83,121,4);fence(70,151,3);fence(200,111,3)
for x,y in [(110,151),(204,165),(250,155),(59,133),(99,161),(122,125),(238,123),(327,136),(243,160),(197,160),(186,163),(129,175),(308,156)]:plant(x,y)
# bushes and small stones
for x,y in [(50,133),(74,134),(84,115),(124,118),(145,120),(216,115),(223,110),(238,102),(337,121),(355,129),(324,157),(89,152),(60,143),(215,170),(220,170),(304,161)]:
 for _ in range(7):
  xx=x+R(-7,7);yy=y+R(-3,3)
  for z,col in enumerate(['#366853','#51963d','#7bc344','#b5dd49']):
   dot(xx,yy-z*2,5-z//2,4-z//2,col)
  p(xx,yy-6,'#f9fb96')
for x,y in [(42,133),(116,157),(267,104),(101,124),(233,153),(299,120),(332,146),(228,116),(254,164),(195,173),(79,140)]:
 for dx in [0,6]:
  w=R(2,4)
  dot(x+dx,y,w+1,2,'#7b9e4f');dot(x+dx,y-1,w,2,'#787685');dot(x+dx-1,y-2,w-1,2,'#bcaea0');rect(x+dx-2,y-4,3,1,'#fff4d4')
save('terrain')
