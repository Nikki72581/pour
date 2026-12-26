# Renders assets/garden/neck-vine.webp: the stem and two leaves around a Garden bottle's neck.
# python neck-vine.py out.png 540 360 160 0.02   (same arguments as daisy-cork.py)
# The helpers, leaf material, light and camera come from daisy-cork.py, next to this file.
import os
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'daisy-cork.py')).read()
def part(a,b=None):
    i=src.index(a);return src[i:src.index(b,i)] if b else src[i:]
exec(part('import bpy','# --- cork'));exec(part('# --- a sheet','# petal material'));exec(part('# leaf material',"m,n,b=mat('eye')"));exec(part('def leaff','for sgn'))
m,n,b=mat('stem');L=n.links.new
ns=node(n,'ShaderNodeTexNoise',Scale=5.,Detail=3.);tc=node(n,'ShaderNodeTexCoord');L(tc.outputs['Object'],ns.inputs['Vector'])
r=ramp(n,[(.35,hx('#5c8c1e')),(.65,hx('#86b52f'))]);L(ns.outputs[0],r.inputs[0]);L(r.outputs[0],b.inputs['Base Color']);b.inputs['Roughness'].default_value=.33;stem=m
def tube(pts,rad):
    c=bpy.data.curves.new('v','CURVE');c.dimensions='3D';c.bevel_depth=1;c.bevel_resolution=8;c.use_fill_caps=True
    s=c.splines.new('NURBS');s.points.add(len(pts)-1);s.use_endpoint_u=True;s.order_u=4
    for p,q,t in zip(s.points,pts,rad):p.co=(*q,1);p.radius=t
    o=bpy.data.objects.new('v',c);sc.collection.objects.link(o);c.materials.append(stem);s.resolution_u=12
R=1.06;pts=[];rad=[]
for k in range(41):                       # the near half of a ring, a little higher on the right
    a=math.pi*(.93+k/40*1.12);x=R*math.cos(a);y=R*math.sin(a)
    pts.append((x,y,.075*x+.007*math.sin(k*.5)));rad.append(.058+.004*math.sin(k*.9))
tube(pts,rad)
# two short stalks and their leaves, on the right
tube([(.80,-.72,.05),(.92,-.72,.13),(1.0,-.68,.21)],[.04,.032,.026])
tube([(.72,-.82,.04),(.80,-.90,-.04),(.87,-.92,-.12)],[.04,.032,.026])
def put_leaf(at,ang,l,w,roll):
    sheet('l',leaff(l,w,1),40,20,leaf,Matrix.Translation(at)@Matrix.Rotation(math.radians(-ang),4,'Y')@Matrix.Rotation(math.radians(roll),4,'X'),.016)
put_leaf((.97,-.70,.18),40,.86,.25,62)
put_leaf((.84,-.92,-.09),-38,.72,.225,68)
exec(part('# --- light').replace('WU=3.0','WU=3.6'))
