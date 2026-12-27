# Renders the Twilight artwork in assets/twilight. Needs Blender as a Python module (pip install bpy) and numpy.
#   python twilight.py shelf out.png 1800 200 128
#   python twilight.py night out.png 1000 560 96      (the dunes in moonlight; "dusk" is the same place earlier)
# The sky comes from aurora.py. The helpers come from daisy-cork.py, next to this file.
import os,sys
PART=sys.argv.pop(1)
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'daisy-cork.py')).read()
exec(src[src.index('import bpy'):src.index('# --- cork')])
import numpy as np
def fr(p,s=1.,o=4):
    r=0;a=1
    for k in range(o):r+=a*noise.noise(Vector(p)*s*(2**k)+Vector((k*7.1,3.3,1.7)));a*=.5
    return r
def area(loc,size,e,col,at=(0,0,.4)):
    l=bpy.data.lights.new('a','AREA');l.size=size;l.energy=e;l.color=col;o=bpy.data.objects.new('a',l);sc.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(at)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;bg=w.node_tree.nodes['Background']
cam=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',cam);sc.collection.objects.link(co);sc.camera=co
if PART=='shelf':
    # satin stone: smooth, faintly mottled, every edge rounded over
    X,D,T=9.86,1.14,.36;cr=.24;m,n,b=mat('stone');L=n.links.new
    tc=node(n,'ShaderNodeTexCoord');t=node(n,'ShaderNodeTexNoise',Scale=2.2,Detail=8.,Roughness=.62);L(tc.outputs['Object'],t.inputs['Vector'])
    r=ramp(n,[(.3,hx('#d5d2dd')),(.5,hx('#dcd9e3')),(.7,hx('#e3e0e8'))]);L(t.outputs[0],r.inputs[0]);L(r.outputs[0],b.inputs['Base Color'])
    b.inputs['Roughness'].default_value=.38;b.inputs['Coat Weight'].default_value=.25;b.inputs['Coat Roughness'].default_value=.2;b.inputs['Subsurface Weight'].default_value=.12;b.inputs['Subsurface Radius'].default_value=(.06,.06,.07)
    ring=[]
    for cx,cy,a0 in((X/2-cr,D/2-cr,0),(-X/2+cr,D/2-cr,90),(-X/2+cr,-D/2+cr,180),(X/2-cr,-D/2+cr,270)):
        for k in range(17):q=math.radians(a0+90*k/16);ring.append((cx+cr*math.cos(q),cy+cr*math.sin(q),math.cos(q),math.sin(q)))
    R=.075;lv=[(-R+R*math.sin(math.pi/2*k/8),-R+R*math.cos(math.pi/2*k/8)) for k in range(9)]+[(-R+R*math.cos(math.pi/2*k/8),-T+R-R*math.sin(math.pi/2*k/8)) for k in range(9)];N=len(ring)
    vs=[(x+nx*o_,y+ny*o_,z) for o_,z in lv for x,y,nx,ny in ring]
    fs=[(i*N+k,(i+1)*N+k,(i+1)*N+(k+1)%N,i*N+(k+1)%N) for i in range(len(lv)-1) for k in range(N)]+[tuple(range(N))]
    o=mesh('slab',vs,fs,m);o.data.polygons[-1].use_smooth=False
    bg.inputs[0].default_value=(.90,.92,1,1);bg.inputs[1].default_value=.5
    area((-12,-4,6),4,900,(.94,1,.98),(1,0,0));area((6,-10,1.5),7,170,(1,.86,.80),(2,0,0));area((5,4,7),8,420,(.94,.92,1),(3,0,0))
    tilt=math.radians(17);dist=33;view=10.12;cam.type='PERSP';cam.angle=2*math.atan(view/2/(dist-D/2))
    co.location=(0,-dist*math.cos(tilt),-.12+dist*math.sin(tilt));co.rotation_euler=(math.pi/2-tilt,0,0)
else:
    NIGHT=PART=='night'
    SAND,HAZE=(('#8492c8','#2b3164') if NIGHT else ('#eccbb9','#cbbfd9'))
    def ground(name,col,ripple):
        m,n,b=mat(name);L=n.links.new;tc=node(n,'ShaderNodeTexCoord')
        t=node(n,'ShaderNodeTexNoise',Scale=.35,Detail=5.);L(tc.outputs['Object'],t.inputs['Vector'])
        c=n.nodes.new('ShaderNodeMixRGB');c.blend_type='MULTIPLY';c.inputs[1].default_value=(*hx(col),1);rr=ramp(n,[(.3,(.80,.80,.84)),(.7,(1,1,1))]);L(t.outputs[0],rr.inputs[0]);c.inputs[0].default_value=1;L(rr.outputs[0],c.inputs[2])
        L(c.outputs[0],b.inputs['Base Color']);b.inputs['Roughness'].default_value=.9
        if ripple:
            wv=node(n,'ShaderNodeTexWave',Scale=1.7,Distortion=3.2,Detail=2.);wv.inputs['Detail Scale'].default_value=.6;mp=n.nodes.new('ShaderNodeMapping');mp.inputs['Rotation'].default_value=(0,0,1.15);L(tc.outputs['Object'],mp.inputs[0]);L(mp.outputs[0],wv.inputs['Vector'])
            bp=node(n,'ShaderNodeBump',Strength=.30,Distance=.06);L(wv.outputs[0],bp.inputs['Height']);L(bp.outputs[0],b.inputs['Normal'])
        # the further away, the more it takes the color of the air
        cd=n.nodes.new('ShaderNodeCameraData');mr=n.nodes.new('ShaderNodeMapRange');mr.inputs[1].default_value=14;mr.inputs[2].default_value=95;mr.inputs[4].default_value=.86;L(cd.outputs['View Z Depth'],mr.inputs[0])
        em=n.nodes.new('ShaderNodeEmission');em.inputs[0].default_value=(*hx(HAZE),1);mx=n.nodes.new('ShaderNodeMixShader');L(mr.outputs[0],mx.inputs[0]);L(b.outputs[0],mx.inputs[1]);L(em.outputs[0],mx.inputs[2]);L(mx.outputs[0],n.nodes['Material Output'].inputs[0]);return m
    sand=ground('sand',SAND,True)
    def crest(v):       # a dune in profile: a long slope up the windward side, then a sharp drop
        v%=1;return (v/.70)**1.25 if v<.70 else ((1-v)/.30)**1.1
    def height(x,y):
        a=x*.045+y*.075+.55*fr((x*.03,y*.03,0),1.,3);b=x*-.030+y*.120+.45*fr((x*.05,y*.05,5),1.,3)
        far=min(1,max(0,(y-6)/30));return 1.9*crest(a)*(.35+.65*far)+.85*crest(b)*(.4+.6*far)+.5*fr((x*.06,y*.06,9),1.,3)
    NX,NY=560,620;vs=[]
    for j in range(NY+1):
        y=2+(110*(j/NY)**2.0)
        for i in range(NX+1):
            x=(i/NX-.5)*(16+y*1.15);vs.append((x,y,height(x,y)))
    mesh('dunes',vs,[(j*(NX+1)+i,j*(NX+1)+i+1,(j+1)*(NX+1)+i+1,(j+1)*(NX+1)+i) for j in range(NY) for i in range(NX)],sand)
    rock=ground('rock','#6a5c92' if NIGHT else '#d49a92',False)
    def mesa(cx,cy,wd,h,seed,spire=0):      # a flat-topped butte on a skirt of rubble, and a loose tower beside it
        def body(cx,rad,h,seed,sk):
            vs=[];N=220;P=[(1.0+sk,0),(1.0+sk*.45,.16),(1.03,.32),(1.0,.36),(.985,.70),(.96,.97),(.93,1.0),(0,1.0)]
            for r,z in P:
                for k in range(N):
                    a=2*math.pi*k/N;q=1+.16*fr((math.cos(a)*1.6,math.sin(a)*1.6,seed),1.,3)+(.05*fr((math.cos(a)*9,math.sin(a)*9,seed+z*.4),1.,2) if .3<z<1 else 0)
                    vs.append((cx+rad*r*q*math.cos(a),cy+rad*.7*r*q*math.sin(a),h*z*(1+.03*fr((math.cos(a)*2,math.sin(a)*2,seed),1.,2))+1.2))
            mesh('m',vs,[(i*N+k,i*N+(k+1)%N,(i+1)*N+(k+1)%N,(i+1)*N+k) for i in range(len(P)-1) for k in range(N)],rock)
        body(cx,wd,h,seed,.75)
        if spire:body(cx+spire,wd*.12,h*.92,seed+3,1.6)
    mesa(-30,92,6.6,8.0,1,9.2);mesa(33,98,8.4,7.4,4);mesa(2.5,104,2.6,5.0,7,-3.6)
    # saguaros at the edges, in silhouette
    m,n,b=mat('plant');b.inputs['Base Color'].default_value=(*hx('#141c36' if NIGHT else '#7d6a8c'),1);b.inputs['Roughness'].default_value=.9
    def limb(pts,r):
        c=bpy.data.curves.new('v','CURVE');c.dimensions='3D';c.bevel_depth=1;c.bevel_resolution=8;c.use_fill_caps=True;s=c.splines.new('NURBS');s.points.add(len(pts)-1);s.use_endpoint_u=True;s.order_u=3
        for i,(p,q) in enumerate(zip(s.points,pts)):p.co=(*q,1);p.radius=r*(.55 if i==len(pts)-1 else 1)
        s.resolution_u=10;o=bpy.data.objects.new('v',c);sc.collection.objects.link(o);c.materials.append(m)
    def cactus(x,y,h,arms):
        z=height(x,y)-.1;limb([(x,y,z),(x+.02,y,z+h*.5),(x-.01,y,z+h*.93),(x,y,z+h)],h*.055)
        for sgn,at,l in arms:limb([(x,y,z+h*at),(x+sgn*h*.10,y,z+h*(at-.01)),(x+sgn*h*.165,y,z+h*(at+.04)),(x+sgn*h*.17,y,z+h*(at+l*.6)),(x+sgn*h*.165,y,z+h*(at+l))],h*.038)
    sun=bpy.data.lights.new('s','SUN');so=bpy.data.objects.new('s',sun);sc.collection.objects.link(so);sun.angle=math.radians(3);sun.energy=2.9 if NIGHT else 3.3;sun.color=(.80,.90,1) if NIGHT else (1,.80,.66)
    so.rotation_euler=(Vector((0,0,0))-Vector((9,7,3.4))).to_track_quat('-Z','Y').to_euler()
    bg.inputs[0].default_value=(.10,.22,.34,1) if NIGHT else (.80,.78,.98,1);bg.inputs[1].default_value=.62 if NIGHT else .74
    cam.type='PERSP';cam.sensor_width=36;cam.lens=30;cam.clip_end=400;co.location=(0,-4.5,5.6);co.rotation_euler=(math.radians(84.5),0,0);cam.shift_y=-.120
    # each cactus is placed by where its foot should be in the picture (from the left, from the top) and how tall it should look
    from bpy_extras.object_utils import world_to_camera_view
    sc.render.resolution_x=W;sc.render.resolution_y=H;bpy.context.view_layer.update()
    def stand(u,v,tall,arms):
        best=None
        for i in range(120):
            y=2.2+i*.12;lo,hi=-14,14
            for _ in range(24):
                x=(lo+hi)/2;q=world_to_camera_view(sc,co,Vector((x,y,height(x,y))))
                if q.x<u:lo=x
                else:hi=x
            e=abs(1-q.y-v)
            if best is None or e<best[0]:best=(e,x,y,q.z)
        _,x,y,depth=best;cactus(x,y,tall*H/W*depth*36/30,arms)
    stand(.055,.93,.27,[(-1,.40,.30),(1,.50,.28)]);stand(.952,.89,.22,[(1,.38,.32),(-1,.52,.24)])
sc.render.engine='CYCLES';sc.cycles.samples=S;sc.cycles.use_denoising=True;sc.render.film_transparent=True
sc.render.resolution_x=W;sc.render.resolution_y=H;sc.view_settings.view_transform='Standard'
sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA'
sc.render.filepath=os.path.abspath(out);bpy.ops.render.render(write_still=True)
