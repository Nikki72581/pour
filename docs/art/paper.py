# Renders the Classic Paper artwork in assets/classic. Needs Blender as a Python module (pip install bpy) and numpy.
#   python paper.py cork out.png 540 400 160
#   python paper.py linen out.png 1800 200 128
# The helpers and the cork itself come from daisy-cork.py, next to this file. The paper is made by paper-texture.py.
import os,sys
PART=sys.argv.pop(1)
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'daisy-cork.py')).read()
exec(src[src.index('import bpy'):src.index('# --- cork')])
import numpy as np
def area(loc,size,e,col,at=(0,0,.4)):
    l=bpy.data.lights.new('a','AREA');l.size=size;l.energy=e;l.color=col;o=bpy.data.objects.new('a',l);sc.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(at)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
if PART=='cork':
    exec(src[src.index('# --- cork'):src.index('# --- a sheet')])
else:
    # A board wrapped in linen. The weave is drawn with numpy as one sheet, folded over the front edge.
    X,D,T=10.,1.10,.37;NX=138;PX=30;TW=NX*PX;NV=round(NX*(D+T)/X);TH=NV*PX
    rng=np.random.default_rng(8)
    def run(n,m,k):      # a smooth random value along each of n threads
        g=rng.normal(size=(n,m//k+3));t=np.arange(m)/k;i=t.astype(int);f=t-i;f=f*f*(3-2*f);return g[:,i]*(1-f)+g[:,i+1]*f
    y,x=np.mgrid[0:TH,0:TW];wx=x//PX;wy=y//PX
    warpw=run(NX,TH,70)[wx,y];weftw=run(NV,TW,90)[wy,x]          # how thick each thread is just here
    a=((x%PX)+.5)/PX*2-1;b=((y%PX)+.5)/PX*2-1;over=np.where((wx+wy)%2,1.,-1.)
    pa=np.sqrt(np.clip(1-(a/(.90+.09*warpw))**2,0,1));pb=np.sqrt(np.clip(1-(b/(.90+.12*weftw))**2,0,1))
    ha=pa*(.56+.44*over*np.cos(b*math.pi/2));hb=pb*(.56-.44*over*np.cos(a*math.pi/2));h=np.maximum(ha,hb);top=ha>hb
    ta=run(NX,TH,160)[wx,y]+.8*rng.normal(size=NX)[wx];tb=run(NV,TW,160)[wy,x]+.8*rng.normal(size=NV)[wy]
    fib=rng.normal(size=(TH,TW));fa=(fib+np.roll(fib,1,0)+np.roll(fib,2,0)+np.roll(fib,3,0))/2;fb=(fib+np.roll(fib,1,1)+np.roll(fib,2,1)+np.roll(fib,3,1))/2
    tone=np.clip(.60+.085*np.where(top,ta,tb)+.05*np.where(top,fa,fb)+.30*(h-.72),0,1)
    lin=lambda q:np.array(hx(q));stops=[(0,'#6a5c4b'),(.25,'#a5947c'),(.5,'#cbbba4'),(.75,'#e4d8c5'),(1,'#f6eee1')]
    col=np.stack([np.interp(tone,[p for p,_ in stops],[lin(c)[i] for _,c in stops]) for i in range(3)],-1)
    def image(name,data,space):
        im=bpy.data.images.new(name,TW,TH,float_buffer=True);im.colorspace_settings.name=space
        im.pixels.foreach_set(np.concatenate([data,np.ones((TH,TW,1))],-1).astype(np.float32).ravel());im.pack();return im
    img=image('weave',col,'Linear Rec.709');hgt=image('height',np.repeat(h[...,None],3,-1),'Non-Color')
    m,n,b_=mat('linen');L=n.links.new
    tc=n.nodes.new('ShaderNodeTexCoord');sp=n.nodes.new('ShaderNodeSeparateXYZ');L(tc.outputs['Object'],sp.inputs[0])
    def math_(op,p,q):
        k=n.nodes.new('ShaderNodeMath');k.operation=op
        for i,z in enumerate((p,q)):
            if hasattr(z,'links'):L(z,k.inputs[i])
            else:k.inputs[i].default_value=z
        return k.outputs[0]
    u=math_('DIVIDE',math_('ADD',sp.outputs[0],X/2),X);v=math_('DIVIDE',math_('ADD',math_('ADD',sp.outputs[1],sp.outputs[2]),D/2+T),D+T)
    cb=n.nodes.new('ShaderNodeCombineXYZ');L(u,cb.inputs[0]);L(v,cb.inputs[1])
    ti=n.nodes.new('ShaderNodeTexImage');ti.image=img;L(cb.outputs[0],ti.inputs[0]);L(ti.outputs[0],b_.inputs['Base Color'])
    th=n.nodes.new('ShaderNodeTexImage');th.image=hgt;L(cb.outputs[0],th.inputs[0])
    bp=node(n,'ShaderNodeBump',Strength=.85,Distance=.022);L(th.outputs[0],bp.inputs['Height']);L(bp.outputs[0],b_.inputs['Normal'])
    b_.inputs['Roughness'].default_value=.92;b_.inputs['Sheen Weight'].default_value=.25
    # rounded corners seen from above, soft padded edges
    cr=.26;ring=[]
    for cx,cy,a0 in((X/2-cr,D/2-cr,0),(-X/2+cr,D/2-cr,90),(-X/2+cr,-D/2+cr,180),(X/2-cr,-D/2+cr,270)):
        for k in range(17):t=math.radians(a0+90*k/16);ring.append((cx+cr*math.cos(t),cy+cr*math.sin(t),math.cos(t),math.sin(t)))
    lv=[];R=.085
    for k in range(9):t=math.pi/2*k/8;lv.append((-R+R*math.sin(t),-R+R*math.cos(t)))
    for k in range(9):t=math.pi/2*k/8;lv.append((-R+R*math.cos(t),-T+R-R*math.sin(t)))
    N=len(ring);vs=[(x_+nx*o,y_+ny*o,z) for o,z in lv for x_,y_,nx,ny in ring]
    fs=[(i*N+k,(i+1)*N+k,(i+1)*N+(k+1)%N,i*N+(k+1)%N) for i in range(len(lv)-1) for k in range(N)]+[tuple(range(N))]
    o=mesh('board',vs,fs,m);o.data.polygons[-1].use_smooth=False
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;bg=w.node_tree.nodes['Background'];bg.inputs[0].default_value=(1,.97,.93,1)
cam=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',cam);sc.collection.objects.link(co);sc.camera=co
if PART=='cork':
    bg.inputs[1].default_value=.42
    area((-4.4,-3.4,4.6),1.6,370,(1,.97,.91));area((4.5,-3.,1.5),3.,34,(1,.93,.82));area((2.5,4,4),2,150,(1,.96,.88))
    tilt=math.radians(12);cam.type='ORTHO';cam.ortho_scale=3.0
    co.location=(0,-10*math.cos(tilt),10*math.sin(tilt));co.rotation_euler=(math.pi/2-tilt,0,0)
else:
    bg.inputs[1].default_value=.50
    area((-12,-4,6),4,1420,(1,.98,.95),(1,0,0));area((6,-10,1.5),7,330,(1,.95,.88),(2,0,0));area((5,4,7),8,640,(1,.98,.94),(3,0,0))
    tilt=math.radians(17);dist=33;view=10.12;cam.type='PERSP';cam.angle=2*math.atan(view/2/(dist-D/2))
    co.location=(0,-dist*math.cos(tilt),-.12+dist*math.sin(tilt));co.rotation_euler=(math.pi/2-tilt,0,0)
sc.render.engine='CYCLES';sc.cycles.samples=S;sc.cycles.use_denoising=PART=='cork';sc.render.film_transparent=True
sc.render.resolution_x=W;sc.render.resolution_y=H;sc.view_settings.view_transform='Standard'
sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA'
sc.render.filepath=os.path.abspath(out);bpy.ops.render.render(write_still=True)
