# Draws the neon tubes on Neon's wall: assets/neon/tubes-pink.webp (top left) and tubes-cyan.webp (bottom right).
# Needs numpy and opencv-python-headless.
# python neon-tubes.py pink out.png      python neon-tubes.py cyan out.png
import cv2,sys,numpy as np
WHICH,OUT=sys.argv[1:3];N=720;SS=2
# each tube: color, where it crosses the top and left edges (or, for cyan, the bottom and right)
TUBES={'pink':[((255,46,170),.86,.86),((160,70,255),.74,.74)],'cyan':[((20,226,255),.88,.88),((70,110,255),.76,.76)]}[WHICH]
rgb=np.zeros((N,N,3),np.float32);al=np.zeros((N,N,1),np.float32)
for col,a,b in TUBES:
    m=np.zeros((N*SS,N*SS),np.uint8);cv2.line(m,(int(a*N*SS)+60,-60),(-60,int(b*N*SS)+60),255,int(7*SS),cv2.LINE_AA)
    m=cv2.resize(m,(N,N),interpolation=cv2.INTER_AREA).astype(np.float32)/255;g=lambda s:cv2.GaussianBlur(m,(0,0),s)
    halo=np.clip(g(5)*.75+g(16)*1.5+g(44)*2.3,0,1)*.80;core=np.clip(g(1.6)*1.5,0,1)
    white=np.clip((g(1.2)-.62)/.38,0,1);A=np.maximum(m,halo)[...,None]
    C=np.array(col,np.float32)/255;P=C*(1-.0*core[...,None]);P=P*(1-white[...,None]*.85)+white[...,None]*.85
    rgb=rgb*(1-A)+P*A;al=al+A*(1-al)
Y,X=np.mgrid[0:N,0:N]/N;fade=np.clip((1-np.maximum(X,Y))/.10,0,1)[...,None];rgb*=fade;al*=fade
if WHICH=='cyan':rgb=rgb[::-1,::-1];al=al[::-1,::-1]
o=np.concatenate([(rgb/np.maximum(al,1e-4))[...,::-1],al],-1);cv2.imwrite(OUT,(np.clip(o,0,1)*255).round().astype(np.uint8))
