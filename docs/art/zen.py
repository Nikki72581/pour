# Renders the Zen Stone artwork in assets/zen. Needs Blender as a Python module (pip install bpy) and numpy.
#   python zen.py pebbles out.png 540 720 160
#   python zen.py stones out.png 480 320 128  (the pair at each end of the shelf)
#   python zen.py collar out.png 720 320 128
#   python zen.py foot out.png 720 320 128
#   python zen.py shelf out.png 1800 260 128
#   python zen.py rings out.png 720 260 128     (the raked circles around a bottle, laid over the shelf's sand)
# The helpers come from daisy-cork.py, next to this file.
import os,sys
PART=sys.argv.pop(1)
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'daisy-cork.py')).read()
exec(src[src.index('import bpy'):src.index('# --- cork')])
def fr(p,s=1.,o=4):
    r=0;a=1
    for k in range(o):r+=a*noise.noise(Vector(p)*s*(2**k)+Vector((k*7.1,3.3,1.7)));a*=.5
    return r
def stone(name,stops,scale,speck=None,rough=.7,bump=.3,veins=0,cut=.23):
    # a mottled stone; `speck` scatters small dark grains through it, `veins` adds a few pale lines
    m,n,b=mat(name);L=n.links.new
    tc=node(n,'ShaderNodeTexCoord');t=node(n,'ShaderNodeTexNoise',Scale=scale,Detail=8.,Roughness=.7);L(tc.outputs['Object'],t.inputs['Vector'])
    r=ramp(n,stops);L(t.outputs[0],r.inputs[0]);out=r.outputs[0]
    if speck:
        for col,sc_,lim in speck:
            v=node(n,'ShaderNodeTexVoronoi',Scale=sc_,Randomness=1.);L(tc.outputs['Object'],v.inputs['Vector'])
            g=ramp(n,[(lim*.7,(1,1,1)),(lim,(0,0,0))]);L(v.outputs['Distance'],g.inputs[0])
            sp=n.nodes.new('ShaderNodeSeparateColor');L(v.outputs['Color'],sp.inputs[0]);k=ramp(n,[(cut*2,(1,1,1)),(cut*2+.02,(0,0,0))]);L(sp.outputs[0],k.inputs[0])
            q=n.nodes.new('ShaderNodeMath');q.operation='MULTIPLY';L(g.outputs[0],q.inputs[0]);L(k.outputs[0],q.inputs[1])
            mx=n.nodes.new('ShaderNodeMixRGB');mx.inputs[2].default_value=(*hx(col),1);L(q.outputs[0],mx.inputs[0]);L(out,mx.inputs[1]);out=mx.outputs[0]
    if veins:
        w=node(n,'ShaderNodeTexWave',Scale=veins,Distortion=5.,Detail=3.);w.bands_direction='DIAGONAL';L(tc.outputs['Object'],w.inputs['Vector'])
        g=ramp(n,[(.955,(0,0,0)),(.995,(.55,.55,.55))]);L(w.outputs[0],g.inputs[0])
        mx=n.nodes.new('ShaderNodeMixRGB');mx.inputs[2].default_value=(*hx('#d8d3c8'),1);L(g.outputs[0],mx.inputs[0]);L(out,mx.inputs[1]);out=mx.outputs[0]
    L(out,b.inputs['Base Color']);b.inputs['Roughness'].default_value=rough
    f=node(n,'ShaderNodeTexNoise',Scale=scale*9,Detail=5.);L(tc.outputs['Object'],f.inputs['Vector'])
    bp=node(n,'ShaderNodeBump',Strength=bump,Distance=.02);L(f.outputs[0],bp.inputs['Height']);L(bp.outputs[0],b.inputs['Normal']);return m,n,b
ware=lambda:stone('ware',[(.3,hx('#d8c8ac')),(.5,hx('#e9dcc4')),(.72,hx('#f5ecda'))],2.6,[('#8d7a5e',17.,.16),('#a8957a',34.,.18)],.5,.14)[0]
SAND=[(.25,hx('#cdb893')),(.5,hx('#e3d1af')),(.75,hx('#f3e6ca'))]
def sand(fade=None):
    m,n,b=stone('sand',SAND,14.,[('#8f7a58',70.,.30),('#f3e8d0',55.,.28)],.95,.75,cut=.2)
    if fade:    # lets the edge of the raked circles melt into the shelf's own sand
        L=n.links.new;tc=node(n,'ShaderNodeTexCoord');ln=n.nodes.new('ShaderNodeVectorMath');ln.operation='LENGTH';L(tc.outputs['Object'],ln.inputs[0])
        g=ramp(n,[(0,(1,1,1)),(1,(0,0,0))]);mr=n.nodes.new('ShaderNodeMapRange');mr.inputs[1].default_value=fade[0];mr.inputs[2].default_value=fade[1];L(ln.outputs['Value'],mr.inputs[0]);L(mr.outputs[0],g.inputs[0]);L(g.outputs[0],b.inputs['Alpha'])
    return m
def grid(f,nu,nv,mat_,smooth=True):
    vs=[f(i/nu,j/nv) for i in range(nu+1) for j in range(nv+1)]
    fs=[(i*(nv+1)+j,(i+1)*(nv+1)+j,(i+1)*(nv+1)+j+1,i*(nv+1)+j+1) for i in range(nu) for j in range(nv)]
    return mesh('g',vs,fs,mat_,smooth)
def lathe(prof,mat_,a0=0.,a1=2*math.pi,N=160,wob=.004):
    pr=[Vector((*p,0)) for p in prof];P=[]       # round the corners a little
    for i in range(len(pr)-1):
        for k in range(8):P.append(pr[i].lerp(pr[i+1],k/8))
    P.append(pr[-1])
    for _ in range(3):P=[P[0]]+[(P[i-1]+P[i]*2+P[i+1])/4 for i in range(1,len(P)-1)]+[P[-1]]
    def f(u,v):
        k=min(int(v*(len(P)-1)+.5),len(P)-1);a=a0+(a1-a0)*u;q=P[k].x*(1+wob*fr((math.cos(a)*2,math.sin(a)*2,P[k].y*3),1.4,2));return(q*math.cos(a),q*math.sin(a),P[k].y)
    return grid(f,N,len(P)-1,mat_)
def pebble(x,y,z,rx,ry,rz,turn,mat_,seed,lump=.10):
    def f(u,v):
        a=2*math.pi*u;b=math.pi*(v-.5);p=Vector((math.cos(a)*math.cos(b),math.sin(a)*math.cos(b),math.sin(b)))
        k=1+lump*fr(p+Vector((seed*3.1,0,0)),.8,2);e=p.z;q=max(1e-6,math.hypot(p.x,p.y));s=q**.82/q;p=Vector((p.x*s,p.y*s,p.z))
        return(p.x*rx*k,p.y*ry*k,e*rz*k)
    o=grid(f,96,48,mat_);o.matrix_world=Matrix.Translation((x,y,z))@Matrix.Rotation(turn,4,'Z');return o
def area(loc,size,e,col,at=(0,0,.4)):
    l=bpy.data.lights.new('a','AREA');l.size=size;l.energy=e;l.color=col;o=bpy.data.objects.new('a',l);sc.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(at)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
grey=lambda:stone('grey',[(.3,hx('#4e4a45')),(.5,hx('#77726b')),(.72,hx('#a09a90'))],2.2,[('#38342f',40.,.25)],.55,.2,.55)[0]
WU,ZC,TILT=3.0,.95,8
if PART=='pebbles':
    lathe([(0,-.95),(.74,-.95),(.82,-.90),(.95,.10),(.97,.20),(.92,.28),(0,.28)],ware())
    pebble(.02,0,.60,1.16,.98,.40,.3,grey(),1)
    pebble(-.05,-.02,1.27,.86,.76,.31,1.2,stone('tan',[(.3,hx('#a08a68')),(.5,hx('#c3ad88')),(.72,hx('#dccbaa'))],2.4,[('#7c684a',36.,.24)],.55,.2)[0],2)
    pebble(.05,0,1.78,.58,.52,.235,2.1,stone('sage',[(.3,hx('#56695d')),(.5,hx('#7b9083')),(.72,hx('#a3b5a7'))],2.8,[('#43534a',44.,.24)],.5,.2)[0],3)
elif PART=='stones':
    WU,ZC,TILT=2.4,.42,17
    pebble(-.22,.1,.46,.80,.62,.46,.2,grey(),5);pebble(.72,-.42,.20,.36,.28,.19,.8,stone('tan',[(.3,hx('#a08a68')),(.5,hx('#c3ad88')),(.72,hx('#dccbaa'))],2.4,[('#7c684a',36.,.24)],.55,.2)[0],6)
elif PART=='collar':
    WU,ZC=3.6,0.;h=.27     # the front half of a ring, thick enough to throw a soft edge of light
    lathe([(1.0,-h),(1.12,-h),(1.19,-h+.10),(1.20,0),(1.19,h-.10),(1.12,h),(1.0,h)],ware(),math.pi*.985,math.pi*2.015)
elif PART=='foot':
    WU,ZC,TILT=2.6,.0,12    # the front half of a shallow dish that the bottle stands in
    lathe([(.80,.27),(.90,.30),(1.0,.26),(1.03,.16),(.99,-.02),(.90,-.20),(.84,-.27),(.76,-.30),(0,-.30)],ware(),math.pi*.985,math.pi*2.015)
elif PART in('shelf','rings'):
    X,D,T=10.,1.20,.34
    rake=lambda y,x:.5+.5*math.cos((y+.02*fr((x,y,0),.8,2))*2*math.pi/.098)
    if PART=='shelf':
        slab=stone('slab',[(.28,hx('#8a7a62')),(.5,hx('#ac9b7f')),(.72,hx('#cdbd9f'))],5.,[('#5c4f3d',30.,.24),('#e2d6bf',24.,.2),('#6f6250',60.,.26)],.85,.8,cut=.25)[0]
        # a slab with rounded corners and an uneven, chipped front
        import bmesh
        out_=[];cr=.20
        for cx,cy,a0 in((X/2-cr,D/2-cr,0),(-X/2+cr,D/2-cr,90),(-X/2+cr,-D/2+cr,180),(X/2-cr,-D/2+cr,270)):
            for k in range(9):a=math.radians(a0+90*k/8);out_.append((cx+cr*math.cos(a),cy+cr*math.sin(a)))
        pts=[]
        for i,p in enumerate(out_):
            q=out_[(i+1)%len(out_)];d=math.dist(p,q);m_=max(1,int(d/.025))
            for k in range(m_):pts.append((p[0]+(q[0]-p[0])*k/m_,p[1]+(q[1]-p[1])*k/m_))
        lv=[(-.06,.0),(-.02,-.012),(0,-.05),(.004,-.12),(.004,-.22),(-.01,-T+.05),(-.05,-T)];vs=[];N=len(pts)
        for off,z in lv:
            for x,y in pts:
                l=math.hypot(x/X*2,y/D*2) or 1;nx,ny=(math.copysign(1,x) if abs(abs(x)-X/2)<.12 else 0),(math.copysign(1,y) if abs(abs(y)-D/2)<.12 else 0)
                g=off-.028*abs(fr((x*1.2,y*2,z*4),2.6,4))-.012*fr((x,y,z),13,3);vs.append((x+nx*g,y+ny*g,z+.010*fr((x,y,7),4,3)))
        fs=[(i*N+k,(i+1)*N+k,(i+1)*N+(k+1)%N,i*N+(k+1)%N) for i in range(len(lv)-1) for k in range(N)];fs.append(tuple(range(N)))
        mesh('slab',vs,fs,slab)
        M=.05
        def top(u,v):
            x=(u-.5)*(X-2*M);y=(v-.5)*(D-2*M);ex=min(1,(.5-abs(u-.5))*X/.10);ey=min(1,(.5-abs(v-.5))*D/.07)
            lim=X/2-M-(max(0,abs(y)-(D/2-M-.16))/.16)**2*.16;x=max(-lim,min(lim,x));e=min(ex,ey)
            return(x,y,-.03+(.045+.034*rake(y,x)+.010*fr((x,y,3),6,3))*math.sqrt(max(0,e)))
        grid(top,1500,170,sand())
    else:
        R=1.0
        def disc(u,v):
            a=2*math.pi*u;r=R*v;x,y=r*math.cos(a),r*math.sin(a)
            return(x,y,.005+.044*(.5+.5*math.cos((r+.012*fr((x,y,0),1.2,2))*2*math.pi/.098))+.010*fr((x,y,3),6,3))
        grid(disc,360,260,sand((.80,1.0)))
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;bg=w.node_tree.nodes['Background'];bg.inputs[0].default_value=(1,.94,.85,1)
cam=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',cam);sc.collection.objects.link(co);sc.camera=co
if PART in('shelf','rings'):
    bg.inputs[1].default_value=.42
    area((-12,-4,6.5),5,1150,(1,.96,.90),(1,0,0));area((6,-10,1),7,260,(1,.88,.72),(2,0,0));area((6,3,7),8,520,(1,.95,.87),(3,0,0))
    tilt=math.radians(17)
    if PART=='shelf':
        dist=33;view=10.12;cam.type='PERSP';cam.angle=2*math.atan(view/2/(dist-D/2));tz=.0
        co.location=(0,-dist*math.cos(tilt),tz+dist*math.sin(tilt))
    else:
        area((-3,2,4),5,150,(1,.97,.92),(0,0,0));cam.type='ORTHO';cam.ortho_scale=2.04;co.location=(0,-10*math.cos(tilt),10*math.sin(tilt))
    co.rotation_euler=(math.pi/2-tilt,0,0)
else:
    bg.inputs[1].default_value=.45
    area((-4.4,-3.4,4.6),1.6,340,(1,.96,.88));area((4.5,-3.,1.5),3.,40,(1,.9,.76));area((2.5,4,4),2,150,(1,.95,.86))
    tilt=math.radians(TILT);cam.type='ORTHO';cam.ortho_scale=WU if W>=H else WU*H/W
    co.location=(0,-10*math.cos(tilt),ZC/math.cos(tilt)+10*math.sin(tilt));co.rotation_euler=(math.pi/2-tilt,0,0)
sc.render.engine='CYCLES';sc.cycles.samples=S;sc.cycles.use_denoising=True;sc.render.film_transparent=True
sc.render.resolution_x=W;sc.render.resolution_y=H;sc.view_settings.view_transform='Standard'
sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA'
sc.render.filepath=os.path.abspath(out);bpy.ops.render.render(write_still=True)
