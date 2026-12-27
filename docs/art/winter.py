# Renders the Winter Frost artwork in assets/winter. Needs Blender as a Python module (pip install bpy) and numpy.
#   python winter.py crystal out.png 540 720 160
#   python winter.py rim out.png 720 240 128
#   python winter.py shelf out.png 1800 330 128
# The frost on the glass and the snowflakes come from frost.py. The helpers come from daisy-cork.py, next to this file.
import os,sys
PART=sys.argv.pop(1)
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'daisy-cork.py')).read()
exec(src[src.index('import bpy'):src.index('# --- cork')])
import numpy as np
random.seed(11)
def snow_mat():
    m,n,b=mat('snow');L=n.links.new
    b.inputs['Base Color'].default_value=(.90,.95,1,1);b.inputs['Roughness'].default_value=.75
    b.inputs['Subsurface Weight'].default_value=.35;b.inputs['Subsurface Radius'].default_value=(.05,.07,.10);b.inputs['Subsurface Scale'].default_value=.6
    tc=node(n,'ShaderNodeTexCoord');t=node(n,'ShaderNodeTexNoise',Scale=38.,Detail=6.,Roughness=.75);L(tc.outputs['Object'],t.inputs['Vector'])
    bp=node(n,'ShaderNodeBump',Strength=.55,Distance=.02);L(t.outputs[0],bp.inputs['Height']);L(bp.outputs[0],b.inputs['Normal']);return m
def fr(p,s=1.,o=4):
    r=0;a=1
    for k in range(o):r+=a*noise.noise(Vector(p)*s*(2**k)+Vector((k*7.1,3.3,1.7)));a*=.5
    return r
def clear_ice(name,lo,hi,stops,glow=.1):
    # cloudy, faceted ice: deeper blue low down, almost white at the top
    m,n,b=mat(name);L=n.links.new
    tc=node(n,'ShaderNodeTexCoord');sp=n.nodes.new('ShaderNodeSeparateXYZ');L(tc.outputs['Object'],sp.inputs[0])
    mr=n.nodes.new('ShaderNodeMapRange');mr.inputs[1].default_value=lo;mr.inputs[2].default_value=hi;L(sp.outputs[2],mr.inputs[0])
    mp=n.nodes.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=(4,4,.9);L(tc.outputs['Object'],mp.inputs[0])
    t=node(n,'ShaderNodeTexNoise',Scale=1.3,Detail=5.,Roughness=.6);L(mp.outputs[0],t.inputs['Vector'])
    q=n.nodes.new('ShaderNodeMath');q.operation='MULTIPLY_ADD';q.inputs[1].default_value=.75;L(t.outputs[0],q.inputs[0])
    o=n.nodes.new('ShaderNodeMath');o.operation='SUBTRACT';o.inputs[1].default_value=.375;L(mr.outputs[0],o.inputs[0]);L(o.outputs[0],q.inputs[2])
    r=ramp(n,stops);L(q.outputs[0],r.inputs[0]);L(r.outputs[0],b.inputs['Base Color']);L(r.outputs[0],b.inputs['Emission Color']);b.inputs['Emission Strength'].default_value=glow
    b.inputs['Roughness'].default_value=.12;b.inputs['Coat Weight'].default_value=1;b.inputs['Coat Roughness'].default_value=.03
    b.inputs['Subsurface Weight'].default_value=.25;b.inputs['Subsurface Radius'].default_value=(.08,.16,.22);return m
def ice_mat(name,scale,glow=.35,deep='#2f7fb4',mid='#7cc0e4',pale='#dff3fc'):
    # ice seen from close by: pale blue, with bright cracks running through it
    m,n,b=mat(name);L=n.links.new
    tc=node(n,'ShaderNodeTexCoord');w=node(n,'ShaderNodeTexNoise',Scale=scale*.7,Detail=3.);L(tc.outputs['Object'],w.inputs['Vector'])
    ad=n.nodes.new('ShaderNodeVectorMath');ad.operation='MULTIPLY_ADD';ad.inputs[1].default_value=(.35/scale*2,)*3;L(w.outputs['Color'],ad.inputs[0]);L(tc.outputs['Object'],ad.inputs[2])
    v=node(n,'ShaderNodeTexVoronoi',Scale=scale,feature='DISTANCE_TO_EDGE');L(ad.outputs[0],v.inputs['Vector'])
    v2=node(n,'ShaderNodeTexVoronoi',Scale=scale*2.7,feature='DISTANCE_TO_EDGE');L(ad.outputs[0],v2.inputs['Vector'])
    c=node(n,'ShaderNodeTexNoise',Scale=scale*.9,Detail=5.,Roughness=.6);L(ad.outputs[0],c.inputs['Vector'])
    base=ramp(n,[(.30,hx(deep)),(.52,hx(mid)),(.74,hx(pale))]);L(c.outputs[0],base.inputs[0])
    cr=ramp(n,[(0,(1,1,1)),(.05,(.35,.35,.35)),(.16,(0,0,0))]);L(v.outputs['Distance'],cr.inputs[0])
    c2=ramp(n,[(0,(.45,.45,.45)),(.05,(0,0,0))]);L(v2.outputs['Distance'],c2.inputs[0])
    mx=n.nodes.new('ShaderNodeMath');mx.operation='ADD';mx.use_clamp=True;L(cr.outputs[0],mx.inputs[0]);L(c2.outputs[0],mx.inputs[1])
    mc=n.nodes.new('ShaderNodeMixRGB');mc.inputs[2].default_value=(*hx('#f4fcff'),1);L(mx.outputs[0],mc.inputs[0]);L(base.outputs[0],mc.inputs[1])
    L(mc.outputs[0],b.inputs['Base Color']);L(mc.outputs[0],b.inputs['Emission Color']);b.inputs['Emission Strength'].default_value=glow
    b.inputs['Roughness'].default_value=.10;b.inputs['Coat Weight'].default_value=.8;b.inputs['Coat Roughness'].default_value=.04
    bp=node(n,'ShaderNodeBump',Strength=.35,Distance=.05);L(c.outputs[0],bp.inputs['Height']);L(bp.outputs[0],b.inputs['Normal']);return m
def grid(f,nu,nv,mat_,closed=False,smooth=True):
    vs=[f(i/nu,j/nv) for i in range(nu+1) for j in range(nv+1)]
    fs=[(i*(nv+1)+j,(i+1)*(nv+1)+j,(i+1)*(nv+1)+j+1,i*(nv+1)+j+1) for i in range(nu) for j in range(nv)]
    return mesh('g',vs,fs,mat_,smooth)
def area(loc,size,e,col,at=(0,0,.4)):
    l=bpy.data.lights.new('a','AREA');l.size=size;l.energy=e;l.color=col;o=bpy.data.objects.new('a',l);sc.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(at)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
WU,ZC=3.0,.95
if PART=='crystal':
    # a cluster of quartz-like ice crystals growing out of a plug of ice
    ice=clear_ice('plug',-1,.35,[(0,hx('#7fbfe0')),(.5,hx('#b4def2')),(1,hx('#e9f7fd'))],.12)
    gem=clear_ice('gem',-.1,1.5,[(0,hx('#2f86bd')),(.4,hx('#6cb8e2')),(.75,hx('#bfe5f6')),(1,hx('#f4fcff'))],.08)
    pr=[(0,-.95),(.74,-.95),(.82,-.88),(.95,.12),(.97,.22),(.90,.30),(0,.34)];N=96
    vs=[(r*math.cos(2*math.pi*k/N),r*math.sin(2*math.pi*k/N),z) for r,z in pr for k in range(N)]
    mesh('plug',vs,[(i*N+k,i*N+(k+1)%N,(i+1)*N+(k+1)%N,(i+1)*N+k) for i in range(len(pr)-1) for k in range(N)],ice)
    def crystal(x,y,r,h,lean,az,tip,turn):
        vs=[];fs=[];q=[random.uniform(.86,1.12) for _ in range(6)];zt=[random.uniform(-.10,.10)*r*2 for _ in range(6)]
        for lvl,(k,z) in enumerate(((.80,-.2),(1.,h*.45),(.96,h-tip))):
            for i in range(6):
                a=2*math.pi*i/6+turn;vs.append((r*k*q[i]*math.cos(a),r*k*q[i]*math.sin(a),z+(zt[i] if lvl==2 else 0)))
        vs.append((r*.10,-r*.08,h))
        for l in(0,1):fs+=[(l*6+i,l*6+(i+1)%6,l*6+6+(i+1)%6,l*6+6+i) for i in range(6)]
        fs+=[(12+i,12+(i+1)%6,18) for i in range(6)];fs.append((5,4,3,2,1,0))
        o=mesh('c',vs,fs,gem,False);d=o.modifiers.new('b','BEVEL');d.width=.018;d.segments=2
        o.matrix_world=Matrix.Translation((x,y,.2))@Matrix.Rotation(az,4,'Z')@Matrix.Rotation(lean,4,'Y')
    R=math.radians
    crystal(.02,.0,.36,2.02,R(2),0,.52,.35)
    crystal(-.34,-.05,.27,1.42,R(-21),0,.40,.1);crystal(.38,-.03,.28,1.55,R(20),0,.42,.6)
    crystal(-.56,-.12,.19,.92,R(-42),0,.28,.4);crystal(.62,-.14,.18,.88,R(43),0,.26,.2)
    crystal(-.10,-.42,.20,.98,R(-9),R(18),.30,.5);crystal(.24,-.46,.15,.72,R(14),R(-25),.22,.1);crystal(-.36,-.42,.14,.62,R(-28),R(20),.2,.3)
    # snow gathered around their feet
    S_=snow_mat()
    def f(u,v):
        a=2*math.pi*u;b=min(1,v*2.4)*math.pi/2;q=1+.05*fr((math.cos(a),math.sin(a),0),2.6);r=(.80+.21*math.cos(b))*q if v<.4167 else .80*q*(1-v)/.5833;return(r*math.cos(a),r*math.sin(a),.17+.05*fr((math.cos(a),math.sin(a),4),2.4)*(1-min(1,v*2.4))+.20*math.sin(b)+.12*fr((math.cos(a)*r,math.sin(a)*r,0),3.2)*min(1,v*2.4)+.12*v)
    grid(f,160,50,S_)
elif PART=='rim':
    # Snow lying on the ring of the mouth. Unit: the ring's outer radius. Drawn from 8 degrees up, flattened later to fit.
    WU,ZC=2.5,.02;S_=snow_mat()
    def f(u,v):
        a=2*math.pi*u;b=2*math.pi*v;R=.90;p=(math.cos(a),math.sin(a),0);k=1+.30*fr(p,2.2,3)
        r=.135*k;d=.030*fr((math.cos(a)*(R+math.cos(b)*.2),math.sin(a)*(R+math.cos(b)*.2),math.sin(b)*.2),9.,4)
        z=math.sin(b);z=z if z>0 else z*.45
        return((R+(r+d)*math.cos(b))*math.cos(a),(R+(r+d)*math.cos(b))*math.sin(a),(r*.92+d)*z)
    grid(f,900,60,S_)
    for _ in range(420):    # loose grains
        a=random.uniform(0,2*math.pi);b=random.uniform(-.3,3.3);k=.135*random.uniform(.92,1.08);s=random.uniform(.006,.015)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=s,location=((.90+k*math.cos(b))*math.cos(a),(.90+k*math.cos(b))*math.sin(a),k*.9*math.sin(b)));bpy.context.object.data.materials.append(S_)
elif PART=='shelf':
    X,D,T=10.,1.06,.42;ice=ice_mat('slab',1.55,.34,'#2374ae','#6fb9e2','#d8f0fb');S_=snow_mat()
    # the slab: a rounded front with an uneven, chipped lower edge
    pr=[(-D/2,0),(-D/2-.05,-.05),(-D/2-.07,-.15),(-D/2-.05,-.27),(-D/2+.02,-T),(-D/2+.12,-T-.03),(D/2,-T)]
    ends=lambda u:1-.05*max(0,abs(u*2-1)-.985)/.015
    def slab(u,v):
        k=v*(len(pr)-1);i=min(int(k),len(pr)-2);t=k-i;y=pr[i][0]*(1-t)+pr[i+1][0]*t;z=pr[i][1]*(1-t)+pr[i+1][1]*t
        x=(u-.5)*X*(1-.010*(v*2-1)**2)+.05*fr(((u>.5)*9,v*4,1),1.,3)*(abs(u-.5)>.495);q=fr((x,y*2,z*3),1.6,4)
        return(x*(1-.012*(z<-.2)),y-.055*q,z+(.07*fr((x,0,0),2.3,3) if z<-.2 else 0))
    grid(slab,900,48,ice)
    for s in(-1,1):mesh('end',[(s*X/2,-D/2-.05,-.02),(s*X/2,D/2,-.02),(s*X/2,D/2,-T),(s*X/2,-D/2-.03,-T)],[(0,1,2,3)],ice)
    # snow on top, in soft drifts that hang a little over the front
    def top(u,v):
        x=(u-.5)*(X+.12);e=max(0,1-(.5-abs(u-.5))/.022);w=math.sqrt(max(0,1-e*e))
        over=.05+.075*fr((x,0,0),2.0,3)
        if v<.18:   # rolled front edge
            a=(1-v/.18)*math.pi*.62;y=-D/2-over+.07-.10*math.sin(a);z=.035+.085*math.cos(a)-.03*(a>1.2)
            z-=.05*max(0,fr((x,4,0),3.1,3))*(1-v/.18)
        else:y=-D/2-over+.07+(v-.18)/.82*(D+over);z=.12
        z+=.07*fr((x,y,0),1.9,4)+.024*fr((x,y,2),10,3);cy=0 if v>=.18 else 0;return(x,(y+.018*fr((x,z,9),9,3)-.05)*(.80+.20*w)+.05,(z+.05)*(.15+.85*w)-.05)
    grid(top,1400,110,S_)
    # icicles
    for x,l,r in((-4.42,.62,.075),(-4.62,.30,.05),(-4.16,.36,.055),(-.02,.42,.06),(.18,.22,.042),(4.40,.60,.075),(4.60,.34,.052),(4.18,.28,.05),(-2.2,.15,.04),(2.5,.17,.04)):
        ph=random.random()*9
        def ic(u,v,x=x,l=l,r=r,ph=ph):
            a=2*math.pi*u;q=r*(1-v)**.75*(1+.10*math.sin(v*16+ph)*(1-v))+.004;return(x+q*math.cos(a)+.012*math.sin(v*3+ph),-D/2+.03+q*math.sin(a),-T+.05-l*v)
        grid(ic,28,40,ice)
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;bg=w.node_tree.nodes['Background'];bg.inputs[0].default_value=(.72,.87,1,1)
cam=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',cam);sc.collection.objects.link(co);sc.camera=co
if PART=='shelf':
    bg.inputs[1].default_value=.42
    area((-9,-5,6),5,820,(1,.98,.95),(0,0,0));area((6,-10,1),7,150,(.6,.82,1),(2,0,0));area((5,4,7),8,560,(.86,.95,1),(3,0,0))
    tilt=math.radians(17);dist=33;view=10.3;cam.type='PERSP';cam.angle=2*math.atan(view/2/(dist-D/2))
    tz=-.36;co.location=(0,-dist*math.cos(tilt),tz+dist*math.sin(tilt));co.rotation_euler=(math.pi/2-tilt,0,0)
else:
    bg.inputs[1].default_value=.5
    area((-4.4,-3.4,4.6),1.6,330,(1,.98,.95));area((4.5,-3.,1.5),3.,60,(.6,.82,1));area((2.5,4,4),2,190,(.8,.92,1))
    tilt=math.radians(8 if PART=='crystal' else 16);cam.type='ORTHO';cam.ortho_scale=WU if W>=H else WU*H/W
    co.location=(0,-10*math.cos(tilt),ZC/math.cos(tilt)+10*math.sin(tilt));co.rotation_euler=(math.pi/2-tilt,0,0)
sc.render.engine='CYCLES';sc.cycles.samples=S;sc.cycles.use_denoising=True;sc.render.film_transparent=True
sc.render.resolution_x=W;sc.render.resolution_y=H;sc.view_settings.view_transform='Standard'
sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA'
sc.render.filepath=os.path.abspath(out);bpy.ops.render.render(write_still=True)
