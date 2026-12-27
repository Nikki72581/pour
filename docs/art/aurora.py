# Draws Twilight's sky, as light on transparent so it can lie over a night or a dusk background.
#   python aurora.py aurora out.png    (900x780, the curtains of light behind the title)
#   python aurora.py stars out.png     (840x1820, stars and a crescent moon)
# Needs numpy and opencv-python-headless.
import cv2,math,sys,numpy as np
PART,OUT=sys.argv[1:3];rng=np.random.default_rng(6)
def noise1(n,step):
    g=rng.random(int(n/step)+3);t=np.arange(n)/step;i=t.astype(int);f=t-i;f=f*f*(3-2*f);return g[i]*(1-f)+g[i+1]*f
if PART=='aurora':
    W,H=900,780;G=np.zeros((H+400,W,3),np.float32);green,teal,violet=(np.array(c,np.float32)/255 for c in((84,255,190),(40,214,196),(178,92,240)))
    # each curtain: the line its foot follows, how tall it is, how bright
    def path(P,n):
        P=np.array(P,float);P=np.vstack([2*P[0]-P[1],P,2*P[-1]-P[-2]]);t=np.linspace(0,len(P)-3-1e-6,n);i=t.astype(int);u=(t-i)[:,None];a,b,c,d=P[i],P[i+1],P[i+2],P[i+3]
        return .5*(2*b+(c-a)*u+(2*a-5*b+4*c-d)*u*u+(3*b-a-3*c+d)*u**3)
    for P,tall,k in(([(-60,560),(90,470),(210,330),(330,300),(430,190),(560,150),(640,20),(700,-120)],250,1.0),([(960,300),(840,330),(720,300),(600,360),(470,350),(380,430),(250,455)],185,.62),([(-60,210),(40,190),(110,90),(230,40),(330,-90)],190,.55)):
        n=9000;p=path(P,n);r=(.35+.65*noise1(n,30))*(.45+.55*noise1(n,150))*(.6+.4*noise1(n,9));L=tall*(.65+.6*noise1(n,260))*(.8+.3*noise1(n,24));ends=np.clip(np.minimum(np.arange(n),n-1-np.arange(n))/900,0,1);hue=noise1(n,700)
        dx=np.abs(np.gradient(p[:,0]));wgt=np.clip(np.hypot(*np.gradient(p,axis=0).T),0,.4)
        for s in range(n):
            l=int(L[s]);y0=int(p[s,1])+200;x=p[s,0]
            if y0<5 or y0>=H+395:continue
            q=np.arange(l)/l;e=np.exp(-q*2.5)*(1-np.exp(-q*28))*(1-q);col=green*(1-np.clip(q*2.4,0,1))[:,None]+teal*(np.clip(q*2.4,0,1)*(1-np.clip(q*2.0-.35,0,1)))[:,None]+violet*1.7*np.clip(q*2.6-.22+.6*(hue[s]-.5),0,1)[:,None]
            ys=y0-np.arange(l);xs=(x+np.arange(l)*.16).astype(int);ok=(ys>=0)&(xs>=0)&(xs<W);G[ys[ok],xs[ok]]+=(col*e[:,None]*(r[s]*ends[s]*k*wgt[s]*.62))[ok]
    G=G[200:200+H];fine=cv2.GaussianBlur(G,(0,0),sigmaX=2.2,sigmaY=5);wide=cv2.GaussianBlur(G,(0,0),30);G=fine*.95+wide*.75
    Y=np.mgrid[0:H,0:W][0]/H;G*=np.clip((1-Y)/.25,0,1)[...,None];G=1-np.exp(-G*1.9)
    A=G.max(-1,keepdims=True);C=G/np.maximum(A,1e-4)
else:
    W,H=840,1820;SS=2;I=np.zeros((H*SS,W*SS),np.float32)
    for _ in range(330):
        x,y=rng.uniform(0,W),H*rng.uniform(0,1)**1.35*.84;m=rng.random()**5;r=.55+1.15*m
        cv2.circle(I,(int(x*SS*16),int(y*SS*16)),int(r*SS*16),float(.30+.70*m),-1,cv2.LINE_AA,4)
    I=cv2.resize(I,(W,H),interpolation=cv2.INTER_AREA);A=np.clip(I+cv2.GaussianBlur(I,(0,0),3)*1.2,0,1)
    u=np.mgrid[0:H,0:W].astype(np.float32);mx,my,R=762,247,21;d=np.hypot(u[1]-mx,u[0]-my);e=np.hypot(u[1]-mx+9.5,u[0]-my+5.5)
    moon=np.clip(R-d+.5,0,1)*np.clip(e-R*.93+.5,0,1);glow=np.exp(-(d/30)**2)*.16;hide=d<R+12;A=np.where(hide,0,A);A=np.maximum(A,np.maximum(moon,glow*(1-moon)))[...,None]
    C=np.ones((H,W,3),np.float32);C=np.where((d<90)[...,None],np.array([1,.955,.86],np.float32),C)
o=np.concatenate([C[...,::-1],A],-1);cv2.imwrite(OUT,(np.clip(o,0,1)*255).round().astype(np.uint8))
