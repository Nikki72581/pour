# Renders the Neon artwork in assets/neon. Needs Blender as a Python module (pip install bpy), numpy and
# opencv-python-headless.
#   python neon.py orb out.png 540 576 160
#   python neon.py shelf out.png 1800 330 128
# The helpers come from daisy-cork.py, next to this file. The glow in the air is added to the finished render.
import os,sys
PART=sys.argv.pop(1)
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'daisy-cork.py')).read()
exec(src[src.index('import bpy'):src.index('# --- cork')])
import numpy as np,cv2
def graphite(rough=.34,col='#2a2d38',metal=.55):
    m,n,b=mat('graphite');L=n.links.new;b.inputs['Base Color'].default_value=(*hx(col),1);b.inputs['Metallic'].default_value=metal;b.inputs['Roughness'].default_value=rough
    tc=node(n,'ShaderNodeTexCoord');t=node(n,'ShaderNodeTexNoise',Scale=90.,Detail=3.);L(tc.outputs['Object'],t.inputs['Vector']);bp=node(n,'ShaderNodeBump',Strength=.05,Distance=.01);L(t.outputs[0],bp.inputs['Height']);L(bp.outputs[0],b.inputs['Normal'])
    b.inputs['Coat Weight'].default_value=.35;b.inputs['Coat Roughness'].default_value=.12;return m
def area(loc,size,e,col,at=(0,0,.4)):
    l=bpy.data.lights.new('a','AREA');l.size=size;l.energy=e;l.color=col;o=bpy.data.objects.new('a',l);sc.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(at)-Vector(loc)).to_track_quat('-Z','Y').to_euler();return o
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;bg=w.node_tree.nodes['Background'];bg.inputs[0].default_value=(.62,.74,1,1)
cam=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',cam);sc.collection.objects.link(co);sc.camera=co
STOPS=[(0,'#ff2fb0'),(.20,'#e83cf0'),(.42,'#8a44ff'),(.62,'#2f6bff'),(.82,'#12c4f5'),(1,'#18ecff')]
if PART=='orb':
    g=graphite();N=128
    def lathe(prof):
        P=[]
        for i,(r,z) in enumerate(prof[:-1]):
            for k in range(6):P.append((r+(prof[i+1][0]-r)*k/6,z+(prof[i+1][1]-z)*k/6))
        P.append(prof[-1]);vs=[(r*math.cos(2*math.pi*k/N),r*math.sin(2*math.pi*k/N),z) for r,z in P for k in range(N)]
        mesh('l',vs,[(i*N+k,i*N+(k+1)%N,(i+1)*N+(k+1)%N,(i+1)*N+k) for i in range(len(P)-1) for k in range(N)],g)
    lathe([(0,-.98),(.78,-.98),(.84,-.93),(.93,.06),(1.14,.06),(1.19,.09),(1.21,.14),(1.21,.30),(1.18,.35),(1.12,.375),(.80,.375),(.79,.40),(.79,.51),(.76,.56),(.70,.58),(.42,.58),(.38,.55),(0,.55)])
    m,n,b=mat('orb');L=n.links.new
    lw=n.nodes.new('ShaderNodeLayerWeight');lw.inputs[0].default_value=.45;tc=node(n,'ShaderNodeTexCoord');sp=n.nodes.new('ShaderNodeSeparateXYZ');L(tc.outputs['Object'],sp.inputs[0])
    mr=n.nodes.new('ShaderNodeMapRange');mr.inputs[1].default_value=-.56;mr.inputs[2].default_value=.56;L(sp.outputs[2],mr.inputs[0])
    r=ramp(n,[(0,hx('#7df7f4')),(.30,hx('#1fd0dc')),(.62,hx('#087f9a')),(1,hx('#1aa6bf'))]);L(mr.outputs[0],r.inputs[0])
    e=ramp(n,[(.0,(0,0,0)),(.62,(.02,.05,.06)),(.86,(.75,1,1))]);L(lw.outputs['Facing'],e.inputs[0]);ad=n.nodes.new('ShaderNodeMixRGB');ad.blend_type='SCREEN';ad.inputs[0].default_value=1;L(r.outputs[0],ad.inputs[1]);L(e.outputs[0],ad.inputs[2])
    b.inputs['Base Color'].default_value=(*hx('#0a7f92'),1);L(ad.outputs[0],b.inputs['Emission Color']);b.inputs['Emission Strength'].default_value=1.05;b.inputs['Roughness'].default_value=.05;b.inputs['Coat Weight'].default_value=1;b.inputs['Coat Roughness'].default_value=.02
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96,ring_count=64,radius=.56,location=(0,0,1.06));o=bpy.context.object;o.data.materials.append(m)
    for p in o.data.polygons:p.use_smooth=True
    bg.inputs[1].default_value=.35
    area((-4.4,-3.4,4.6),1.4,330,(.92,.97,1));area((4.8,-2.6,2.2),2.2,190,(.30,.80,1));area((2.5,4,4),2,200,(.6,.7,1));area((0,-.9,1.1),.5,5,(.2,.95,1),(0,-.3,.4))
    WU,ZC=3.0,.48;tilt=math.radians(9);cam.type='ORTHO';cam.ortho_scale=WU if W>=H else WU*H/W
    co.location=(0,-10*math.cos(tilt),ZC/math.cos(tilt)+10*math.sin(tilt));co.rotation_euler=(math.pi/2-tilt,0,0)
else:
    X,D,T=9.8,1.16,.34;cr=.20;ring=[]
    for cx,cy,a0 in((X/2-cr,D/2-cr,0),(-X/2+cr,D/2-cr,90),(-X/2+cr,-D/2+cr,180),(X/2-cr,-D/2+cr,270)):
        for k in range(13):t=math.radians(a0+90*k/12);ring.append((cx+cr*math.cos(t),cy+cr*math.sin(t),math.cos(t),math.sin(t)))
    # a thin bevel, and a groove along the front that holds the light
    lv=[(-.022,0),(-.007,-.006),(0,-.022),(0,-.125),(-.012,-.135),(-.05,-.14),(-.05,-.205),(-.012,-.21),(0,-.22),(0,-T+.03),(-.03,-T)];N=len(ring)
    vs=[(x+nx*o_,y+ny*o_,z) for o_,z in lv for x,y,nx,ny in ring]
    fs=[(i*N+k,(i+1)*N+k,(i+1)*N+(k+1)%N,i*N+(k+1)%N) for i in range(len(lv)-1) for k in range(N)]+[tuple(range(N))]
    o=mesh('slab',vs,fs,graphite(.30,'#262a36',.6),False)
    m,n,b=mat('light');L=n.links.new;tc=node(n,'ShaderNodeTexCoord');sp=n.nodes.new('ShaderNodeSeparateXYZ');L(tc.outputs['Object'],sp.inputs[0])
    mr=n.nodes.new('ShaderNodeMapRange');mr.inputs[1].default_value=-X/2;mr.inputs[2].default_value=X/2;L(sp.outputs[0],mr.inputs[0]);r=ramp(n,[(p,hx(c)) for p,c in STOPS]);L(mr.outputs[0],r.inputs[0])
    b.inputs['Base Color'].default_value=(0,0,0,1);L(r.outputs[0],b.inputs['Emission Color']);b.inputs['Emission Strength'].default_value=3.2
    c=bpy.data.curves.new('v','CURVE');c.dimensions='3D';c.bevel_depth=.030;c.bevel_resolution=6;c.use_fill_caps=True;s=c.splines.new('POLY');s.points.add(200)
    for i,p in enumerate(s.points):p.co=((i/200-.5)*(X-.42),-D/2+.022,-.172,1)
    o=bpy.data.objects.new('v',c);sc.collection.objects.link(o);c.materials.append(m)
    bg.inputs[1].default_value=.30
    area((-7,3,5),5,420,(.80,.72,1),(-1.5,0,0));area((6,3.5,5),5,420,(.45,.85,1),(2,0,0));area((0,-9,5),7,240,(.75,.85,1))
    tilt=math.radians(17);dist=33;view=10.12;cam.type='PERSP';cam.angle=2*math.atan(view/2/(dist-D/2))
    co.location=(0,-dist*math.cos(tilt),-.16+dist*math.sin(tilt));co.rotation_euler=(math.pi/2-tilt,0,0)
sc.render.engine='CYCLES';sc.cycles.samples=S;sc.cycles.use_denoising=True;sc.render.film_transparent=True
sc.render.resolution_x=W;sc.render.resolution_y=H;sc.view_settings.view_transform='Standard'
sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA'
sc.render.filepath=os.path.abspath(out);bpy.ops.render.render(write_still=True)
# --- the glow: the bright parts blurred, over the object as light and around it as a colored haze
im=cv2.imread(out,cv2.IMREAD_UNCHANGED).astype(np.float32)/255;a=im[...,3:];rgb=im[...,:3]*a;Y,Xx=np.mgrid[0:H,0:W].astype(np.float32)
if PART=='orb':
    u=W/3.0;cy=H/2-(1.06-.48)*u*math.cos(tilt);src_=(np.hypot(Xx-W/2,Y-cy)<.57*u).astype(np.float32);col=np.zeros((H,W,3),np.float32)+np.array([.93,.85,.12],np.float32);sig=[(.12*u,.55),(.34*u,1.5)]
else:
    lit=(rgb.max(-1)>.80)&(rgb.max(-1)-rgb.min(-1)>.35);rows=np.where(lit.mean(1)>.3)[0];y0,y1=rows[0],rows[-1];src_=np.zeros((H,W),np.float32);src_[y0:y1+1,int(W*.035):int(W*.965)]=1
    f=np.linspace(-.02,1.02,W);C=np.array([[int(c[k:k+2],16)/255 for k in(5,3,1)] for _,c in STOPS]);col=np.stack([np.interp(f,[p for p,_ in STOPS],C[:,k]) for k in range(3)],-1)[None].repeat(H,0).astype(np.float32);sig=[(6,1.3),(20,3.6),(48,7.)]
    core=np.exp(-((Y-(y0+y1)/2)/((y1-y0)*.26+.6))**2)[...,None]*src_[...,None];rgb=rgb*(1-core*.75)+core*.75*a
haze=sum(cv2.GaussianBlur(src_,(0,0),s_)*k for s_,k in sig);haze=np.clip(haze,0,.92)[...,None]
rgb=1-(1-rgb)*(1-haze*col*.55*(a>.5)) if PART!='orb' else rgb
A=a+(1-a)*haze*(.80 if PART=='orb' else .76);P=rgb+(1-a)*haze*(.80 if PART=='orb' else .76)*col
edge=np.minimum(np.minimum(Xx,W-1-Xx),np.minimum(Y,H-1-Y))[...,None];fade=np.clip(edge/26,0,1);A=np.maximum(a,A*fade);P=np.where(a>.5,P,P*fade)
o_=np.concatenate([P/np.maximum(A,1e-4),A],-1);cv2.imwrite(out,(np.clip(o_,0,1)*255).round().astype(np.uint8))
