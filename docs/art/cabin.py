# Renders the Woodland Cabin artwork in assets/cabin. Needs Blender as a Python module (pip install bpy) and numpy.
#   python cabin.py acorn out.png 540 576 160
#   python cabin.py twine out.png 720 500 160
#   python cabin.py shelf out.png 1800 200 96
# The helpers come from daisy-cork.py, next to this file.
import os,sys
PART=sys.argv.pop(1)
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'daisy-cork.py')).read()
exec(src[src.index('import bpy'):src.index('# --- cork')])
import numpy as np
def tube(pts,rad,mat_,res=6):
    c=bpy.data.curves.new('v','CURVE');c.dimensions='3D';c.bevel_depth=1;c.bevel_resolution=res;c.use_fill_caps=True
    s=c.splines.new('NURBS');s.points.add(len(pts)-1);s.use_endpoint_u=True;s.order_u=4
    for p,q,t in zip(s.points,pts,rad):p.co=(*q,1);p.radius=t
    o=bpy.data.objects.new('v',c);sc.collection.objects.link(o);c.materials.append(mat_);s.resolution_u=6;return o
def noisy(name,stops,scale,stretch=(1,1,1),rough=.6,bump=.4,vary=0.,detail=6.):
    m,n,b=mat(name);L=n.links.new
    tc=node(n,'ShaderNodeTexCoord');mp=n.nodes.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=stretch;L(tc.outputs['Object'],mp.inputs[0])
    t=node(n,'ShaderNodeTexNoise',Scale=scale,Detail=detail,Roughness=.65);L(mp.outputs[0],t.inputs['Vector'])
    r=ramp(n,stops);L(t.outputs[0],r.inputs[0]);out=r.outputs[0]
    if vary:
        oi=n.nodes.new('ShaderNodeObjectInfo');h=n.nodes.new('ShaderNodeHueSaturation');mr=n.nodes.new('ShaderNodeMapRange')
        mr.inputs[3].default_value=1-vary;mr.inputs[4].default_value=1+vary;L(oi.outputs['Random'],mr.inputs[0]);L(mr.outputs[0],h.inputs['Value']);L(out,h.inputs['Color']);out=h.outputs[0]
    L(out,b.inputs['Base Color']);b.inputs['Roughness'].default_value=rough
    bp=node(n,'ShaderNodeBump',Strength=bump,Distance=.03);L(t.outputs[0],bp.inputs['Height']);L(bp.outputs[0],b.inputs['Normal']);return m
def lathe(prof,mat_,N=96):
    vs=[(r*math.cos(2*math.pi*k/N),r*math.sin(2*math.pi*k/N),z) for r,z in prof for k in range(N)]
    fs=[(i*N+k,i*N+(k+1)%N,(i+1)*N+(k+1)%N,(i+1)*N+k) for i in range(len(prof)-1) for k in range(N)]
    return mesh('l',vs,fs,mat_)
WU,ZC=3.0,.35
if PART=='acorn':
    # a turned oak plug, and an acorn's cap for a handle
    wood=noisy('plug',[(.3,hx('#7b4a22')),(.5,hx('#ad7238')),(.7,hx('#cd9552'))],3.2,(3.2,3.2,.28),.5,.35)
    lathe([(0,-1.02),(.80,-1.02),(.85,-.99),(.865,-.94),(.97,.17),(.97,.36),(0,.36)],wood)
    CH,R,Z0=.84,1.24,.24
    def dome(t): # t: 0 at the rim, 1 at the crown -> radius and height of the outside
        a=t*math.pi/2;return R*math.cos(a)**.80,Z0+.12+CH*math.sin(a)**1.04
    # The cap: a dome cut into diamonds, each one raised at its lower tip. "cut" says how deep in a groove a point is.
    N,M,AROUND,UP=720,260,17,4.6;vs=[];cut=[];tone=[]
    cell={}
    for i in range(M+1):
        t=i/M*.985;r,z=dome(t);r2,z2=dome(min(1,t+.004));nx,nz=(z2-z),-(r2-r);l=math.hypot(nx,nz) or 1;nx/=l;nz/=l
        up=UP*(t**.94)
        for k in range(N):
            a=k/N;c1=a*AROUND+up;c2=a*AROUND-up;f1=c1%1;f2=c2%1
            e=max(abs(f1-.5),abs(f2-.5))*2;low=((1-f1)+f2)/2          # 1 at a diamond's lower tip
            key=(math.floor(c1)%AROUND,math.floor(c2)%AROUND)
            if key not in cell:cell[key]=random.random()
            fade=min(1,t/.05)*min(1,(1-t)/.10)
            body=(1-e**5)*.052+.050*low*(1-e**8);nn=noise.noise(Vector((math.cos(2*math.pi*a)*r*7,math.sin(2*math.pi*a)*r*7,z*9)))
            h=(body+.012*nn)*fade
            vs.append(((r+nx*h)*math.cos(2*math.pi*a),(r+nx*h)*math.sin(2*math.pi*a),z+nz*h));cut.append(min(1,max(0,(e-.70)/.28))*fade);tone.append(cell[key])
    fs=[(i*N+k,i*N+(k+1)%N,(i+1)*N+(k+1)%N,(i+1)*N+k) for i in range(M) for k in range(N)]
    m,n,b=mat('cap');L=n.links.new
    tc=node(n,'ShaderNodeTexCoord');t1=node(n,'ShaderNodeTexNoise',Scale=6.,Detail=7.,Roughness=.7);L(tc.outputs['Object'],t1.inputs['Vector'])
    r1=ramp(n,[(.28,hx('#6d3d1a')),(.5,hx('#9a602d')),(.72,hx('#c98f50'))]);L(t1.outputs[0],r1.inputs[0])
    at=n.nodes.new('ShaderNodeAttribute');at.attribute_name='tone';hs=n.nodes.new('ShaderNodeHueSaturation');mr=n.nodes.new('ShaderNodeMapRange');mr.inputs[3].default_value=.72;mr.inputs[4].default_value=1.28
    L(at.outputs['Fac'],mr.inputs[0]);L(mr.outputs[0],hs.inputs['Value']);L(r1.outputs[0],hs.inputs['Color'])
    ct=n.nodes.new('ShaderNodeAttribute');ct.attribute_name='cut';mx=n.nodes.new('ShaderNodeMixRGB');mx.inputs[2].default_value=(*hx('#34190a'),1);L(ct.outputs['Fac'],mx.inputs[0]);L(hs.outputs[0],mx.inputs[1]);L(mx.outputs[0],b.inputs['Base Color'])
    b.inputs['Roughness'].default_value=.46;bp=node(n,'ShaderNodeBump',Strength=.35,Distance=.02);L(t1.outputs[0],bp.inputs['Height']);L(bp.outputs[0],b.inputs['Normal'])
    o=mesh('cap',vs,fs,m)
    for nm,val in(('cut',cut),('tone',tone)):o.data.attributes.new(nm,'FLOAT','POINT').data.foreach_set('value',val)
    rim=noisy('rim',[(.3,hx('#4a2611')),(.7,hx('#7d4a22'))],7.,(1,1,1),.55,.4)
    lathe([(.90,Z0+.10),(1.06,Z0+.0),(1.17,Z0-.02),(1.235,Z0+.03),(1.25,Z0+.09),(1.238,Z0+.14)],rim)
    stem=noisy('stem',[(.3,hx('#5b3418')),(.7,hx('#a06a35'))],5.,(3,3,.5),.6,.5)
    top=Z0+.10+CH
    tube([(0,0,top-.10),(-.01,0,top+.06),(.0,-.01,top+.20),(.05,-.02,top+.33),(.13,-.03,top+.43),(.17,-.03,top+.46)],[.17,.12,.085,.08,.095,.10],stem,10)
elif PART=='twine':
    WU,ZC=3.6,-.10
    fibre=noisy('fibre',[(.25,hx('#9a6f3c')),(.5,hx('#d3a868')),(.75,hx('#f3d8a6'))],16.,(1,1,1),.8,.8,.10,8.)
    def rope(path,R,turns,seed=0,fray=0):
        # three strands twisted around the path
        P=[Vector(p) for p in path];n=len(P)
        T=[(P[min(i+1,n-1)]-P[max(i-1,0)]).normalized() for i in range(n)];up=Vector((.13,.2,1)).normalized()
        for j in range(3):
            pts=[];rad=[]
            for i in range(n):
                s=i/(n-1);A=T[i].cross(up)
                A=A.normalized() if A.length>1e-3 else Vector((1,0,0));B=T[i].cross(A).normalized();ph=2*math.pi*(j/3+turns*min(s,1-fray*.7))+seed
                open_=max(0,(s-(1-fray))/fray) if fray else 0
                q=P[i]+(A*math.cos(ph)+B*math.sin(ph))*R*.58*(1+open_*1.9)
                pts.append(tuple(q));rad.append(R*.52*(1-.55*open_)*(1+.05*noise.noise(q*9)))
            tube(pts,rad,fibre,5)
        for k in range(int(5*turns)):       # loose hairs
            i=random.randrange(2,n-3);d=Vector((random.gauss(0,1),random.gauss(0,1),random.gauss(0,1))).normalized()
            a=P[i]+d*R*.8;b_=a+T[i]*random.uniform(.05,.14)+d*random.uniform(.01,.045)
            tube([tuple(a),tuple((a+b_)/2+d*.012),tuple(b_)],[.0065,.005,.002],fibre,2)
    def ring(z,R,rr,ph,wob):
        pts=[]
        for k in range(181):
            a=math.pi*(.94+1.12*k/180);x=R*math.cos(a);pts.append((x,R*math.sin(a),z+.035*x*wob+.012*math.sin(a*3+ph)))
        rope(pts,rr,11,ph)
    rr=.086
    ring(.155,1.075,rr,0,1.0);ring(.0,1.09,rr,2,-.7);ring(-.15,1.075,rr,4,.5)
    kx=.50;ky=-1.13
    def curve(ps,m=70):                        # a smooth path through the given points
        ps=[Vector(p) for p in ps];ps=[2*ps[0]-ps[1]]+ps+[2*ps[-1]-ps[-2]];r=[]
        for k in range(m+1):
            t=k/m*(len(ps)-3);i=min(int(t),len(ps)-4);t-=i;a,b_,c,d=ps[i:i+4]
            r.append(tuple(.5*((2*b_)+(c-a)*t+(2*a-5*b_+4*c-d)*t*t+(3*b_-a-3*c+d)*t**3)))
        return r
    # the end crossing over the turns, the knot, and two frayed tails
    rope(curve([(kx+.40,-.90,.22),(kx+.22,-1.14,.14),(kx,ky-.05,.0),(kx-.03,ky-.02,-.16),(kx,ky+.02,-.24)]),rr*.92,3,1)
    rope(curve([(kx-.13,ky+.02,.16),(kx-.10,ky-.12,.06),(kx+.03,ky-.17,-.02),(kx+.14,ky-.12,-.09),(kx+.12,ky+.03,-.17)]),rr*.95,2.6,3)
    rope(curve([(kx+.02,ky-.12,-.06),(kx-.05,ky-.10,-.24),(kx-.14,ky-.13,-.42),(kx-.17,ky-.15,-.62)]),rr*.84,2.4,2,.30)
    rope(curve([(kx+.05,ky-.12,-.06),(kx+.16,ky-.09,-.22),(kx+.31,ky-.09,-.40),(kx+.42,ky-.10,-.60)]),rr*.84,2.4,5,.30)
elif PART=='shelf':
    # A walnut board. Its grain is painted with numpy as one sheet, folded over the front edge.
    X,D,T=10.,1.30,.43;TW,TH=3600,620
    rng=np.random.default_rng(5)
    def smooth(gx,gy):
        g=rng.random((gy+3,gx+3));y=np.linspace(0,gy,TH);x=np.linspace(0,gx,TW);yi=y.astype(int);xi=x.astype(int)
        f=lambda t:t*t*(3-2*t);fy=f(y-yi)[:,None];fx=f(x-xi)[None]
        return (g[yi][:,xi]*(1-fy)+g[yi+1][:,xi]*fy)*(1-fx)+(g[yi][:,xi+1]*(1-fy)+g[yi+1][:,xi+1]*fy)*fx
    vv,xx=np.meshgrid(np.linspace(0,D+T,TH),np.linspace(0,X,TW),indexing='ij')
    flow=vv+.17*(smooth(7,3)-.5)+.05*(smooth(22,6)-.5)
    ringv=flow*5.2
    for kx,kv,s in((7.62,.20,.062),(2.7,.95,.045),(9.1,.33,.03)):   # knots, with the grain bending around them
        dx=(xx-kx)/2.1;dv=vv-kv;r=np.sqrt(dx*dx+dv*dv);w=np.exp(-(r/(s*2.6))**2)
        ringv=ringv+np.sign(dv)*np.exp(-np.abs(dv)/(s*3.5))*np.exp(-(dx/(s*3.2))**2)*1.3
        ringv=ringv*(1-w)+w*(r*46/ (s/.06));
        if s>.03:pass
    late=.5+.5*np.sin(ringv*2*math.pi);late=late**3
    streak=smooth(26,190)*.6+smooth(70,300)*.4;pores=(smooth(120,330)>.80)*(.4+.6*smooth(40,60))
    tone=np.clip(.50+.34*(smooth(6,4)-.5)+.20*(smooth(14,26)-.5)-.17*late+.46*(streak-.5)-.16*pores,0,1)
    for kx,kv,s in((7.62,.20,.062),(2.7,.95,.045)):
        r=np.sqrt(((xx-kx)/1.35)**2+(vv-kv)**2);tone-=.42*np.exp(-(r/(s*.62))**2)
    lin=lambda h:np.array(hx(h));stops=[(0,'#241006'),(.25,'#4e270e'),(.5,'#82471b'),(.75,'#ad6a2e'),(1,'#d69a50')]
    t=np.clip(tone,0,1);col=np.stack([np.interp(t,[p for p,_ in stops],[lin(c)[i] for _,c in stops]) for i in range(3)],-1)
    img=bpy.data.images.new('grain',TW,TH,float_buffer=True);img.colorspace_settings.name='Linear Rec.709'
    img.pixels.foreach_set(np.concatenate([col,np.ones((TH,TW,1))],-1).astype(np.float32).ravel());img.pack()
    hgt=bpy.data.images.new('height',TW,TH,float_buffer=True);hgt.colorspace_settings.name='Non-Color'
    hgt.pixels.foreach_set(np.repeat(np.clip(.6-.5*late*.4+.5*(streak-.5)-.6*pores,0,1)[...,None],4,-1).astype(np.float32).ravel());hgt.pack()
    m,n,b=mat('walnut');L=n.links.new
    tc=n.nodes.new('ShaderNodeTexCoord');sp=n.nodes.new('ShaderNodeSeparateXYZ');L(tc.outputs['Object'],sp.inputs[0])
    def math_(op,a,c):
        q=n.nodes.new('ShaderNodeMath');q.operation=op
        for i,z in enumerate((a,c)):
            if hasattr(z,'links'):L(z,q.inputs[i])
            else:q.inputs[i].default_value=z
        return q.outputs[0]
    u=math_('DIVIDE',math_('ADD',sp.outputs[0],X/2),X)
    v=math_('DIVIDE',math_('ADD',math_('ADD',sp.outputs[1],sp.outputs[2]),D/2+T),D+T)
    cb=n.nodes.new('ShaderNodeCombineXYZ');L(u,cb.inputs[0]);L(v,cb.inputs[1])
    ti=n.nodes.new('ShaderNodeTexImage');ti.image=img;ti.extension='EXTEND';L(cb.outputs[0],ti.inputs[0]);L(ti.outputs[0],b.inputs['Base Color'])
    th=n.nodes.new('ShaderNodeTexImage');th.image=hgt;th.extension='EXTEND';L(cb.outputs[0],th.inputs[0])
    bp=node(n,'ShaderNodeBump',Strength=.25,Distance=.015);L(th.outputs[0],bp.inputs['Height']);L(bp.outputs[0],b.inputs['Normal'])
    b.inputs['Roughness'].default_value=.52;b.inputs['Coat Weight'].default_value=.10;b.inputs['Coat Roughness'].default_value=.35
    x,y=X/2,D/2;o=mesh('board',[(i*x,j*y,k) for k in(-T,0) for i,j in((-1,-1),(1,-1),(1,1),(-1,1))],[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],m,False)
    d=o.modifiers.new('b','BEVEL');d.width=.055;d.segments=5;d.harden_normals=True
def area(loc,size,e,col,at=(0,0,.4)):
    l=bpy.data.lights.new('a','AREA');l.size=size;l.energy=e;l.color=col;o=bpy.data.objects.new('a',l);sc.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(at)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;bg=w.node_tree.nodes['Background'];bg.inputs[0].default_value=(1,.92,.80,1)
cam=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',cam);sc.collection.objects.link(co);sc.camera=co
if PART=='shelf':
    bg.inputs[1].default_value=.55
    area((-7,-6,8),6,1500,(1,.92,.78),(-1.5,0,0));area((6,-10,2),7,170,(1,.84,.64),(2,0,0));area((3,5,7),9,520,(1,.93,.82),(1,0,0))
    tilt=math.radians(17);dist=33;view=10.12;cam.type='PERSP';cam.angle=2*math.atan(view/2/(dist-D/2))
    tz=-.12;co.location=(0,-dist*math.cos(tilt),tz+dist*math.sin(tilt));co.rotation_euler=(math.pi/2-tilt,0,0)
else:
    bg.inputs[1].default_value=.42
    area((-4.4,-3.4,4.6),1.6,370,(1,.96,.88));area((4.5,-3.,1.5),3.,34,(1,.9,.75));area((2.5,4,4),2,150,(1,.95,.86))
    tilt=math.radians(8);cam.type='ORTHO';cam.ortho_scale=WU if W>=H else WU*H/W
    co.location=(0,-10*math.cos(tilt),ZC/math.cos(tilt)+10*math.sin(tilt));co.rotation_euler=(math.pi/2-tilt,0,0)
sc.render.engine='CYCLES';sc.cycles.samples=S;sc.cycles.use_denoising=True;sc.render.film_transparent=True
sc.render.resolution_x=W;sc.render.resolution_y=H;sc.view_settings.view_transform='Standard'
sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA'
sc.render.filepath=os.path.abspath(out);bpy.ops.render.render(write_still=True)
