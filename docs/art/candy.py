# Renders the Candy Shop artwork in assets/candy. Needs Blender as a Python module (pip install bpy), numpy and
# opencv-python-headless.
#   python candy.py lollipop out.png 540 720 160
#   python candy.py twist out.png 720 320 128
#   python candy.py shelf out.png 1800 260 128
# The helpers come from daisy-cork.py, next to this file.
import os,sys
PART=sys.argv.pop(1)
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'daisy-cork.py')).read()
exec(src[src.index('import bpy'):src.index('# --- cork')])
import numpy as np,cv2
RAINBOW=['#e8364f','#ff8a1f','#ffcb1f','#4db848','#2b9fe0','#8a52cf']
lin=lambda q:np.array(hx(q))
def fr(p,s=1.,o=4):
    r=0;a=1
    for k in range(o):r+=a*noise.noise(Vector(p)*s*(2**k)+Vector((k*7.1,3.3,1.7)));a*=.5
    return r
def sugar(name,col=None,rough=.22,sub=.12):      # glossy hard candy or icing; without a color it uses the mesh's own
    m,n,b=mat(name);L=n.links.new
    if col:b.inputs['Base Color'].default_value=(*hx(col),1)
    else:
        a=n.nodes.new('ShaderNodeVertexColor');a.layer_name='col';L(a.outputs[0],b.inputs['Base Color'])
    b.inputs['Roughness'].default_value=rough;b.inputs['Coat Weight'].default_value=.7;b.inputs['Coat Roughness'].default_value=.08
    b.inputs['Subsurface Weight'].default_value=sub;b.inputs['Subsurface Radius'].default_value=(.10,.07,.05);return m
def grid(vs,nu,nv,mat_,cols=None,keep=None):
    fs=[(i*(nv+1)+j,(i+1)*(nv+1)+j,(i+1)*(nv+1)+j+1,i*(nv+1)+j+1) for i in range(nu) for j in range(nv) if keep is None or keep[i:i+2,j:j+2].any()]
    o=mesh('g',[tuple(map(float,v)) for v in vs],fs,mat_)
    if cols is not None:
        a=o.data.color_attributes.new('col','FLOAT_COLOR','POINT');a.data.foreach_set('color',np.concatenate([cols,np.ones((len(cols),1))],1).astype(np.float32).ravel())
    return o
def lathe(prof,mat_,N=128):
    P=[Vector((*p,0)) for p in prof];Q=[]
    for i in range(len(P)-1):
        for k in range(8):Q.append(P[i].lerp(P[i+1],k/8))
    Q.append(P[-1])
    for _ in range(4):Q=[Q[0]]+[(Q[i-1]+Q[i]*2+Q[i+1])/4 for i in range(1,len(Q)-1)]+[Q[-1]]
    return grid([(q.x*math.cos(2*math.pi*u/N),q.x*math.sin(2*math.pi*u/N),q.y) for u in range(N+1) for q in Q],N,len(Q)-1,mat_)
def area(loc,size,e,col,at=(0,0,.4)):
    l=bpy.data.lights.new('a','AREA');l.size=size;l.energy=e;l.color=col;o=bpy.data.objects.new('a',l);sc.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(at)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
def stripes(p):      # 12 bands to a turn: white, red, white, orange ... with a soft join between them
    k=np.floor(p).astype(int);f=p-k;white=lin('#fff8ee');pal=np.stack([white if i%2==0 else lin(RAINBOW[i//2]) for i in range(12)])
    a=pal[k%12];b=pal[(k+1)%12];w=np.clip((f-.94)/.06,0,1)[...,None];return a*(1-w)+b*w
if PART=='lollipop':
    WU,ZC=3.0,.97;cream=sugar('cream','#fff3e2',.35,.25)
    lathe([(0,-.92),(.76,-.92),(.84,-.86),(.95,.10),(.98,.24),(.90,.36),(.6,.40),(0,.40)],cream)
    bpy.ops.mesh.primitive_cylinder_add(radius=.085,depth=1.0,location=(0,0,.75),vertices=48);bpy.context.object.data.materials.append(sugar('stick','#fffaf2',.5,.1))
    for p in bpy.context.object.data.polygons:p.use_smooth=True
    # a pillow-shaped disc, with the colors swirling out from its middle and each band slightly raised
    NR,NA=170,720;C=Vector((0,-.02,1.60));R=1.06;vs=[];ph=[]
    for side in(0,1):
        for i in range(NR+1):
            t=i/NR;r=R*math.sin(t*math.pi/2)
            for k in range(NA+1):
                a=2*math.pi*k/NA;p=12*(a/(2*math.pi)+.42*(r/R)**1.1);f=p%1
                y=.30*max(0,math.cos(t*math.pi/2))**.62+(.026*math.sin(f*math.pi)**.5*min(1,t*6)*(1-t**6))
                vs.append((C.x+r*math.cos(a),C.y-(y if side==0 else -y),C.z+r*math.sin(a)));ph.append(p)
    n_=(NR+1)*(NA+1);cols=stripes(np.array(ph));candy=sugar('candy',None,.16,.10)
    for s in(0,1):grid(vs[s*n_:(s+1)*n_],NR,NA,candy,cols[s*n_:(s+1)*n_])
elif PART=='twist':
    WU,ZC=3.6,0.;NA,NB=1500,96;vs=[];ph=[];candy=sugar('candy',None,.18,.10)
    for i in range(NA+1):
        a=math.pi*(.93+1.14*i/NA)
        for j in range(NB+1):
            b=2*math.pi*j/NB-math.pi;p=24*a/(2*math.pi)-2*b/(2*math.pi);f=p%1
            r=.150*(1+.10*(math.sin(f*math.pi)**.6-.6));q=1.09+r*math.cos(b);vs.append((q*math.cos(a),q*math.sin(a),r*math.sin(b)*1.05+.03*math.cos(a)));ph.append(p)
    grid(vs,NA,NB,candy,stripes(np.array(ph)))
elif PART=='shelf':
    X,D,T=9.86,1.12,.40;cr=.22;rng=np.random.default_rng(12)
    front=lambda x:-D/2+(cr-math.sqrt(max(0,cr*cr-max(0,abs(x)-(X/2-cr))**2)))
    # the biscuit
    m,n,b=mat('biscuit');L=n.links.new
    tc=node(n,'ShaderNodeTexCoord');t=node(n,'ShaderNodeTexNoise',Scale=7.,Detail=9.,Roughness=.75);L(tc.outputs['Object'],t.inputs['Vector'])
    r=ramp(n,[(.28,hx('#a5601c')),(.5,hx('#cf8a34')),(.72,hx('#ecb760'))]);L(t.outputs[0],r.inputs[0])
    sp=n.nodes.new('ShaderNodeSeparateXYZ');L(tc.outputs['Object'],sp.inputs[0]);g=ramp(n,[(0,hx('#a86a2c')),(.22,(1,1,1))]);mr=n.nodes.new('ShaderNodeMapRange');mr.inputs[1].default_value=-T;mr.inputs[2].default_value=0;L(sp.outputs[2],mr.inputs[0]);L(mr.outputs[0],g.inputs[0])
    mx=n.nodes.new('ShaderNodeMixRGB');mx.blend_type='MULTIPLY';mx.inputs[0].default_value=.8;L(r.outputs[0],mx.inputs[1]);L(g.outputs[0],mx.inputs[2]);L(mx.outputs[0],b.inputs['Base Color'])
    v=node(n,'ShaderNodeTexNoise',Scale=34.,Detail=6.,Roughness=.7);L(tc.outputs['Object'],v.inputs['Vector']);bp=node(n,'ShaderNodeBump',Strength=.9,Distance=.035);L(v.outputs[0],bp.inputs['Height']);L(bp.outputs[0],b.inputs['Normal']);b.inputs['Roughness'].default_value=.85
    NX=1100;prof=[(D,0),(0,0),(-.02,-.03),(-.035,-.10),(-.035,-T+.10),(-.01,-T+.03),(.05,-T),(D,-T)];pr=[]
    for i in range(len(prof)-1):
        for k in range(10):pr.append([prof[i][q]*(1-k/10)+prof[i+1][q]*k/10 for q in(0,1)])
    pr.append(prof[-1]);vs=[]
    for i in range(NX+1):
        x=(i/NX-.5)*X
        for y,z in pr:vs.append((x*(1 if z>-T+.03 else .997),front(x)+(D/2-front(x))*max(0,y)/D+min(0,y)-(.022*fr((x,z*2,1),4,4) if y<.05 and z<-.02 else 0),z))
    grid(vs,NX,len(pr)-1,m)
    ends=[(s*X/2,yy,zz) for s in(-1,1) for yy,zz in((-D/2+cr,0),(D/2,0),(D/2,-T),(-D/2+cr,-T))];mesh('e',ends,[(0,1,2,3),(4,5,6,7)],m)
    # the icing: a mask drawn flat (x across, s from the back edge over the front and down), thicker away from its edge
    S0,S1=D,.66;PXU=150;NW,NS=int(X*PXU),int((S0+S1)*PXU);xs=(np.arange(NW+1)/NW-.5)*X;hang=np.array([.115+.050*fr((x,0,0),1.1,3) for x in xs])
    drips=[(-4.42,.40,.075),(-2.23,.44,.085),(-3.4,.19,.10),(-.95,.20,.12),(1.36,.46,.09),(.35,.17,.11),(2.7,.20,.12),(4.32,.41,.08)]
    mask=np.zeros((NS+1,NW+1),np.uint8);ss=np.arange(NS+1)/PXU
    for i,x in enumerate(xs):mask[:,i]=255*(ss<S0+hang[i]+sum(.10*math.exp(-((x-c)/(w*2.4))**2) for c,l,w in drips))
    for c,l,w in drips:
        q=lambda x_,s_:(int((x_/X+.5)*NW),int(s_*PXU));cv2.rectangle(mask,q(c-w,S0),q(c+w,S0+l),255,-1);cv2.circle(mask,q(c,S0+l),int(w*1.12*PXU),255,-1)
    mask=(cv2.GaussianBlur(mask,(0,0),5)>127).astype(np.uint8)*255
    mask[:2]=0;mask[:,:2]=0;mask[:,-2:]=0
    d=cv2.distanceTransform(mask,cv2.DIST_L2,5)/PXU;R=.085;k=np.clip(d/R,0,1);h=.088*np.sqrt(1-(1-k)**2);h=cv2.GaussianBlur(h.astype(np.float32),(0,0),2.2);h[mask==0]=-.03
    def at(x,s,o):
        f=front(x);top=D/2-f;e=.07
        if s<S0-e:y=D/2-(top-e)*s/(S0-e);return(x,y,o)
        if s<S0+e:
            a=(s-S0+e)/(2*e)*math.pi/2;return(x,f+e-(e+o)*math.sin(a),-e+(e+o)*math.cos(a))
        return(x,f-o-.012,-(s-S0))
    vs=[];st=2
    ix=range(0,NW+1,st);js=range(0,NS+1,st);H_=h[::st,::st]
    for a,i in enumerate(ix):
        x=xs[i]*1.012
        for c,j in enumerate(js):vs.append(at(x,ss[j],float(H_[c,a])+.012*fr((x*1.5,ss[j]*2,0),1.6,2)*(H_[c,a]>0)))
    grid(vs,len(ix)-1,len(js)-1,sugar('icing','#fff5e2',.28,.3),keep=(H_>0).T)
    # sprinkles
    pts=[];cand=0
    mats=[sugar('s'+c,c,.2,.05) for c in RAINBOW+['#ef4f9a','#35b8b0']]
    while len(pts)<170 and cand<9000:
        cand+=1;x=rng.uniform(-X/2+.08,X/2-.08);s=rng.uniform(.06,S0+.13)
        if any((x-a)**2+(s-b_)**2<.12**2 for a,b_ in pts):continue
        i=int((x/X+.5)*NW);j=int(s*PXU)
        if h[j,i]<.075:continue
        pts.append((x,s));bpy.ops.mesh.primitive_uv_sphere_add(segments=20,ring_count=12,radius=rng.uniform(.032,.044),location=at(x*1.012,s,float(h[j,i])+.012));o=bpy.context.object;o.data.materials.append(mats[len(pts)%8])
        for p in o.data.polygons:p.use_smooth=True
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;bg=w.node_tree.nodes['Background'];bg.inputs[0].default_value=(1,.96,.90,1)
cam=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',cam);sc.collection.objects.link(co);sc.camera=co
if PART=='shelf':
    bg.inputs[1].default_value=.45
    area((-12,-4,6),4,1000,(1,.98,.94),(1,0,0));area((6,-10,1.5),7,230,(1,.93,.82),(2,0,0));area((5,4,7),8,420,(1,.97,.92),(3,0,0))
    tilt=math.radians(17);dist=33;view=10.12;cam.type='PERSP';cam.angle=2*math.atan(view/2/(dist-D/2))
    co.location=(0,-dist*math.cos(tilt),-.16+dist*math.sin(tilt));co.rotation_euler=(math.pi/2-tilt,0,0)
else:
    bg.inputs[1].default_value=.48
    area((-4.4,-3.4,4.6),1.6,330,(1,.98,.94));area((4.5,-3.,1.5),3.,45,(1,.93,.85));area((2.5,4,4),2,150,(1,.97,.92))
    tilt=math.radians(8);cam.type='ORTHO';cam.ortho_scale=WU if W>=H else WU*H/W
    co.location=(0,-10*math.cos(tilt),ZC/math.cos(tilt)+10*math.sin(tilt));co.rotation_euler=(math.pi/2-tilt,0,0)
sc.render.engine='CYCLES';sc.cycles.samples=S;sc.cycles.use_denoising=True;sc.render.film_transparent=True
sc.render.resolution_x=W;sc.render.resolution_y=H;sc.view_settings.view_transform='Standard'
sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA'
sc.render.filepath=os.path.abspath(out);bpy.ops.render.render(write_still=True)
