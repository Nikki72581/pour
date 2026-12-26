# Renders assets/garden/daisy-cork.webp. Needs Blender as a Python module (pip install bpy).
# python daisy-cork.py out.png 540 630 160 0.77   (width, height, samples, height of the view above the mouth)
import bpy,math,sys,random
from mathutils import Vector,Matrix,noise
out,W,H,S=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4])
random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
def mesh(name,vs,fs,mat,smooth=True,sub=0):
    m=bpy.data.meshes.new(name);m.from_pydata(vs,[],fs);m.update()
    o=bpy.data.objects.new(name,m);sc.collection.objects.link(o);m.materials.append(mat)
    for p in m.polygons:p.use_smooth=smooth
    if sub:
        d=o.modifiers.new('s','SUBSURF');d.levels=d.render_levels=sub
    return o
def mat(name):
    m=bpy.data.materials.new(name);m.use_nodes=True;n=m.node_tree;return m,n,n.nodes['Principled BSDF']
def node(n,t,**k):
    x=n.nodes.new(t)
    for a,b in k.items():
        if a in x.inputs: x.inputs[a].default_value=b
        else:setattr(x,a,b)
    return x
def ramp(n,stops):
    r=n.nodes.new('ShaderNodeValToRGB');e=r.color_ramp.elements
    while len(e)<len(stops):e.new(.5)
    for i,(p,c) in enumerate(stops):e[i].position=p;e[i].color=(*c,1)
    return r
def hx(h):
    v=[int(h[i:i+2],16)/255 for i in(1,3,5)];return tuple(x/12.92 if x<=.04045 else((x+.055)/1.055)**2.4 for x in v)
# --- cork
m,n,b=mat('cork');L=n.links.new
tc=node(n,'ShaderNodeTexCoord')
g=node(n,'ShaderNodeTexNoise',Scale=15.,Detail=7.,Roughness=.72);L(tc.outputs['Object'],g.inputs['Vector'])
cr=ramp(n,[(.28,hx('#8a5a2c')),(.45,hx('#bf8a50')),(.6,hx('#d6a468')),(.8,hx('#ecc88f'))]);L(g.outputs[0],cr.inputs[0])
v=node(n,'ShaderNodeTexVoronoi',Scale=8.5,Randomness=1.);L(tc.outputs['Object'],v.inputs['Vector'])
pr=ramp(n,[(.10,(.0,.0,.0)),(.21,(1,1,1))]);L(v.outputs['Distance'],pr.inputs[0])
g2=node(n,'ShaderNodeTexNoise',Scale=3.2,Detail=2.);L(tc.outputs['Object'],g2.inputs['Vector'])
gate=ramp(n,[(.47,(1,1,1)),(.53,(0,0,0))]);L(g2.outputs[0],gate.inputs[0])
mx=node(n,'ShaderNodeMix',data_type='FLOAT',blend_type='MIX');mx=n.nodes.new('ShaderNodeMath');mx.operation='MAXIMUM';L(pr.outputs[0],mx.inputs[0]);L(gate.outputs[0],mx.inputs[1])
c2=n.nodes.new('ShaderNodeMixRGB');c2.inputs[1].default_value=(*hx('#6f431f'),1);L(mx.outputs[0],c2.inputs[0]);L(cr.outputs[0],c2.inputs[2])
L(c2.outputs[0],b.inputs['Base Color']);b.inputs['Roughness'].default_value=.86
bp=node(n,'ShaderNodeBump',Strength=.55,Distance=.05);ad=n.nodes.new('ShaderNodeMath');ad.operation='ADD';L(g.outputs[0],ad.inputs[0]);L(mx.outputs[0],ad.inputs[1]);L(ad.outputs[0],bp.inputs['Height']);L(bp.outputs[0],b.inputs['Normal'])
cork=m
TOP,BOT=.74,-.84
prof=[(0,BOT),(.76,BOT),(.815,BOT+.02),(.84,BOT+.07)]+[(.84+(1.05-.84)*k/8,BOT+.07+(TOP-.08-BOT-.07)*k/8) for k in range(1,9)]+[(1.04,TOP-.03),(.99,TOP),(0,TOP)]
N=96;vs=[];fs=[]
for r,z in prof:
    for k in range(N):
        a=2*math.pi*k/N;q=r*(1+.006*noise.noise(Vector((math.cos(a)*3,math.sin(a)*3,z*4))));vs.append((q*math.cos(a),q*math.sin(a),z))
for i in range(len(prof)-1):
    for k in range(N):fs.append((i*N+k,i*N+(k+1)%N,(i+1)*N+(k+1)%N,(i+1)*N+k))
mesh('cork',vs,fs,cork)
# --- a sheet (petal or leaf), from a shape function
def sheet(name,f,nu,nv,mat_,M,thick=.012):
    vs=[M@Vector(f(i/nu,j/nv*2-1)) for i in range(nu+1) for j in range(nv+1)]
    fs=[(i*(nv+1)+j,i*(nv+1)+j+1,(i+1)*(nv+1)+j+1,(i+1)*(nv+1)+j) for i in range(nu) for j in range(nv)]
    o=mesh(name,vs,fs,mat_)
    uv=o.data.uv_layers.new(name='uv')
    for p in o.data.polygons:
        for li,vi in zip(p.loop_indices,p.vertices):uv.data[li].uv=((vi//(nv+1))/nu,(vi%(nv+1))/nv)
    d=o.modifiers.new('t','SOLIDIFY');d.thickness=thick;return o
# petal material: warm white, a hint of cream at the base
m,n,b=mat('petal');L=n.links.new
uvn=node(n,'ShaderNodeTexCoord');sp=n.nodes.new('ShaderNodeSeparateXYZ');L(uvn.outputs['UV'],sp.inputs[0])
r=ramp(n,[(0,hx('#e6d796')),(.22,hx('#efe6cd')),(1,hx('#f4efe4'))]);L(sp.outputs[0],r.inputs[0]);L(r.outputs[0],b.inputs['Base Color'])
b.inputs['Roughness'].default_value=.55;b.inputs['Subsurface Weight'].default_value=.18;b.inputs['Subsurface Radius'].default_value=(.08,.07,.05);petal=m
# leaf material
m,n,b=mat('leaf');L=n.links.new
uvn=node(n,'ShaderNodeTexCoord');sp=n.nodes.new('ShaderNodeSeparateXYZ');L(uvn.outputs['UV'],sp.inputs[0])
r=ramp(n,[(0,hx('#4f8420')),(.40,hx('#5f9c28')),(.475,hx('#6aa52f')),(.5,hx('#b9d67c')),(.525,hx('#6aa52f')),(.6,hx('#67a42c')),(1,hx('#4f8a1f'))])
L(sp.outputs[1],r.inputs[0]);ns=node(n,'ShaderNodeTexNoise',Scale=9.,Detail=4.);L(uvn.outputs['Object'],ns.inputs['Vector'])
mm=n.nodes.new('ShaderNodeMixRGB');mm.blend_type='MULTIPLY';mm.inputs[0].default_value=.45;L(r.outputs[0],mm.inputs[1]);L(ns.outputs[0],mm.inputs[2]);
gm=node(n,'ShaderNodeGamma',Gamma=.8);L(mm.outputs[0],gm.inputs[0]);L(gm.outputs[0],b.inputs['Base Color'])
b.inputs['Roughness'].default_value=.36;b.inputs['Subsurface Weight'].default_value=.1;b.inputs['Subsurface Radius'].default_value=(.05,.09,.02);leaf=m
m,n,b=mat('eye');b.inputs['Roughness'].default_value=.6;L=n.links.new
oi=n.nodes.new('ShaderNodeObjectInfo');gc=node(n,'ShaderNodeTexCoord');sp=n.nodes.new('ShaderNodeVectorMath');sp.operation='LENGTH';L(gc.outputs['Object'],sp.inputs[0])
r=ramp(n,[(.0,hx('#e8a013')),(.17,hx('#f7b81c')),(.27,hx('#d9820c'))]);L(sp.outputs['Value'],r.inputs[0]);L(r.outputs[0],b.inputs['Base Color']);eye=m
# flower: faces the camera (-y), tipped up a little
FC=Vector((.02,-.30,TOP+.74));face=Matrix.Translation(FC)@Matrix.Rotation(math.radians(90-9),4,'X')@Matrix.Rotation(math.radians(5),4,'Z')
P=10
for ring,(cnt,off,ln,z0,wd) in enumerate([(P,0,.80,.0,.215)]):
    for k in range(cnt):
        a=2*math.pi*(k+off)/cnt+random.uniform(-.05,.05);l=ln*random.uniform(.94,1.04);tw=random.uniform(-.16,.16);dr=random.uniform(-.05,.05);ph=random.random()*6
        def f(u,v,l=l,wd=wd,dr=dr,tw=tw,ph=ph):
            w=wd*(.34+.66*math.sin(min(1,u*1.3)*math.pi/2))*math.sqrt(max(.02,1-(max(0,u-.66)/.36)**2))
            notch=-.05*math.exp(-(v*3.2)**2)*max(0,u-.7)*3.3
            x=.14+u*(l-.14)-.03*v*v*u*u+notch
            z=z0+.10*math.sin(u*math.pi*.9)-.13*u*u+dr*u+.05*v*v*(1-u*.5)+.017*math.cos(v*math.pi*4)*math.sin(min(1,u*1.05)*math.pi)+tw*v*w*.5
            return(x,v*w,z)
        sheet('p',f,22,14,petal,face@Matrix.Rotation(a,4,'Z'),.014)
# centre: a dome covered in tiny florets
bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=16,radius=.235);d=bpy.context.object;d.scale=(1,1,.6);d.matrix_world=face@Matrix.Translation((0,0,.05))@Matrix.Diagonal((1,1,.62,1));d.data.materials.append(eye)
vs=[];fs=[]
import bmesh
bm=bmesh.new()
for i in range(210):
    t=(i+.5)/210;rr=.245*math.sqrt(t);a=i*2.39996;z=.05+.155*math.sqrt(max(0,1-(rr/.262)**2))
    bmesh.ops.create_icosphere(bm,subdivisions=2,radius=.0165+.006*t,matrix=Matrix.Translation((rr*math.cos(a),rr*math.sin(a),z)))
me=bpy.data.meshes.new('fl');bm.to_mesh(me);o=bpy.data.objects.new('fl',me);sc.collection.objects.link(o);o.matrix_world=face;me.materials.append(eye)
for p in me.polygons:p.use_smooth=True
# leaves
def leaff(l,w,s):
    def f(u,v):
        q=w*(math.sin(math.pi*u**.86)**.92)*(1-.12*u)+.012
        ve=.010*math.cos((u*9-abs(v)*2.6)*math.pi)*(1-abs(v))*math.sin(math.pi*u)
        return(u*l,v*q,.17*math.sin(u*2.2)-.10*u*u+.17*abs(v)*q*3*(.55)-.02*math.exp(-(v*9)**2)+ve)
    return f
for sgn,ang,l,w in((-1,25,1.42,.33),(1,29,1.40,.34)):
    # sheet's local x runs outwards, its normal turns towards the camera and up
    M=Matrix.Translation((sgn*.16,-.04,TOP+.02))@(Matrix.Rotation(math.pi,4,'Z') if sgn<0 else Matrix.Identity(4))
    M=M@Matrix.Rotation(math.radians(-ang),4,'Y')@Matrix.Rotation(math.radians(52*(1 if sgn>0 else -1)),4,'X')
    sheet('l',leaff(l,w,sgn),40,20,leaf,M,.016)
# little stem
bpy.ops.mesh.primitive_cylinder_add(radius=.035,depth=.75,location=(.01,-.12,TOP+.3),rotation=(math.radians(24),0,0));bpy.context.object.data.materials.append(leaf)
# --- light: soft window upper left, warm fill, sky
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.86,.95,.84,1);w.node_tree.nodes['Background'].inputs[1].default_value=.42
def area(loc,size,e,col):
    l=bpy.data.lights.new('a','AREA');l.size=size;l.energy=e;l.color=col;o=bpy.data.objects.new('a',l);sc.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector((0,0,.6))-Vector(loc)).to_track_quat('-Z','Y').to_euler()
area((-4.4,-3.4,4.6),1.6,370,(1,.97,.91));area((4.5,-3.,1.5),3.,28,(.95,1,.9));area((2.5,4,4),2,150,(1,1,.92))
tilt=math.radians(8);cam=bpy.data.cameras.new('c');cam.type='ORTHO';WU=3.0;cam.ortho_scale=WU if W>=H else WU*H/W
co=bpy.data.objects.new('c',cam);sc.collection.objects.link(co);sc.camera=co
zc=float(sys.argv[5]) if len(sys.argv)>5 else .80
co.location=(0,-10*math.cos(tilt),zc/math.cos(tilt)+10*math.sin(tilt)) ;co.rotation_euler=(math.pi/2-tilt,0,0)
sc.render.engine='CYCLES';sc.cycles.samples=S;sc.cycles.use_denoising=True;sc.render.film_transparent=True
sc.render.resolution_x=W;sc.render.resolution_y=H;sc.view_settings.view_transform='Standard'
sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA';sc.render.threads_mode='AUTO'
sc.render.filepath=out;bpy.ops.render.render(write_still=True)
