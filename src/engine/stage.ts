/**
 * The 3D engine every game can borrow: about 3 KB, no models, no images.
 * Solids are drawn with instancing, light and rounded edges come from the shader, landscapes and
 * skies are pure formulas, and glows are soft sprites added on top.
 */
export type Vec3 = [number, number, number];
export const BOX = 0, BALL = 1, CONE = 2, TUBE = 3;

export interface Look {
  /** Sky at the top, at the horizon (also the fog) and the light bounced from the ground. */
  top: Vec3;
  fog: Vec3;
  ground: Vec3;
  sun: Vec3;
  light: Vec3;
  /** Distance where the fog swallows everything. */
  far: number;
  stars?: number;
}
export interface Land {
  /** height, bumpiness, sea level, how wide the flat valley is */
  shape: [number, number, number, number];
  low: Vec3;
  high: Vec3;
  cap: Vec3;
  sea: Vec3;
  y: number;
  seed: number;
}

const HEAD = `#version 300 es
precision highp float;uniform mat4 VP;uniform vec3 eye,top,fog,gnd,sun,lit;uniform float far,time;`;
const SKY = `vec3 air(vec3 d){float h=max(d.y,0.);vec3 c=mix(fog,top,pow(h,.45));float s=max(dot(d,sun),0.);
return c+lit*(pow(s,700.)*3.+pow(s,14.)*.22);}`;
const END = `out vec4 o;void done(vec3 c,vec3 w){float d=length(w-eye);
c=mix(c,air(normalize(w-eye)*vec3(1,.25,1)),smoothstep(far*.35,far,d));c=c/(1.+c*.22);o=vec4(sqrt(c),1);}`;

const SOLID_V = HEAD + `layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec4 a;layout(location=3)in vec4 b;
layout(location=4)in vec4 c;layout(location=5)in vec4 q;out vec3 w,l,ln,hs;out vec4 col;flat out mat3 R;
void main(){vec3 x=vec3(a.x,b.x,c.x),y=vec3(a.y,b.y,c.y),z=vec3(a.z,b.z,c.z);hs=vec3(length(x),length(y),length(z));
R=mat3(x/hs.x,y/hs.y,z/hs.z);l=p*hs;ln=n/hs;hs*=.5;w=x*p.x+y*p.y+z*p.z+vec3(a.w,b.w,c.w);col=q;gl_Position=VP*vec4(w,1);}`;
const SOLID_F = HEAD + SKY + END + `in vec3 w,l,ln,hs;in vec4 col;flat in mat3 R;uniform float bev;
void main(){vec3 m=normalize(ln);if(bev>0.){float b=min(bev,min(hs.x,min(hs.y,hs.z))*.6);
m=normalize(m+sign(l)*smoothstep(b,0.,hs-abs(l))*.75);}
vec3 n=normalize(R*m),v=normalize(eye-w),c=col.rgb*col.rgb;float d=max(dot(n,sun),0.);
vec3 r=c*(mix(gnd,top*.7+fog*.5,n.y*.5+.5)*.75+lit*d*1.15);
r+=lit*pow(max(dot(n,normalize(sun+v)),0.),48.)*.55+air(reflect(-v,n))*(.05+.35*pow(1.-max(dot(n,v),0.),4.));
done(mix(r,c*3.,col.a),w);}`;

const LAND_V = HEAD + `layout(location=0)in vec2 g;uniform vec4 T;uniform vec3 S;uniform float run;out vec3 w;out float h;
float H(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+1.),f.x),f.y);}
void main(){vec2 p=vec2(g.x*S.x,-g.y*S.x*2.2+S.x*.35);float cell=S.x*2.2/90.;p.y+=mod(run,cell);vec2 q=vec2(p.x,p.y-run)*T.y+S.z;
float a=N(q)*.55+N(q*2.1)*.28+N(q*4.3)*.17;h=pow(a,1.7)*2.*smoothstep(T.w*.35,T.w*1.6+1.,abs(p.x));
w=vec3(p.x,S.y+max(h,T.z)*T.x,p.y);h=h-T.z;gl_Position=VP*vec4(w,1);}`;
const LAND_F = HEAD + SKY + END + `in vec3 w;in float h;uniform vec3 A,B,C,D;uniform float run;
void main(){vec3 n=normalize(cross(dFdx(w),dFdy(w)));if(n.y<0.)n=-n;vec3 v=normalize(eye-w);vec2 q=vec2(w.x,w.z-run)*.8;
vec3 m=normalize(vec3(sin(q.x+time*1.3)*cos(q.y*.7)*.1,1,cos(q.y+time)*.1));
vec3 s=D*D*(.35+.4*max(dot(m,sun),0.))+air(reflect(-v,m))*(.15+.6*pow(1.-clamp(dot(m,v),0.,1.),3.));
vec3 c=mix(A,B,smoothstep(.05,.5,h));c=mix(c,C,smoothstep(.55,.8,h*n.y+.1));c*=c;
c*=mix(gnd,top*.7+fog*.5,n.y*.5+.5)*.7+lit*max(dot(n,sun),0.)*1.1;done(mix(s,c,step(.004,h)),w);}`;

const SKY_V = HEAD + `uniform mat4 IV;out vec3 d;void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.;
vec4 q=IV*vec4(p,1,1);d=q.xyz/q.w-eye;gl_Position=vec4(p,.99999,1);}`;
const SKY_F = HEAD + SKY + `in vec3 d;out vec4 o;uniform float stars;void main(){vec3 n=normalize(d);vec3 c=air(n);
if(stars>0.){vec3 g=floor(n*90.);float r=fract(sin(dot(g,vec3(12.99,78.23,37.72)))*43758.5);
c+=stars*step(.988,r)*smoothstep(.5,.1,length(fract(n*90.)-.5))*(.6+.4*sin(time*3.+r*900.));}
c=c/(1.+c*.22);o=vec4(sqrt(c),1);}`;

const GLOW_V = HEAD + `layout(location=2)in vec4 a;layout(location=3)in vec4 b;uniform vec3 X,Y;out vec2 u;out vec4 col;
void main(){u=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;col=b;gl_Position=VP*vec4(a.xyz+(X*u.x+Y*u.y)*a.w,1);}`;
const GLOW_F = HEAD + `in vec2 u;in vec4 col;out vec4 o;void main(){float r=max(0.,1.-dot(u,u));
o=vec4((col.rgb*r*r+r*r*r*r*r*.7)*col.a,0);}`;

export const hex = (c: string): Vec3 => {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/** Repeatable random numbers: the same seed always builds the same level on every phone. */
export function seeded(seed: number): () => number {
  let a = (seed * 0x9e3779b1) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function solid(kind: number): Float32Array {
  const v: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => v.push(...a, ...b, ...c, ...a, ...c, ...d);
  if (kind === BOX) {
    for (let axis = 0; axis < 3; axis++) for (const s of [-1, 1]) {
      const pt = (i: number, j: number) => {
        const p = [0, 0, 0], n = [0, 0, 0];
        p[axis] = s / 2; n[axis] = s;
        p[(axis + 1) % 3] = (i * s) / 2; p[(axis + 2) % 3] = j / 2;
        return [...p, ...n];
      };
      quad(pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1));
    }
  } else {
    const M = 14, rows = kind === BALL ? 8 : 1;
    const pt = (i: number, j: number) => {
      const a = (i / M) * Math.PI * 2, t = j / rows;
      if (kind === BALL) {
        const y = -Math.cos(t * Math.PI), r = Math.sin(t * Math.PI);
        const n = [Math.cos(a) * r, y, Math.sin(a) * r];
        return [...n.map((x) => x / 2), ...n];
      }
      const r = kind === CONE ? 0.5 * (1 - t) : 0.5;
      return [Math.cos(a) * r, t - 0.5, Math.sin(a) * r, Math.cos(a), kind === CONE ? 0.5 : 0, Math.sin(a)];
    };
    for (let i = 0; i < M; i++) {
      for (let j = 0; j < rows; j++) quad(pt(i, j), pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j));
      if (kind !== BALL) for (const s of kind === CONE ? [-1] : [-1, 1]) {
        const rim = (k: number) => [...pt(k, s < 0 ? 0 : 1).slice(0, 3), 0, s, 0];
        const mid = [0, s / 2, 0, 0, s, 0];
        if (s < 0) v.push(...mid, ...rim(i), ...rim(i + 1));
        else v.push(...mid, ...rim(i + 1), ...rim(i));
      }
    }
  }
  return new Float32Array(v);
}

type M4 = Float32Array;
const mul = (a: M4, b: M4): M4 => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const spin = (x: number, y: number, z: number) => {
  const a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z);
  return [c * e + d * b * f, d * b * e - c * f, d * a, a * f, a * e, -b, c * b * f - d * e, d * f + c * b * e, c * a];
};

export class Stage {
  private gl: WebGL2RenderingContext;
  private programs: Record<string, { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }> = {};
  private meshes: { vao: WebGLVertexArrayObject; n: number }[] = [];
  private inst: WebGLBuffer;
  private landVao: WebGLVertexArrayObject;
  private glowVao: WebGLVertexArrayObject;
  private lists: number[][] = [[], [], [], []];
  private glows: number[] = [];
  private base: number[] | null = null;
  private vp: M4 = new Float32Array(16);
  private eye: Vec3 = [0, 0, 0];
  private side: Vec3 = [1, 0, 0];
  private up: Vec3 = [0, 1, 0];
  private iv: M4 = new Float32Array(16);
  private look!: Look;
  private ground: { land: Land; run: number; size: number } | null = null;
  time = 0;
  aspect = 1;

  constructor(public canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    this.inst = gl.createBuffer()!;
    for (const k of [BOX, BALL, CONE, TUBE]) {
      const data = solid(k), vao = gl.createVertexArray()!;
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      for (const i of [0, 1]) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
      }
      this.perInstance([2, 3, 4, 5]);
      this.meshes.push({ vao, n: data.length / 6 });
    }
    this.glowVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.glowVao);
    this.perInstance([2, 3]);
    this.landVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.landVao);
    const g: number[] = [], X = 56, Z = 90;
    for (let j = 0; j < Z; j++) for (let i = 0; i < X; i++)
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) g.push(((i + a) / X) * 2 - 1, (j + b) / Z);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(g), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    gl.enable(gl.DEPTH_TEST);
  }

  private perInstance(slots: number[]) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
    slots.forEach((s, i) => {
      gl.enableVertexAttribArray(s);
      gl.vertexAttribPointer(s, 4, gl.FLOAT, false, slots.length * 16, i * 16);
      gl.vertexAttribDivisor(s, 1);
    });
  }

  private use(name: string, v: string, f: string) {
    const gl = this.gl;
    let e = this.programs[name];
    if (!e) {
      const p = gl.createProgram()!;
      for (const [t, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) {
        const s = gl.createShader(t)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        gl.attachShader(p, s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(name, gl.getShaderInfoLog(s));
      }
      gl.linkProgram(p);
      const u: Record<string, WebGLUniformLocation | null> = {};
      const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
      for (let i = 0; i < count; i++) {
        const n = gl.getActiveUniform(p, i)!.name;
        u[n] = gl.getUniformLocation(p, n);
      }
      e = this.programs[name] = { p, u };
    }
    gl.useProgram(e.p);
    const { u } = e, l = this.look;
    const v3 = (n: string, x: Vec3) => u[n] && gl.uniform3fv(u[n], x);
    if (u.VP) gl.uniformMatrix4fv(u.VP, false, this.vp);
    v3('eye', this.eye);
    v3('top', l.top.map((x) => x * x) as Vec3);
    v3('fog', l.fog.map((x) => x * x) as Vec3);
    v3('gnd', l.ground.map((x) => x * x) as Vec3);
    v3('sun', unit(l.sun));
    v3('lit', l.light);
    if (u.far) gl.uniform1f(u.far, l.far);
    if (u.time) gl.uniform1f(u.time, this.time);
    return { u, v3 };
  }

  /** Starts a picture: where the eye is, what it looks at, and the weather. */
  begin(eye: Vec3, at: Vec3, fov: number, look: Look, roll = 0) {
    this.look = look;
    this.eye = eye;
    const z = unit(sub(eye, at)), x = unit(cross([Math.sin(roll), Math.cos(roll), 0], z)), y = cross(z, x);
    this.side = x;
    this.up = y;
    const dot = (a: Vec3) => -(a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2]);
    const view = new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, dot(x), dot(y), dot(z), 1]);
    const f = 1 / Math.tan(fov / 2), n = 0.3, r = look.far * 1.6;
    // On tall screens the angle is kept across the width, so the field never gets cut off.
    const fx = this.aspect < 1 ? f : f / this.aspect, fy = this.aspect < 1 ? f * this.aspect : f;
    this.vp = mul(new Float32Array([fx, 0, 0, 0, 0, fy, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, (2 * r * n) / (n - r), 0]), view);
    // From a screen point back to a direction, for the sky.
    this.iv = new Float32Array([
      x[0] / fx, x[1] / fx, x[2] / fx, 0, y[0] / fy, y[1] / fy, y[2] / fy, 0, 0, 0, 0, 0,
      eye[0] - z[0], eye[1] - z[1], eye[2] - z[2], 1,
    ]);
    this.lists.forEach((l) => (l.length = 0));
    this.glows.length = 0;
    this.ground = null;
    this.base = null;
  }

  /** Everything drawn inside `parts` moves, turns and scales as one body. */
  body(x: number, y: number, z: number, rx: number, ry: number, rz: number, s: number, parts: () => void) {
    this.base = [...spin(rx, ry, rz).map((v) => v * s), x, y, z];
    parts();
    this.base = null;
  }

  add(mesh: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, c: Vec3, glow = 0, rx = 0, ry = 0, rz = 0) {
    let m = rx || ry || rz ? spin(rx, ry, rz) : [1, 0, 0, 0, 1, 0, 0, 0, 1];
    const b = this.base;
    if (b) {
      const o: number[] = [];
      for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) o.push(b[r * 3] * m[k] + b[r * 3 + 1] * m[k + 3] + b[r * 3 + 2] * m[k + 6]);
      m = o;
      const p = [0, 1, 2].map((r) => b[r * 3] * x + b[r * 3 + 1] * y + b[r * 3 + 2] * z + b[9 + r]);
      [x, y, z] = p;
    }
    this.lists[mesh].push(m[0] * sx, m[1] * sy, m[2] * sz, x, m[3] * sx, m[4] * sy, m[5] * sz, y, m[6] * sx, m[7] * sy, m[8] * sz, z, c[0], c[1], c[2], glow);
  }

  glow(x: number, y: number, z: number, size: number, c: Vec3, power = 1) {
    this.glows.push(x, y, z, size, c[0], c[1], c[2], power);
  }

  /** A landscape that scrolls towards the eye by `run`. */
  land(land: Land, run: number, size: number) {
    this.ground = { land, run, size };
  }

  end(bevel = 0.1) {
    const gl = this.gl;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.depthMask(false);
    gl.bindVertexArray(this.glowVao);
    const sky = this.use('sky', SKY_V, SKY_F);
    gl.uniformMatrix4fv(sky.u.IV, false, this.iv);
    gl.uniform1f(sky.u.stars, this.look.stars || 0);
    this.put(this.glows);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, 1);
    gl.depthMask(true);
    if (this.ground) {
      const { land, run, size } = this.ground;
      const { u, v3 } = this.use('land', LAND_V, LAND_F);
      gl.uniform4fv(u.T, land.shape);
      gl.uniform3f(u.S, size, land.y, land.seed);
      gl.uniform1f(u.run, run);
      v3('A', land.low); v3('B', land.high); v3('C', land.cap); v3('D', land.sea);
      gl.bindVertexArray(this.landVao);
      gl.drawArrays(gl.TRIANGLES, 0, 56 * 90 * 6);
    }
    const s = this.use('solid', SOLID_V, SOLID_F);
    this.lists.forEach((l, i) => {
      if (!l.length) return;
      gl.bindVertexArray(this.meshes[i].vao);
      this.put(l);
      gl.uniform1f(s.u.bev, i === BOX ? bevel : 0);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.meshes[i].n, l.length / 16);
    });
    if (this.glows.length) {
      const { v3 } = this.use('glow', GLOW_V, GLOW_F);
      v3('X', this.side); v3('Y', this.up);
      gl.bindVertexArray(this.glowVao);
      this.put(this.glows);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.depthMask(false);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.glows.length / 8);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
  }

  private put(l: number[]) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
    gl.bufferData(gl.ARRAY_BUFFER, l.length ? new Float32Array(l) : new Float32Array(16), gl.DYNAMIC_DRAW);
  }

  free() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

/** Little flying pieces shared by every explosion. */
export class Sparks {
  private p: { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s: number; c: Vec3 }[] = [];
  burst(x: number, y: number, z: number, n: number, speed: number, size: number, c: Vec3, life = 0.8) {
    for (let i = 0; i < n && this.p.length < 420; i++) {
      const a = Math.random() * 6.283, u = Math.random() * 2 - 1, r = Math.sqrt(1 - u * u), v = speed * (0.3 + Math.random());
      this.p.push({ x, y, z, vx: Math.cos(a) * r * v, vy: u * v, vz: Math.sin(a) * r * v, t: 0, life: life * (0.5 + Math.random()), s: size * (0.4 + Math.random()), c });
    }
  }
  draw(g: Stage, dt: number, gravity = 0) {
    this.p = this.p.filter((p) => (p.t += dt) < p.life);
    for (const p of this.p) {
      p.vy -= gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const k = 1 - p.t / p.life;
      g.add(BOX, p.x, p.y, p.z, p.s * k, p.s * k, p.s * k, p.c, 0.7, p.t * 7, p.t * 5, 0);
      if (p.s > 0.2) g.glow(p.x, p.y, p.z, p.s * 2.6 * k, p.c, 0.5 * k);
    }
  }
}
