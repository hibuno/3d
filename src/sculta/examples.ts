export interface ScultaExample {
  id: string;
  title: string;
  blurb: string;
  code: string;
}

/** Verified against sculta-3d@0.4.7 (strict mode, `WT=ok NM=0`). */
export const EXAMPLES: ScultaExample[] = [
  {
    id:"box", title:"Exploded Box",blurb:"Six faces · animated separation",
    code:`# Scrub Explode to separate the faces
units("mm")
width = 40
depth = 36
height = 32
block = box(width, depth, height)
  | color(0.24, 0.51, 0.96)`,
  },
  {
    id: "spur",
    title: "Spur Gear",
    blurb: "Beveled teeth and a raised hub",
    code: `# Gear parameters
units("mm")
teeth = 20
height = 10
bore = 6
holes = 6

# Build the gear body
wheel = gear(teeth, module=3, h=height)
  | bevel(top_rim, 0.4)
  | add(cyl(11, 6, z0=height/2-1, segs=80)
      | bevel(top_rim, 0.8))
  | cut(cyl(bore, height + 14, segs=64))

# Radial cutouts
def angle(i) = 2 * pi * i / holes
r = teeth * 0.96
wheel = wheel
  | cut(cyl(5.6, height + 4, segs=48), at=[
      (r * cos(angle(i)), r * sin(angle(i)), 0)
      for i in range(holes)])
  | color(1, 0.41, 0.06)`,
  },
  {
    id: "vase",
    title: "Porcelain Vase",
    blurb: "Revolved lathe profile",
    code: `# Turn a closed vessel profile
neck = 13
vase = revolve([
  (20,0), (31,24), (30,40),
  (neck,70), (neck,80), (neck-2,80),
  (neck-2,70), (28,40), (29,24), (18,3)
], segs=96)
  | color(0.31, 0.63, 0.94)`,
  },
  {
    id: "coil",
    title: "Spring",
    blurb: "Helical tube sweep",
    code: `turns = 5
radius = 20
def a(i) = i * pi / 16
spring = tube([
  (radius*cos(a(i)), radius*sin(a(i)), i/3)
  for i in range(32 * turns)
], r=3) | color(0.48, 0.34, 0.92)`,
  },
  {
    id: "knob",
    title: "Control Dial",
    blurb: "Fluted grip and indicator",
    code: `n = 32
def a(i) = 2*pi*i/n
dial = cyl(20, 18, segs=96)
  | cut(cyl(1.4, 22), at=[
    (20*cos(a(i)), 20*sin(a(i)), 0)
    for i in range(n)])
  | color(0.24, 0.27, 0.32)
mark = box(2, 9, 0.5, at=(0,12,9.25))
  | color(1, 0.45, 0.02)`,
  },
  {
    id: "tower",
    title: "Twist Tower",
    blurb: "Stacked, rotated layers",
    code: `layers = 15
twist = 6
tower = union([
  box(28, 28, 1.5)
    | bevel(vertical, 2, segs=4)
    | rot(0, 0, twist*i)
    | move(0, 0, i*2.5)
  for i in range(layers)])
  | color(0.12, 0.68, 0.52)`,
  },
  {
    id: "flange",
    title: "Mounting flange",
    blurb: "Box, through-holes, PBR steel",
    code: `flange = box(4, 2, 0.4)
  | mat("brushed_steel", color=(0.55, 0.68, 0.85), metallic=0.9, roughness=0.25)
  | cut(cyl(0.5, 1))
  | cut(cyl(0.25, 1), at=[(-1.4, -0.5, 0), (-1.4, 0.5, 0), (1.4, -0.5, 0), (1.4, 0.5, 0)])
section(flange, 0.0)`,
  },
  {
    id: "plate",
    title: "Parametric plate (mm)",
    blurb: "Edit w/d/t/inset and re-run",
    code: `units("mm")
w = 90
d = 56
t = 8
inset = 10
plate = box(w, d, t, z0=0)
  | bevel(vertical, 3, segs=2)
  | cut(cyl(4, t * 2), at=[(-(w / 2 - inset), -(d / 2 - inset), 0), (-(w / 2 - inset), d / 2 - inset, 0), (w / 2 - inset, -(d / 2 - inset), 0), (w / 2 - inset, d / 2 - inset, 0)])
  | cut(box(34, 20, t * 2))
  | mat("powder_coat", color=(0.30, 0.42, 0.58), metallic=0.4, roughness=0.45)`,
  },
  {
    id: "enclosure",
    title: "Beveled enclosure",
    blurb: "Bevel then shell — hollow, print-ready",
    code: `enclosure = box(3.0, 2.0, 1.0, z0=0)
  | bevel(vertical, 0.2, segs=3)
  | shell(0.15, open_top=true)
  | mat("anodized_teal", color=(0.18, 0.56, 0.60), metallic=0.7, roughness=0.35)`,
  },
  {
    id: "gears",
    title: "Gear pair (mm)",
    blurb: "Two scene parts, involute gears",
    code: `units("mm")
m = 2.0
z1 = 12
z2 = 24
h = 8.0
cd = m * (z1 + z2) / 2

def ring(n, r, z=0) = [(r * cos(2 * pi * i / n), r * sin(2 * pi * i / n), z) for i in range(n)]

_hole = cyl(2.5, h + 4)
pinion = gear(z1, module=m, h=h, bore=3, z0=0)
  | mat("steel", color=(0.62, 0.68, 0.76), metallic=0.9, roughness=0.25)
wheel = gear(z2, module=m, h=h, bore=4, z0=0)
  | cut(_hole, at=ring(6, 13, h / 2))
  | rot(0, 0, 180 / z2)
  | move(cd, 0, 0)
  | mat("brass", color=(0.82, 0.66, 0.28), metallic=0.88, roughness=0.28)`,
  },
  {
    id: "mug",
    title: "Ceramic mug",
    blurb: "Shell + arc-tube handle",
    code: `_body = cyl(0.5, 1.0, segs=32, z0=0) | shell(0.08, open_top=true)
_handle = arc_tube(center=(0.48, 0, 0.5), rx=0.26, rz=0.28, start=-85, end=85, r=0.065)
mug = _body | add(_handle)
  | mat("terracotta", color=(0.72, 0.36, 0.24), metallic=0.0, roughness=0.72)`,
  },
  {
    id: "bolt",
    title: "Hex bolt + thread",
    blurb: "Helical thread() primitive",
    code: `_head = cyl(0.7, 0.4, segs=6, z0=0)
_shank = thread(0.32, 0.42, 0.16, 6) | align_z0(0.38)
bolt = _head | add(_shank)
  | mat("titanium", color=(0.74, 0.78, 0.84), metallic=0.92, roughness=0.22)`,
  },
];
