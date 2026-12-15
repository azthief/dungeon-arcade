import * as T from './three.module.js';
import { random, lancet, pennant, sigil, stoneTexture } from './nave-art.js';

const W = 1920,
  H = 1080;
const renderer = new T.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.setSize(W, H, false);
const gl = renderer.getContext();
const vendor = gl.getExtension('WEBGL_debug_renderer_info');
window.driver = vendor ? gl.getParameter(vendor.UNMASKED_RENDERER_WEBGL) : 'WebGL 2';
renderer.debug.onShaderError = (ctx, program, vs, fs) => {
  throw Error(ctx.getShaderInfoLog(vs) + ctx.getShaderInfoLog(fs));
};
const scene = new T.Scene();
scene.background = new T.Color(0x09091d);
const camera = new T.PerspectiveCamera(57, W / H, 0.05, 100);
const mirror = camera.clone();
const pixels = gl.getExtension('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType;
const reflection = new T.WebGLRenderTarget(W / 2, H / 2, { type: pixels });
const target = new T.WebGLRenderTarget(W, H, {
  type: pixels,
  samples: 4,
  generateMipmaps: true,
  minFilter: T.LinearMipmapLinearFilter,
});
target.depthTexture = new T.DepthTexture(W, H);
const smooth = T.MathUtils.smoothstep;
const v = (x, y, z) => new T.Vector3(x, y, z);
const uniforms = {
  clock: { value: 0 },
  heat: { value: 0 },
  released: { value: 0 },
  glory: { value: 0 },
  flared: { value: 0 },
  stone: { value: stoneTexture() },
  mirrorMap: { value: reflection.texture },
  reflected: { value: new T.Matrix4() },
};
const common = `
  uniform float clock, heat, released, glory, flared;
  varying vec3 world;
  float noise(vec2 p){return fract(sin(dot(p,vec2(13.343,51.09)))*46513.937);}
  vec3 mist(vec3 c) {
    float l=distance(world,cameraPosition);
    float q=exp(-.00037*l*l);
    return mix(vec3(.022,.031,.067)+.007*max(world.y,0.)*vec3(.43,.65,1.),c,q);
  }
`;
const vertex = `
  varying vec3 world, norm, base;
  varying vec2 st;
  void main(){
    mat4 m=modelMatrix;
    base=vec3(1.);
    #ifdef USE_INSTANCING
      m=m*instanceMatrix;
      base=instanceColor;
    #endif
    world=(m*vec4(position,1.)).xyz;
    vec3 s=vec3(dot(m[0].xyz,m[0].xyz),dot(m[1].xyz,m[1].xyz),dot(m[2].xyz,m[2].xyz));
    norm=normalize(mat3(m)*(normal/s)); st=uv;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }
`;
function paint(fragment, extras = {}) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { ...uniforms, ...extras },
    vertexShader: vertex,
    fragmentShader: common + `varying vec3 norm,base;varying vec2 st;` + fragment,
  });
}
const lighting = `
  uniform sampler2D stone;
  vec3 lit(vec3 n,vec3 tint,vec3 grain,float gold) {
    vec3 view=normalize(cameraPosition-world);
    vec3 sun=normalize(vec3(-.6,.7,-.32));
    vec3 fill=vec3(.059,.071,.14)+vec3(.18,.28,.52)*max(0.,dot(n,sun));
    float fres=pow(1.-clamp(dot(view,n),0.,1.),3.);
    float z=max(world.z,0.);
    float side=sign(world.x);
    vec3 wick=vec3(4.86*side,3.76,1.6+6.6*max(0.,floor((z-1.6)/6.6+.5)));
    vec3 dl=wick-world;
    vec3 vl=normalize(dl);
    float w=5.8/(1.+dot(dl,dl))*(.98+.075*sin(wick.z+clock*17.));
    vec3 warm=vec3(1.,.367,.072)*w;
    vec3 wall=vec3(8.1*side,7.5,4.9+6.6*max(0.,floor((z-4.9)/6.6+.5)))-world;
    vec3 moon=vec3(.12,.54,1.)*(15./(5.+dot(wall,wall)));
    vec3 a=vec3(0.,5.,2.1)-world;
    vec3 seal=(vec3(1.,.081,.008)*(.37+heat*1.25)+glory*vec3(3.1,1.5,.38))*16./(4.+dot(a,a));
    fill+=warm*(.32+.68*max(dot(n,vl),0.));
    fill+=moon*(.27+max(dot(n,normalize(wall)),0.));
    fill+=seal*(.12+max(dot(n,normalize(a)),0.));
    fill*=mix(.59,1.,smoothstep(0.,1.5,abs(world.y)));
    fill+=vec3(1.,.43,.08)*gold*(.09+.33*fres);
    float spec=pow(max(0.,dot(n,normalize(view+vl))),22.);
    float blue=pow(max(0.,dot(n,normalize(view+sun))),25.);
    vec3 sparkle=(spec*warm+vec3(.74,.82,1.)*blue)*(.12+gold*.9);
    float crack=smoothstep(.004,.018,abs(grain.g+.18*grain.r-.52));
    float grainy=.32+.68*grain.x+.6*grain.y+.24*(grain.z-.5);
    return tint*fill*grainy*(.77+.23*crack)+sparkle+fres*vec3(.047,.067,.10);
  }
`;
const masonry = paint(
  lighting +
    `
  void main(){
    vec3 n=normalize(norm);
    vec2 p=world.xy+.38*world.zy;
    if(abs(n.x)>.72) p=world.zy;
    if(abs(n.y)>.72) p=world.xz;
    vec3 grain=texture2D(stone,p*.16).rgb;
    n=normalize(n+(grain-.5)*.10);
    float gold=smoothstep(.11,.32,base.r-base.b);
    vec3 c=lit(n,base,grain,gold);
    if(world.z<.63 && world.z>-.2) c*=.71;
    gl_FragColor=vec4(mist(c),1.);
  }
`
);
const floorMaterial = paint(
  lighting +
    `
  uniform sampler2D mirrorMap;
  uniform mat4 reflected;
  void main(){
    vec2 p=world.xz;
    vec3 g=texture2D(stone,p*.18).rgb;
    float x=abs(p.x);
    vec2 tile=vec2(p.x,p.y)*.84;
    vec2 cell=abs(fract(tile)-.5);
    float border=max(cell.x,cell.y);
    float tileNoise=noise(floor(tile));
    float seam=1.-smoothstep(.486,.5,border);
    vec3 tint=(.59+.26*tileNoise)*vec3(.31,.28,.4);
    tint+=smoothstep(.475,.482,border)*(.26+.09*tileNoise);
    float band=abs(x-2.25);
    float braid=abs(band-.085*(.5+.5*cos(p.y*14.)));
    float strip=1.-smoothstep(.01,.025,braid);
    strip=max(strip,1.-smoothstep(.014,.037,abs(band-.147)));
    vec2 cp=vec2(p.x,mod(p.y+8.,16.)-8.);
    float radius=length(cp),a=atan(cp.x,cp.y);
    float rosette=abs(radius-1.18-.31*cos(a*12.));
    float motif=1.-smoothstep(.012,.037,rosette);
    motif=max(motif,1.-smoothstep(.008,.028,abs(radius-1.63)));
    float mat=1.-smoothstep(2.46,2.5,x);
    tint=mix(tint,vec3(.36,.037,.085)*(.45+.8*g.r),mat);
    float inlay=max(strip,motif);
    tint=mix(tint,vec3(.89,.55,.22),inlay);
    vec4 fr=reflected*vec4(world,1.);
    vec2 q=fr.xy/fr.w*.5+.5;
    float v=1.-abs(normalize(cameraPosition-world).y);
    vec2 warp=(g.xz-.5)*.009;
    vec3 ref=texture2D(mirrorMap,q+warp).rgb;
    vec3 col=lit(vec3(0,1,0),tint,g,inlay);
    col+=ref*(.25+.32*v)*mix(.96,.25,mat);
    col*=mix(.23,1.,max(mat,seam));
    col+=vec3(1.,.46,.09)*glory*3.*exp(-.075*p.y*p.y-.14*p.x*p.x);
    float depth=abs(mod(p.y+1.70,6.6)-3.30);
    float pillar=length(vec2(x-6.45,depth));
    float bowl=length(vec2(x-4.86,depth));
    col*=mix(.22,1.,smoothstep(.62,2.1,pillar));
    col*=mix(.16,1.,smoothstep(.45,1.18,bowl));
    col*=mix(.42,1.,smoothstep(.01,1.29,p.y));
    gl_FragColor=vec4(mist(col),1.);
  }
`
);

const stained = paint(
  `
  uniform sampler2D glass;
  void main(){
    vec4 p=texture2D(glass,st);
    if(p.a<.4)discard;
    vec3 c=p.rgb*p.rgb*vec3(1.25,1.92,2.15);
    if(mod(floor(world.z/6.6),3.)==1.) c=mix(c,c.brg,.64);
    gl_FragColor=vec4(mist(c),1.);
  }
`,
  { glass: { value: lancet() } }
);
const banner = paint(
  lighting +
    `
  uniform sampler2D textile;
  void main(){
    vec4 col=texture2D(textile,st);
    if(col.a<.55) discard;
    vec3 c=lit(normalize(norm),col.rgb,texture2D(stone,st).rgb,.04);
    gl_FragColor=vec4(mist(c+col.rgb*.17),1.);
  }
`,
  { textile: { value: pennant() } }
);
const eclipse = paint(
  `
  uniform sampler2D sigil;
  void main(){
    vec4 color=texture2D(sigil,st);
    if(color.a<.35) discard;
    float r=distance(st,vec2(.5));
    vec3 c=pow(color.rgb,vec3(1.55))*(.94+1.3*heat);
    c+=vec3(1.,.12,.006)*(.62+heat*1.9)*color.r*color.r;
    c+=vec3(5.,1.1,.14)*exp(-abs(r-.21)*76.)*(1.+heat);
    gl_FragColor=vec4(c+vec3(.012,.004,.015),1.);
  }
`,
  { sigil: { value: sigil() } }
);
const luminous = paint(`void main(){gl_FragColor=vec4(base*(2.2+heat*.6),1.);}`);
const horizon = paint(`void main(){gl_FragColor=vec4(vec3(8.,4.6,1.4)*(1.+2.*glory),1.);}`);

// Static architecture is batched by primitive and finish. The two doors
// retain separate local coordinate systems and hinges.
const stone = 0x544861,
  iron = 0x302438,
  basalt = 0x191528,
  pale = 0x9487a2,
  gilt = 0xc99144,
  umber = 0x754438,
  copper = 0xaf542b,
  dark = 0x19121f,
  oak = 0x591f28;
const cube = new T.BoxGeometry(),
  face = new T.PlaneGeometry(),
  cylinder = new T.CylinderGeometry(1, 1, 1, 12),
  flute = new T.CylinderGeometry(1, 1, 1, 8),
  taper = new T.CylinderGeometry(0.08, 1, 1, 8),
  diamond = new T.OctahedronGeometry(1);
const temp = new T.Object3D();
function construction(root) {
  const groups = new Map();
  function part(geom, mat, color, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
    const key = geom.uuid + mat.uuid;
    if (!groups.has(key)) groups.set(key, { geom, mat, items: [] });
    temp.position.set(x, y, z);
    temp.scale.set(sx, sy, sz);
    temp.rotation.set(rx, ry, rz, 'YXZ');
    temp.updateMatrix();
    groups.get(key).items.push([temp.matrix.clone(), new T.Color(color).convertLinearToSRGB()]);
  }
  function box(x, y, z, w, h, d, color, turn = 0, angle = 0) {
    part(cube, masonry, color, x, y, z, w, h, d, 0, turn, angle);
  }
  function rod(x, y, z, r, h, color) {
    part(cylinder, masonry, color, x, y, z, r, h, r);
  }
  function trim(x1, y1, x2, y2, z, r, color, turn = 0, anchor = 0) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const mid = (x1 + x2) * 0.5;
    part(
      flute,
      masonry,
      color,
      anchor + mid * Math.cos(turn),
      (y1 + y2) * 0.5,
      z - mid * Math.sin(turn),
      r,
      len + 0.04,
      r,
      0,
      turn,
      -Math.atan2(x2 - x1, y2 - y1)
    );
  }
  function arch(center, z, y, w, h, r, color, turn = 0) {
    for (const sign of [-1, 1]) {
      let x0 = sign * w,
        y0 = y;
      for (let j = 1; j <= 16; j++) {
        const t = j / 16;
        const x = sign * w * (1 - t * t),
          yy = y + h * (1.63 * t - 0.63 * t * t);
        trim(x0, y0, x, yy, z, r, color, turn, center);
        x0 = x;
        y0 = yy;
      }
    }
  }
  function finish() {
    for (const { geom, mat, items } of groups.values()) {
      const batch = new T.InstancedMesh(geom, mat, items.length);
      items.forEach(([x, col], i) => {
        batch.setMatrixAt(i, x);
        batch.setColorAt(i, col);
      });
      root.add(batch);
    }
  }
  return { part, box, rod, trim, arch, finish };
}
const { part, box, rod, trim, arch, finish } = construction(scene);
const ground = new T.Mesh(new T.PlaneGeometry(25, 65), floorMaterial);
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, 0, 26);
scene.add(ground);

// A row of clustered shafts and fan-vaulted bays on either side of the rood.
const flames = [];
function brazier(x, z) {
  rod(x, 0.25, z, 0.51, 0.5, basalt);
  rod(x, 0.57, z, 0.42, 0.12, gilt);
  rod(x, 1.73, z, 0.18, 2.3, iron);
  for (const y of [0.82, 1.02, 2.48, 2.8]) rod(x, y, z, 0.28, 0.13, gilt);
  part(taper, masonry, iron, x, 2.97, z, 0.55, 0.74, 0.55, Math.PI);
  rod(x, 3.31, z, 0.61, 0.14, gilt);
  for (let k = 0; k < 8; k++) {
    const a = (Math.PI * k) / 4;
    part(taper, masonry, iron, x + 0.51 * Math.cos(a), 3.58, z + 0.51 * Math.sin(a), 0.09, 0.8, 0.09);
  }
  for (const dir of [-1, 1]) {
    // Paired bronze griffin wings holding each bowl.
    const rib = (u, y, b, h, r, col) => trim(x + dir * u, y, x + dir * b, h, z + 0.09, r, col);
    rib(0.13, 1.84, 0.53, 2.32, 0.075, iron);
    rib(0.53, 2.32, 0.72, 2.98, 0.065, umber);
    rib(0.72, 2.98, 0.41, 3.16, 0.053, gilt);
    for (let j = 0; j < 4; j++) {
      rib(0.2, 1.82 + j * 0.138, 0.69 - j * 0.064, 2.7 + j * 0.14, 0.059, j % 2 ? copper : gilt);
    }
    part(diamond, masonry, gilt, x + dir * 0.66, 2.81, z + 0.08, 0.117, 0.38, 0.13);
    part(diamond, masonry, oak, x + dir * 0.66, 2.81, z + 0.16, 0.063, 0.24, 0.094);
  }
  for (const y of [1.27, 1.46, 2, 2.21, 3.18]) rod(x, y, z, y < 3 ? 0.219 : 0.49, 0.043, iron);
  part(diamond, masonry, gilt, x, 2.27, z + 0.25, 0.23, 0.54, 0.16);
  part(diamond, masonry, iron, x, 2.28, z + 0.36, 0.152, 0.394, 0.07);
  part(diamond, luminous, 0xff2305, x, 2.29, z + 0.409, 0.088, 0.244, 0.04);
  part(diamond, masonry, iron, x, 3.28, z + 0.573, 0.12, 0.24, 0.066);
  part(diamond, masonry, gilt, x, 3.28, z + 0.61, 0.079, 0.15, 0.06);
  flames.push(v(x, 3.82, z));
}
function column(x, z, large = false) {
  const s = large ? 1.23 : 1;
  box(x, 0.4, z, 1.75 * s, 0.8, 1.75 * s, basalt);
  for (const [y, r, h, color] of [
    [0.8, 1.14, 0.19, gilt],
    [1.01, 1.02, 0.23, stone],
    [1.27, 0.96, 0.24, pale],
    [1.48, 0.91, 0.14, gilt],
    [5.45, 0.95, 0.2, gilt],
    [5.74, 1.08, 0.32, stone],
    [5.95, 1.15, 0.15, gilt],
    [10.2, 1, 0.25, gilt],
    [10.53, 1.23, 0.36, stone],
  ])
    rod(x, y, z, r * s, h, color);
  rod(x, 6, z, 0.69 * s, 10, iron);
  for (let k = 0; k < 10; k++) {
    const a = (k * Math.PI) / 5,
      xx = x + 0.68 * s * Math.cos(a),
      zz = z + 0.68 * s * Math.sin(a);
    part(flute, masonry, k % 2 ? stone : pale, xx, 6, zz, 0.151 * s, 9.7, 0.151 * s);
    part(taper, masonry, gilt, xx, 4.93, zz, 0.19, 1.13, 0.19, Math.PI);
    part(taper, masonry, umber, xx, 9.3, zz, 0.2, 1.8, 0.2, Math.PI);
  }
}
for (const side of [-1, 1]) {
  const x = side * 6.45;
  box(side * 8.9, 9, 28, 0.72, 18, 56, iron);
  for (const y of [0.6, 2.3, 2.55, 12.5, 13.1, 16]) box(side * 8.3, y, 28, 0.48, 0.26, 56, y === 2.55 ? gilt : stone);
  for (let i = 0; i < 8; i++) {
    const z = 1.6 + i * 6.6,
      mid = z + 3.3;
    column(x, z, i === 0);
    brazier(4.86 * side, z);
    for (const [dx, r, color] of [
      [0, 0.44, iron],
      [-0.42, 0.17, pale],
      [-0.6, 0.07, gilt],
    ]) {
      arch(x + dx * side, mid, 5.86, 3.29, 3.06, r, color, Math.PI / 2);
    }
    // Stained-glass lancets above the side galleries.
    part(face, stained, 0xffffff, 8.24 * side, 7.36, mid, 4.64, 9.46, 1, 0, (-Math.PI / 2) * side);
    arch(8.14 * side, mid, 9.72, 2.26, 2.56, 0.15, stone, Math.PI / 2);
    for (const dir of [-1, 1]) rod(8.1 * side, 6.13, mid + dir * 2.3, 0.16, 7.2, pale);
    // Secondary clerestory, seen on the high banks.
    part(face, stained, 0xffffff, 8.15 * side, 15.31, mid, 3.36, 5.9, 1, 0, (-Math.PI / 2) * side);
    box(x, 12.5, z, 1.1, 4.3, 1.1, basalt);
    for (const dir of [-1, 1]) {
      arch(0, mid, 10.38, 7.1, 6.41, 0.13, pale, dir * 0.47);
    }
    if (i % 2 === 0) {
      box(side * 5.61, 10.22, z, 2.82, 0.09, 0.11, gilt);
      part(diamond, masonry, gilt, 4.14 * side, 10.22, z, 0.26, 0.18, 0.19);
      part(face, banner, 0xffffff, 5.31 * side, 7.87, z + 0.26, 1.78, 4.65, 1, 0, -0.25 * side);
    }
  }
  for (let r = 0; r < 5; r++) {
    const t = (r + 0.5) / 5;
    const y = 10.6 + 6.7 * (1.63 * t - 0.63 * t * t);
    const dy = 6.7 * (1.63 - 1.26 * t),
      dx = 12.9 * t;
    box(
      6.45 * (1 - t * t) * side,
      y + 0.48,
      27,
      Math.hypot(dx, dy) / 5 + 0.08,
      0.58,
      58,
      iron,
      0,
      -side * Math.atan2(dy, dx)
    );
  }
}
for (let j = 0; j < 8; j++) {
  const z = 1.6 + 6.6 * j;
  arch(0, z, 10.4, 6.46, 6.72, 0.42, stone);
  arch(0, z + 0.37, 10.4, 6.42, 6.62, 0.18, umber);
  arch(0, z + 0.52, 10.39, 6.36, 6.51, 0.065, gilt);
  part(diamond, masonry, gilt, 0, 16.75, z, 0.61, 1.1, 0.61);
}
// The sanctuary wall and its five recessed orders.
const jamb = 4.28;
for (const side of [-1, 1]) {
  box(side * 8.41, 9, -0.95, 8.25, 20, 1.85, iron);
  for (const [r, y, h, color] of [
    [0.41, 5.08, 10.16, umber],
    [0.26, 5.3, 10.6, pale],
    [0.14, 5.44, 10.88, gilt],
  ]) {
    const x = side * (4.76 + r * 0.96);
    rod(x, y, 0.54, r, h, color);
  }
  for (let i = 0; i < 4; i++) {
    const x = side * (4.67 + i * 0.26);
    part(taper, masonry, i % 2 ? gilt : stone, x, 11.2 + i * 0.4, 0.57, 0.29, 4.3, 0.29);
  }
  part(face, banner, 0xffffff, 6.69 * side, 7.1, 0.63, 2.14, 5.63, 1);
}
box(0, 15.4, -0.95, 10, 8.9, 1.85, basalt);
for (let j = 0; j < 5; j++) {
  const color = [gilt, iron, pale, umber, gilt][j];
  arch(0, 0.32 + j * 0.18, 9.98, 4.29 + 0.32 * j, 4.54 + 0.34 * j, j % 2 ? 0.21 : 0.13, color);
}
box(0, 10.96, -0.31, 8.75, 0.7, 1.1, iron);
box(0, 10.76, 0.61, 8.7, 0.14, 0.23, gilt);
for (let k = 0; k < 16; k++) {
  const a = (k * Math.PI) / 8;
  const xx = Math.cos(a),
    yy = Math.sin(a);
  part(
    diamond,
    masonry,
    k % 2 ? gilt : umber,
    xx * 1.09,
    12.57 + yy * 1.09,
    0.44,
    0.105,
    0.36,
    0.16,
    0,
    0,
    a - Math.PI / 2
  );
  trim(
    xx * 0.92,
    12.57 + yy * 0.92,
    Math.cos(a + Math.PI / 8) * 0.92,
    12.57 + Math.sin(a + Math.PI / 8) * 0.92,
    0.42,
    0.059,
    gilt
  );
}
for (const side of [-1, 1]) {
  for (let k = 0; k < 4; k++) {
    trim(side * (1.1 + 0.07 * k), 12.65 - 0.19 * k, side * (1.87 + 0.45 * k), 12.61 - 0.44 * k, 0.34, 0.077, umber);
    trim(side * (1.87 + 0.45 * k), 12.61 - 0.44 * k, side * (1.76 + 0.45 * k), 12.87 - 0.43 * k, 0.34, 0.036, gilt);
  }
}
part(diamond, masonry, gilt, 0, 12.57, 0.46, 0.56, 0.79, 0.23);
part(diamond, masonry, basalt, 0, 12.57, 0.63, 0.41, 0.64, 0.15);
part(diamond, luminous, 0xca3910, 0, 12.57, 0.72, 0.21, 0.42, 0.11);
part(face, horizon, 0xffffff, 0, 5.6, -5, 22, 20, 1);
finish();

const doors = [];
for (const side of [-1, 1]) {
  // Hinge on the foremost edge so carved mouldings clear the meeting stile.
  const hinge = new T.Group();
  hinge.position.set(side * jamb, 0, 0.99);
  scene.add(hinge);
  const leaf = new T.Group();
  leaf.position.z = -0.99;
  hinge.add(leaf);
  doors.push({ hinge, side });
  const { box, rod, part, arch, trim, finish } = construction(leaf);
  const dir = -side,
    cx = (dir * jamb) / 2;
  box(cx, 5.47, 0, jamb, 10.94, 0.61, dark);
  for (let n = 0; n < 8; n++) {
    const x = dir * (0.27 + n * 0.535);
    box(x, 5.43, 0.325, 0.51, 10.86, 0.14, n % 2 ? oak : 0x341421);
    box(x - 0.23, 5.43, 0.405, 0.024, 10.86, 0.05, umber);
  }
  for (const i of [0.14, 0.44, 3.83, 4.17]) {
    const x = dir * i;
    box(x, 5.43, 0.45, 0.22, 10.86, 0.18, iron);
    box(x, 5.44, 0.56, 0.06, 10.86, 0.07, gilt);
    for (let j = 0; j < 15; j++) part(diamond, masonry, gilt, x, 0.4 + j * 0.71, 0.62, 0.085, 0.13, 0.09);
  }
  for (const y of [0.4, 2.11, 5.01, 8.18, 10.13]) {
    box(cx, y, 0.486, 4.17, 0.36, 0.22, basalt);
    for (const delta of [-0.175, 0.175]) box(cx, y + delta, 0.61, 4.08, 0.054, 0.045, gilt);
    for (let k = 0; k < 7; k++) part(diamond, masonry, gilt, dir * (0.25 + k * 0.62), y, 0.615, 0.087, 0.091, 0.072);
    for (const s of [-1, 1]) {
      trim(dir * 0.32, y, dir * 1.25, y + s * 0.61, 0.58, 0.076, copper);
      trim(dir * 1.25, y + s * 0.61, dir * 2.2, y, 0.56, 0.053, gilt);
    }
    part(diamond, masonry, gilt, dir * 0.79, y, 0.653, 0.28, 0.51, 0.14);
  }
  for (let j = 0; j < 3; j++) {
    const x = dir * (1.05 + 1.08 * j);
    arch(x, 0.474, 8.84, 0.53, 1.12, 0.055, gilt);
    arch(x, 0.49, 6.84, 0.48, 1.03, 0.053, umber);
    box(x, 6.6, 0.44, 0.18, 4.4, 0.05, umber);
    for (const y of [1.28, 8.89, 6.94, 3.56]) {
      part(diamond, masonry, gilt, x, y, 0.51, 0.21, 0.53, 0.085);
      part(diamond, masonry, dark, x, y, 0.56, 0.126, 0.36, 0.08);
    }
  }
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const u = 2.92 - k * 0.24;
      trim(dir * 0.4, 5.08 + s * (u + 0.68), dir * (3.44 + k * 0.21), 5.08 + s * (1.65 - k * 0.34), 0.64, 0.057, gilt);
      trim(dir * 0.55, 5.08 + s * u, dir * 2.59, 5.08 + s * (0.99 - 0.27 * k), 0.641, 0.12, umber);
    }
  }
  for (const d of [2.5, 2.63, 2.78, 3.26]) {
    let x0 = dir * jamb,
      y0 = 5.08 - d;
    for (let k = 1; k <= 42; k++) {
      const a = (k * Math.PI) / 42;
      const x = dir * (jamb - d * Math.sin(a)),
        y = 5.08 - d * Math.cos(a);
      trim(x0, y0, x, y, 0.72, d === 2.63 ? 0.14 : 0.048, d === 2.63 ? iron : gilt);
      x0 = x;
      y0 = y;
      if (k % 3 === 0) part(diamond, masonry, gilt, x, y, 0.82, 0.085, 0.152, 0.085);
    }
  }
  box(dir * 4.23, 5.38, 0.604, 0.024, 10.76, 0.079, gilt);
  finish();
}
const seal = new T.Mesh(new T.PlaneGeometry(5.14, 5.14), eclipse);
seal.position.set(0, 5.08, 0.81);
scene.add(seal);
const rim = new T.Mesh(new T.TorusGeometry(2.38, 0.068, 10, 96), new T.MeshBasicMaterial({ color: 0xfc8b3c }));
rim.position.set(0, 5.08, 0.83);
scene.add(rim);

// Bloom sources are real scene geometry. Occlusion is resolved before the
// lens pass, including in the reflected view beneath the paving.
function lightPlane(x, y, z, w, h, shape, angle = 0, flip = 1) {
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: { ...uniforms, kind: { value: shape }, phase: { value: x + z } },
    vertexShader: `
      varying vec2 st; varying vec3 world;
      void main() {
        st=uv;
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:
      common +
      `
      varying vec2 st;uniform float kind,phase;
      void main(){
        vec2 p=st*2.-1.;
        float r=length(p);
        vec3 fire=vec3(1.,.23,.018);
        vec3 c=vec3(0.);
        if(kind<.5){
          float y=st.y;
          float t=clock*8.+phase;
          p.x+=sin(6.*y+t)*.16*y+sin(13.*y-t*.7)*.21*y*y;
          float d=abs(p.x)*1.42+y*.46+.29*y*y-.07*sin(11.*y+t)+.055*cos(14.*p.x-y*8.+t);
          float flame=(1.-smoothstep(.54,.79,d))*smoothstep(0.,.15,y);
          c=(fire*2.7+vec3(3.,2.9,.74)*(1.-smoothstep(.14,.45,d)))*flame;
        } else if(kind<1.5){
          float wobble=.95+.15*sin(clock*11.+phase);
          c=vec3(1.,.24,.033)*pow(max(0.,1.-r),4.)*1.06*wobble;
        } else if(kind<2.5){
          float dust=.7+.22*sin(26.*p.y)+.14*sin(68.*p.y+.8);
          float k=pow(max(0.,1.-p.y*p.y),3.)*pow(max(0.,1.-p.x*p.x),.8);
          c=vec3(.072,.153,.36)*k*dust*smoothstep(.14,3.2,abs(world.x));
        } else if(kind<3.5){
          c=vec3(1.,.07,.008)*pow(max(0.,1.-r),2.)*(.34+heat*.45)*smoothstep(.16,.24,r);
        } else {
          c=vec3(1.,.79,.26)*(1.55*glory+heat*.023)*exp(-abs(p.x)*9.)*(1.-smoothstep(.4,1.,abs(p.y)));
        }
        gl_FragColor=vec4(c*smoothstep(.18,2.,distance(cameraPosition,world)),1.);
      }`,
  });
  const mesh = new T.Mesh(face, material);
  mesh.position.set(x, y, z);
  mesh.rotation.z = angle;
  mesh.scale.set(w * flip, h, 1);
  scene.add(mesh);
  return mesh;
}
for (const p of flames) {
  lightPlane(p.x, p.y + 0.21, p.z, 1.18, 1.57, 0);
  lightPlane(p.x, p.y, p.z, 5.1, 5.1, 1);
  for (const s of [-1, 1]) lightPlane(p.x + s * 0.23, p.y + 0.04, p.z + 0.14, 0.56, 1.21, 0, s * 0.27);
}
for (let i = 0; i < 8; i++) {
  const side = i % 3 === 0 ? -1 : 1;
  lightPlane(2.57 * side, 6.15, 4.9 + 6.6 * i, 14, 3.53, 2, side * 0.67);
}
const emberAura = lightPlane(0, 5.08, 1.02, 11.2, 11.2, 3);
lightPlane(0, 5.08, 1.03, 4.9, 11.3, 4);

function embers(release) {
  const geom = new T.BufferGeometry();
  const count = release ? 1100 : 2100;
  const attrs = [];
  for (let i = 0; i < count; i++) {
    const a = random() * Math.PI * 2;
    attrs.push(
      ...(release
        ? [Math.cos(a), Math.sin(a), random(), random()]
        : [(random() - 0.5) * 14, random() * 12, random() * 51, random()])
    );
  }
  geom.setAttribute('init', new T.Float32BufferAttribute(attrs, 4));
  geom.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(count * 3), 3));
  const mat = new T.ShaderMaterial({
    uniforms: { ...uniforms, burst: { value: release ? 1 : 0 } },
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec4 init;uniform float clock,burst;
      varying float strength,hue;varying vec2 dir;
      void main(){
        float seed=init.w;
        vec3 p=init.xyz;
        if(burst>.5){
          float age=max(0.,clock-1.815-init.z*.18);
          p=vec3(0.,5.08,.99)+vec3(init.xy*(1.27+seed*1.03+age*(3.+init.z*11.)),age*seed*9.);
          p.y-=7.*age*age;
          strength=step(.004,age)*max(0.,1.-age*.97)*2.;
        }else{
          p.y+=clock*(.37+.66*seed);
          p.x+=.32*sin(4.*clock*seed+init.y);
          p.z-=.36*clock;
          strength=.46+.49*sin(init.x*44.+init.y*12.+clock*11.);
        }
        vec4 clip=projectionMatrix*viewMatrix*vec4(p,1.);
        strength*=smoothstep(.42,2.,clip.w);
        hue=seed;
        dir=normalize(clip.xy+.0001);
        gl_PointSize=clamp((41.+seed*60.)/max(.1,clip.w),1.,58.);
        gl_Position=clip;
      }`,
    fragmentShader: `
      varying float strength,hue;varying vec2 dir;
      void main(){
        vec2 p=(gl_PointCoord-.5)*2.;
        vec2 a=vec2(dot(p,vec2(dir.x,-dir.y)),dot(p,dir.yx));
        float glow=exp(-a.x*a.x*3.5-a.y*a.y*34.);
        gl_FragColor=vec4(mix(vec3(1.,.18,.018),vec3(1.,.82,.36),hue)*glow*strength,1.);
      }`,
  });
  const sparks = new T.Points(geom, mat);
  sparks.frustumCulled = false;
  scene.add(sparks);
}
embers(false);
embers(true);

const finishScene = new T.Scene(),
  ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2);
ortho.position.z = 1;
const samples = 12;
const integrated = new T.WebGLRenderTarget(W, H, { type: pixels, depthBuffer: false });
const lens = new T.ShaderMaterial({
  depthWrite: false,
  depthTest: false,
  transparent: true,
  blending: T.AdditiveBlending,
  uniforms: {
    ...uniforms,
    depthMap: { value: target.depthTexture },
    source: { value: target.texture },
    sun: { value: new T.Vector2() },
  },
  vertexShader: `varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy*2.,0.,1.);}`,
  fragmentShader:
    `
    varying vec2 st; uniform sampler2D source,depthMap;
    uniform float glory,flared,clock,heat;
    uniform vec2 sun;
    vec3 level(vec2 p,float l){return textureLod(source,p,l).rgb;}
    void main(){
      vec2 uv=st;
      vec2 p=(uv-.5)*vec2(1.77,1.);
      vec3 c=level(uv,0.);
      float z=1.-texture2D(depthMap,uv).r;
      float ao=0.,line=0.;
      for(int i=0;i<12;i++){
        float l=float(i),r=2.39996*l;
        vec2 d=vec2(cos(r)*.000521,sin(r)*.000926);
        float dz=1.-texture2D(depthMap,uv+d*(1.8+l*.93)).r-z;
        ao+=smoothstep(.02,.11,dz/z)*(1.-smoothstep(.18,.78,dz/z));
        line+=smoothstep(.051,.24,(1.-texture2D(depthMap,uv+d*1.45).r-z)/z);
      }
      c*=max(.15,1.-ao*.088-line*.074);
      vec3 glow=vec3(0.);
      for(int i=2;i<=7;i++){
        float n=float(i);
        vec2 d=exp2(n)*vec2(.00034,.00060);
        vec3 avg=.25*(level(uv+d,n)+level(uv-d,n)+level(uv+vec2(d.x,-d.y),n)+level(uv+vec2(-d.x,d.y),n));
        glow+=max(avg-.46,0.)*.084;
      }
      c+=glow;
      vec2 a=(uv-sun)*vec2(1.778,1.);
      float streak=exp(-abs(a.y)*219.)+.36*exp(-abs(a.y)*46.);
      c+=vec3(1.,.21,.033)*streak*exp(-3.5*abs(a.x))*(.08+heat*.28+glory*2.2);
      float angle=atan(a.y,a.x);
      float rays=pow(.5+.5*cos(angle*37.+sin(18.*angle+clock)),6.);
      c+=vec3(1.,.58,.15)*glory*(.28+rays*.19)*exp(-1.8*length(a));
      float shadow=1.-.58*smoothstep(.29,1.03,length(p));
      c*=shadow*mix(.85,1.,glory);
      vec3 x=max(vec3(0.),c-.017);
      c=x*(1.46*x+.36)/(x*(1.55*x+.73)+.27);
      c=pow(max(c,vec3(0.)),vec3(.82,.85,.82));
      float grit=fract(sin(dot(gl_FragCoord.xy+mod(clock*35.,9.),vec2(45.73,73.117)))*42528.);
      c+=(grit-.5)*.019;
      c=mix(c,vec3(1.,.987,.915),flared);
      gl_FragColor=vec4(c/float(` +
    samples +
    `),1.);
    }`,
});
finishScene.add(new T.Mesh(face, lens));

function sample(n) {
  const t = n / 24,
    p = t / 3;
  uniforms.clock.value = t;
  const heat = smooth(t, 1.41, 2.03);
  const open = smooth(t, 1.897, 2.802);
  const glow = smooth(t, 1.921, 2.391);
  uniforms.heat.value = heat;
  uniforms.released.value = open;
  uniforms.glory.value = glow;
  uniforms.flared.value = smooth(t, 2.47, 2.961);
  seal.visible = rim.visible = emberAura.visible = t < 2.11;
  seal.rotation.z = t * 0.26 + heat * 0.46;
  const collapse = 1 - 0.999 * smooth(t, 1.91, 2.11);
  seal.scale.setScalar(collapse);
  rim.scale.setScalar(collapse);
  for (const { hinge, side } of doors) hinge.rotation.y = -side * open * 1.62;
  const z = 0.28 + 47.4 * Math.pow(1 - p, 1.24);
  const x = -1.82 * Math.pow(1 - p, 2) * Math.cos(1.93 * t);
  const y = 4.1 - 2.3 * Math.sin(3.14 * p) + 1.02 * p;
  camera.position.set(x, y, z);
  camera.up.set(0, 1, 0);
  const aim = v(0.13 * Math.sin(2.25 * t) * (1 - p), 4.61 + 0.47 * p, 0);
  camera.lookAt(aim);
  camera.rotateZ((1 - p) * (-0.106 * Math.cos(t * 2.7)));
  camera.updateMatrixWorld();
  const sun = v(0, 5.08, 0.3).project(camera);
  lens.uniforms.sun.value.set(0.5 + 0.5 * sun.x, 0.5 + 0.5 * sun.y);
  mirror.position.set(x, -y, z);
  mirror.up.set(0, 1, 0);
  mirror.lookAt(aim.x, -aim.y, aim.z);
  mirror.rotateZ((1 - p) * 0.106 * Math.cos(t * 2.7));
  mirror.updateMatrixWorld();
  uniforms.reflected.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
  ground.visible = false;
  renderer.setRenderTarget(reflection);
  renderer.render(scene, mirror);
  ground.visible = true;
  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  renderer.setRenderTarget(integrated);
  renderer.autoClear = false;
  renderer.render(finishScene, ortho);
  renderer.autoClear = true;
}

// Twelve subframes over a 90-degree shutter. Reflections, curtains, light
// streaks, flame and geometry are all re-evaluated for each true camera time.
const output = new T.Scene();
output.add(
  new T.Mesh(
    face,
    new T.ShaderMaterial({
      uniforms: { shutter: { value: integrated.texture } },
      vertexShader: `varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy*2.,0.,1.);}`,
      fragmentShader: `uniform sampler2D shutter;varying vec2 st;
    void main(){gl_FragColor=vec4(texture2D(shutter,st).rgb,1.);}`,
    })
  )
);
export function draw(n) {
  renderer.setRenderTarget(integrated);
  renderer.clear();
  for (let i = 0; i < samples; i++) sample(n + ((i + 0.5) / samples - 0.5) * 0.25);
  renderer.setRenderTarget(null);
  renderer.render(output, ortho);
  return renderer.domElement;
}
