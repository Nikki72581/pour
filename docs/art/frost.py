# Draws the ice ferns on Winter Frost's glass and the snowflakes on its wall. White on transparent, so they
# work in light and dark. Needs numpy and opencv-python-headless.
#   python frost.py shoulder out.png    (720x300, laid over the bottle's shoulder)
#   python frost.py foot out.png        (720x330, laid over the bottle's foot)
#   python frost.py flakes out.png      (840x1820, behind the board)
import cv2,math,sys,random,numpy as np
PART,OUT=sys.argv[1:3];W,H={'shoulder':(720,300),'foot':(720,330),'flakes':(840,1820)}[PART];SS=3
img=np.zeros((H*SS,W*SS),np.uint8);R=random.Random(5)
def line(a,b,w,v=255):cv2.line(img,tuple(int(q*SS*16) for q in a),tuple(int(q*SS*16) for q in b),int(v),max(1,round(w*SS)),cv2.LINE_AA,4)
def fern(x,y,a,l,w,depth=0,bend=0.):
    # a spine with side needles at about 60 degrees, each a smaller fern, getting shorter towards the tip
    n=max(3,int(l/(10,8,7)[depth]));step=l/n;side=R.choice((-1,1))
    for i in range(n):
        t=i/n;nx,ny=x+math.cos(a)*step,y+math.sin(a)*step;line((x,y),(nx,ny),w*(1-.6*t),(250,205,150)[depth]*(1-.25*t))
        if depth<2 and t>.10:
            for s in((-1,1) if depth==0 else (side,-side)):
                q=l*(.40 if depth==0 else .34)*(1-t)**.7*R.uniform(.5,1.2)
                if q>5:fern(nx,ny,a+s*math.radians(R.uniform(44,60)),q,w*.62,depth+1,-s*.02)
        x,y=nx,ny;a+=bend+R.uniform(-.045,.045)
D=math.radians
if PART=='shoulder':
    for s in(-1,1):
        cx=W/2+s*W*.27;cy=H*.22
        for a,l in((6,150),(40,150),(72,215),(100,190),(132,170),(166,120),(-36,64),(-145,60)):
            fern(cx,cy,D(a if s<0 else 180-a),l*R.uniform(.92,1.08),1.7)
elif PART=='foot':
    for i in range(24):
        u=(i+.5)/24*2-1+R.uniform(-.04,.04);x=W/2+u*W*.455;y=H*(.86-.24*abs(u)**2.6)
        tall=(.30+.70*abs(u)**1.5)*R.uniform(.65,1.2)*165
        fern(x,y,D(-90-u*22+R.uniform(-48,48)),tall,1.7)
    for i in range(1500):          # frozen grains along the very bottom
        u=R.uniform(-1,1);x=W/2+u*W*.47;y=H*(.90-.24*abs(u)**2.6)-abs(R.gauss(0,1))*(8+24*abs(u)**2);r=R.uniform(.5,1.7)
        cv2.circle(img,(int(x*SS),int(y*SS)),int(r*SS),R.randint(120,250),-1,cv2.LINE_AA)
else:
    spots=[]
    while len(spots)<34:
        x,y=R.uniform(.02,.98),R.uniform(.01,.99);e=abs(x*2-1)**5 if .13<y<.84 else 0 if .30<x<.70 or .85<y<.97 and .1<x<.9 else .4*abs(x*2-1)**3
        if R.random()<e and all((x-p)**2+((y-q)*2)**2>.007 for p,q in spots):spots.append((x,y))
    for i,(x,y) in enumerate(spots):
        x*=W;y*=H
        if i%3==0:cv2.circle(img,(int(x*SS),int(y*SS)),int(R.uniform(1.6,3)*SS),R.randint(120,200),-1,cv2.LINE_AA);continue
        r=R.uniform(6,13);v=R.randint(100,185);t=R.uniform(0,60)
        for k in range(6):
            a=D(60*k+t);c,s_=math.cos(a),math.sin(a);line((x,y),(x+c*r,y+s_*r),1.7,v)
            for m in(-1,1):
                b=a+m*D(55);line((x+c*r*.52,y+s_*r*.52),(x+c*r*.52+math.cos(b)*r*.36,y+s_*r*.52+math.sin(b)*r*.36),1.4,v)
m=cv2.resize(img,(W,H),interpolation=cv2.INTER_AREA).astype(np.float32)/255
if PART!='flakes':m=np.clip(m*1.0+cv2.GaussianBlur(m,(0,0),2)*.30+cv2.GaussianBlur(m,(0,0),12)*.30,0,1)
else:m=np.clip(m+cv2.GaussianBlur(m,(0,0),4)*.35,0,1)
o=np.full((H,W,4),255,np.uint8);o[...,3]=(m*255).astype(np.uint8);cv2.imwrite(OUT,o)
