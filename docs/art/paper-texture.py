# Makes assets/classic/paper.webp: a square of handmade paper that repeats without a seam. It is only light and
# shade (white and black, mostly transparent), so style.css can lay it over any color. Needs numpy and opencv-python-headless.
# python paper-texture.py out.png
import cv2,sys,math,numpy as np
N=320;rng=np.random.default_rng(4)
def band(lo,hi,sx=1.,sy=1.):      # noise that wraps around, between two sizes in pixels
    f=np.fft.fft2(rng.normal(size=(N,N)));fy=np.fft.fftfreq(N)[:,None]*sy;fx=np.fft.fftfreq(N)[None]*sx;r=np.hypot(fx,fy)
    k=np.exp(-(r*lo)**2)*(1-np.exp(-(r*hi)**2));g=np.fft.ifft2(f*k).real;return g/g.std()
h=.5*band(4,14,.75,1.35)+.55*band(8,40,.7,1.4)+0*band(1.5,5)+.35*band(40,170)
fib=np.zeros((N*3,N*3),np.float32)                              # a few pressed fibres
for _ in range(46):
    x,y=rng.uniform(0,N,2);a=rng.normal(0,.7);l=rng.uniform(10,34);c=rng.normal(0,.03);p=[]
    for t in np.linspace(0,1,14):p.append((x,y));x+=math.cos(a)*l/14;y+=math.sin(a)*l/14;a+=c*3
    for ox in range(3):
        for oy in range(3):cv2.polylines(fib,[np.round((np.array(p)+[ox*N,oy*N])*16).astype(np.int32)],False,float(rng.uniform(.4,1)) if 0 else .8,1,cv2.LINE_AA,4)
h+=cv2.GaussianBlur(fib,(0,0),.7)[N:2*N,N:2*N]*.9
light=(np.roll(h,1,1)-np.roll(h,-1,1))*-.55+(np.roll(h,1,0)-np.roll(h,-1,0))*-.75      # lit from the upper left
light=light/light.std()*.8+.30*band(24,110);light=np.clip(light,-2.6,2.6)
o=np.zeros((N,N,4),np.uint8);o[...,:3]=np.where(light>0,255,0)[...,None];o[...,3]=np.clip(np.round(np.abs(light)*7),0,255);cv2.imwrite(sys.argv[1],o)
