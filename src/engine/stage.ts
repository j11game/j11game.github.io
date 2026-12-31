/**
 * The 3D engine every game can borrow: about 3 KB, no models, no images.
 * Solids are drawn with instancing, light and rounded edges come from the shader, landscapes and
 * skies are pure formulas, and glows are soft sprites added on top.
 */
import type { Mesh } from './mold';
export type Vec3 = [number, number, number];
export const BOX = 0, BALL = 1, CONE = 2, TUBE = 3, /** a square tile with a round hole */ TILE = 4;
/** A ball for small things, a third of the work */
export const BEAD = 5;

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
  /** Real shadows inside this circle: centre x, y, z and radius. */
  shadow?: [number, number, number, number];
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
if(d>far*.35)c=mix(c,air(normalize(w-eye)*vec3(1,.25,1)),smoothstep(far*.35,far,d));c=c/(1.+c*.22);o=vec4(sqrt(c),1);}`;

/** Soft stuff instead of plastic. The glow of a solid below -1.5 says what it is made of: 2 skin, 3 cloth, 4 stripes, 5 checks, 6 a suit, 7 hair, 8 a face, 9 dots, 10 buttons, 11 an eye, 12 a waistcoat, 13 the net of a keffiyeh, 14 a face that talks. */
const PAINT = `uniform float time;float px;float E(vec2 p,vec2 r){float a=.08+px/min(r.x,r.y);return 1.-smoothstep(1.-a,1.+a,length(p/r));}
vec3 hue(float f){vec3 h=.42+.3*cos(6.28*(f+vec3(0,.33,.67)));return h*h;}
void paint(float M,float F,vec3 q,vec3 e,inout vec3 c,float talk){float s=smoothstep(.02,.004,px);
if(M<3.)return;
if(M<4.)c*=1.+.05*s*sin(q.x*190.)*sin(q.y*190.);
else if(M<5.)c=mix(c,vec3(.86),smoothstep(-.15,.15,sin((F>.5?q.x:q.y)*55.)));
else if(M<6.){vec2 g=smoothstep(-.2,.2,sin(q.xy*42.));c*=.45+.4*(g.x+g.y);}
else if(M<7.){if(q.z>0.){float x=abs(q.x),v=(q.y+.04)*.36;c=mix(c,c*.35,smoothstep(.012,0.,abs(x-v))*step(0.,v));c=mix(c,vec3(.88),smoothstep(.004,-.004,x-v));
c=mix(c,hue(F),step(0.,v)*smoothstep(.004,-.004,x-.02-.05*(.33-q.y)));c=mix(c,vec3(.02),E(vec2(q.x,mod(q.y,.1)-.05),vec2(.011))*step(q.y,-.05));}}
else if(M<8.)c*=.8+.3*sin(q.x*62.+sin(q.y*17.)*1.6)*sin(q.y*9.+q.z*50.)*s;
else if(M<9.){if(q.z<.04)return;float m=clamp((F-.05)/.9,0.,1.),old=mod(e.b,2.),fem=step(4.,e.g),cat=step(8.,e.b);vec2 a=vec2(abs(q.x),q.y),p=a-vec2(.09,.022);
vec3 ink=e.r<1.?vec3(.012):e.r<2.?vec3(.05,.022,.01):e.r<3.?vec3(.3,.17,.05):vec3(.55);
if(cat<1.){c*=mix(vec3(1),vec3(1.05,.6,.55),(.4+.3*fem)*exp(-dot(a-vec2(.17,-.11),a-vec2(.17,-.11))*260.));
c*=1.-.3*old*smoothstep(.008,0.,abs(a.x-.1-(-.08-a.y)*.4))*step(a.y,-.08)*step(-.2,a.y);
float joy=max(0.,.45-m),o=max(smoothstep(.16,.04,m)*.8,talk*(.25+.75*abs(sin(time*17.)*cos(time*6.7)))),k=mix(4.6,-5.,smoothstep(.15,.85,m)),W=mix(.115,.085,m)*(1.-.35*talk*abs(sin(time*9.))),y=q.y+.165-k*q.x*q.x+k*.0035;
vec2 z=vec2(q.x,y+.036*o);vec3 lip=mix(c*vec3(.7,.4,.38),vec3(.6,.05,.1),fem*.8);c=mix(c,lip,E(z,vec2(W+.014,.02+.05*o)));vec3 in1=vec3(.1,.008,.015);
in1=mix(in1,vec3(.75,.16,.2),E(z+vec2(0,.04*o),vec2(W*.6,.028*o+.001)));float gap=mod(e.b,3.)<1.?.0:.03,T=step(abs(q.x-gap),.031)*step(.0025,abs(q.x-gap))+step(1.5,mod(e.b,3.))*step(abs(a.x-.062),.028);
in1=mix(in1,vec3(.85),clamp(T,0.,1.)*step(-.03-.004*o,y));c=mix(c,mix(vec3(.05,.01,.012),in1,smoothstep(.05,.3,o)),E(z,vec2(W,.006+.046*o)));return;}
float shut=smoothstep(.988,.997,sin(time*1.1+e.b*2.3+e.r)),joy=max(0.,.45-m),lid=mix(mix(.034+.006*fem+.012*cat,.021,max(joy,smoothstep(.6,1.,m)*.8)),.003,shut);
float slant=p.x*mix(.1,.35,m)*step(.5,m);vec2 o=vec2(p.x,p.y-slant);c=mix(c,ink*.4,E(o-vec2(0,.006),vec2(.056,lid+.009))*smoothstep(-.012,.004,o.y)*(.65+.35*fem));
float look=.012*sin(time*.6+e.b);vec2 g=vec2(q.x-sign(q.x)*.09-look,p.y);vec3 iris=cat>0.?vec3(.25,.55,.08):mod(e.g,4.)<1.?vec3(.05,.02,.01):mod(e.g,4.)<2.?vec3(.16,.07,.02):mod(e.g,4.)<3.?vec3(.05,.2,.09):vec3(.05,.18,.42);
vec3 w=mix(vec3(.85),iris,E(g,vec2(.028+.018*cat)));w=mix(w,vec3(.004),E(g,vec2(mix(.014,.009,cat),mix(.014,.03,cat))));w=mix(w,vec3(1.6),E(g-vec2(.009,.011),vec2(.0075)));c=mix(c,w,E(o,vec2(.05,lid)));
if(cat>0.){c=mix(c,vec3(.75,.16,.2),E(q.xy-vec2(0,-.028),vec2(.03,.019)));c=mix(c,vec3(.02),smoothstep(.006,0.,abs(q.y+.1-.35*abs(a.x-.035)))*step(a.x,.075));}}
else if(M<10.)c=mix(c,vec3(.88),E(mod(q.xy+vec2(0,.03*step(.5,fract(q.x*8.))),.09)-.045,vec2(.017)));
else if(M<11.){if(q.z>0.){c=mix(c,mix(vec3(.75,.42,.05),vec3(.03),step(.5,F)),E(vec2(abs(q.x)-.07,mod(q.y+.02,.105)-.052),vec2(.015)));c*=1.-.35*smoothstep(.006,.001,abs(q.x-.105))*s;}}
else if(M<12.){vec3 u=q/.12;float m=clamp((F-.05)/.9,0.,1.),side=floor(e.r)*2.-1.,fem=step(4.,e.g),w=.05+px*9.,mad=smoothstep(.45,1.,m),shut=smoothstep(.986,.996,sin(time*1.3+e.b*2.1));
float hi=mix(mix(.74,.5,smoothstep(0.,.5,m)),.42,mad)-(mod(e.b,3.)<1.?.28:0.)+side*u.x*.5*mad,lo=-.82+.4*max(0.,.3-m)/.3;hi=mix(hi,-.35,shut);lo=mix(lo,-.36,shut);
vec2 g=u.xy-vec2(.16*sin(time*.7+e.b)-side*.1,.02+.1*sin(time*.53+e.b*2.));float r=length(g),b=mod(e.g,4.);vec3 iris=b<1.?vec3(.09,.035,.012):b<2.?vec3(.2,.09,.02):b<3.?vec3(.05,.24,.1):vec3(.05,.2,.45);
vec3 ball=mix(vec3(.92),vec3(.9,.55,.5),mad*.35);ball=mix(ball,iris*(.55+r*1.3),smoothstep(.5+w,.5-w,r));ball=mix(ball,iris*.15,smoothstep(.05,0.,abs(r-.5)));ball=mix(ball,vec3(.004),smoothstep(w,-w,r-.27));ball=mix(ball,vec3(1.7),smoothstep(w,-w,length(g-vec2(.13,.15))-.095));
float in1=smoothstep(-w,w,hi-u.y)*smoothstep(-w,w,u.y-lo)*step(0.,q.z);c=mix(c*vec3(.9,.8,.78),ball,in1);c*=1.-(.55+.4*fem)*smoothstep(.09+.05*fem,.02,abs(u.y-hi))*step(0.,q.z);}
else if(M<13.){float x=abs(q.x),v=.05+.05*(q.y+.4);if(q.z>0.&&F<2.){if(e.r>9.)return;c=mix(vec3(.85),c,smoothstep(v-.003,v+.003,x));float g=smoothstep(.012,.006,abs(x-v-.016))*(.6+.4*sin(q.y*170.));g=max(g,smoothstep(.009,.004,abs(length(vec2(x-v-.06,mod(q.y,.11)-.055))-.02)));c=mix(c,vec3(.75,.42,.06),g*.9);}}
else{vec2 g=abs(fract(vec2(q.x+q.y,q.x-q.y)*13.)-.5);c=mix(vec3(.86),c,mix(.45,smoothstep(.3,.38,max(g.x,g.y)),smoothstep(.03,.008,px)));}}`;

const SOLID_V = HEAD + `layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec4 a;layout(location=3)in vec4 b;
layout(location=4)in vec4 c;layout(location=5)in vec4 q;out vec3 w,l,ln,hs;flat out vec4 col;flat out mat3 R;
void main(){vec3 x=vec3(a.x,b.x,c.x),y=vec3(a.y,b.y,c.y),z=vec3(a.z,b.z,c.z);hs=vec3(length(x),length(y),length(z));
R=mat3(x/hs.x,y/hs.y,z/hs.z);l=p*hs;ln=n/hs;hs*=.5;w=x*p.x+y*p.y+z*p.z+vec3(a.w,b.w,c.w);col=q;gl_Position=VP*vec4(w,1);}`;
const SOLID_F = HEAD + SKY + END + PAINT.replace('uniform float time;', '') + `in vec3 w,l,ln,hs;flat in vec4 col;flat in mat3 R;uniform float bev,shade;uniform mat4 SM;uniform highp sampler2DShadow map;
float seen(vec3 p){if(shade==0.)return 1.;vec3 q=(SM*vec4(p,1)).xyz*.5+.5;float s=0.;
for(int i=0;i<4;i++)s+=textureLod(map,vec3(q.xy+(vec2(i&1,i>>1)-.5)*.0015,q.z),0.);return s*.25;}
void main(){vec3 m=normalize(ln);if(bev>0.){float b=min(bev,min(hs.x,min(hs.y,hs.z))*.6);
m=normalize(m+sign(l)*smoothstep(b,0.,hs-abs(l))*.75);}
vec3 n=normalize(R*m),v=normalize(eye-w),c=col.rgb*col.rgb,q=l/hs*2.;px=length(fwidth(q.xy));
if(col.a<-1.5){float M=floor(-col.a),talk=step(14.,M);if(talk>0.)M=8.;float t=dot(n,sun),k=step(M,2.5)+step(7.5,M)*step(M,8.5),h=step(6.5,M)*step(M,7.5);c=fract(col.rgb);c*=c;paint(M,fract(-col.a),q,floor(col.rgb),c,talk);
float s=max((t+.3)/1.3,0.);s*=mix(1.,seen(w+normalize(R*ln)*shade*2.),smoothstep(-.1,.25,t));vec3 a=reflect(-v,n);float rim=pow(1.-max(dot(n,v),0.),3.);
vec3 r=c*(mix(gnd,top*.7+fog*.5,n.y*.5+.5)*.8+lit*s*1.08)+c*vec3(.5,.12,.05)*k*smoothstep(.45,0.,abs(t-.05))*.4;
r+=lit*pow(max(dot(n,normalize(sun+v)),0.),mix(22.,34.,h))*(.02+.07*k+.16*h)*s+(c*.5+.06)*rim*(.45+.2*k);done(r,w);return;}
float d=max(dot(n,sun),0.),metal=max(-col.a,0.);if(d>0.)d*=seen(w+normalize(R*ln)*shade);
vec3 r=c*(mix(gnd,top*.7+fog*.5,n.y*.5+.5)*.75+lit*d*1.15);
r+=lit*pow(max(dot(n,normalize(sun+v)),0.),48.)*.55+air(reflect(-v,n))*(.05+.35*pow(1.-max(dot(n,v),0.),4.));
if(metal>0.){vec3 e=reflect(-v,n);r=mix(r,c*(air(e)*1.5+.25+1.6*smoothstep(.1,.9,sin(e.x*5.+e.y*7.+1.)*.5+.5)*max(e.y,.15))+r*.35,metal);}
done(mix(r,c*3.,max(col.a,0.)),w);}`;
const DARK_F = `#version 300 es
void main(){}`;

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
void main(){u=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;col=b;gl_Position=VP*vec4(a.xyz+(X*u.x+Y*u.y)*a.w,1);gl_Position.z-=.0015*a.w*gl_Position.w/length(a.xyz+1.);}`;
const GLOW_F = HEAD + `in vec2 u;in vec4 col;out vec4 o;void main(){float r=max(0.,1.-dot(u,u));
o=vec4((col.rgb*r*r+r*r*r*r*r*.7)*col.a,0);}`;

/** Last touch on strong devices: bright things shine over their surroundings, corners get darker. */
const LAST_V = `#version 300 es
out vec2 u;void main(){u=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;gl_Position=vec4(u*2.-1.,0,1);}`;
const LAST_F = `#version 300 es
precision highp float;uniform sampler2D pic;in vec2 u;out vec4 o;void main(){vec3 c=texture(pic,u).rgb,b=vec3(0);vec2 s=1./vec2(textureSize(pic,0));
for(int l=2;l<7;l++)for(int i=0;i<4;i++)b+=max(textureLod(pic,u+(vec2(i&1,i>>1)-.5)*s*exp2(float(l)),float(l)).rgb-.8,0.);
c+=b*.07;c*=1.-.5*pow(length(u-.5),2.5);o=vec4(c,1);}`;

export const hex = (c: string): Vec3 => {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export { seeded } from './seeded';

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
  } else if (kind === TILE) {
    const M = 32, at = (i: number, out: boolean, z: number, n: number[]) => {
      const a = (i / M) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), k = out ? 0.5 / Math.max(Math.abs(x), Math.abs(y)) : 0.41;
      return [x * k, y * k, z / 2, ...(n.length ? n : [-x, -y, 0])];
    };
    for (let i = 0; i < M; i++) {
      for (const z of [-1, 1]) quad(at(i, false, z, [0, 0, z]), at(i, true, z, [0, 0, z]), at(i + 1, true, z, [0, 0, z]), at(i + 1, false, z, [0, 0, z]));
      quad(at(i, false, -1, []), at(i, false, 1, []), at(i + 1, false, 1, []), at(i + 1, false, -1, []));
    }
  } else {
    const round = kind === BALL || kind === BEAD, M = kind === BEAD ? 12 : 24, rows = round ? M / 2 : 1;
    const pt = (i: number, j: number) => {
      const a = (i / M) * Math.PI * 2, t = j / rows;
      if (round) {
        const y = -Math.cos(t * Math.PI), r = Math.sin(t * Math.PI);
        const n = [Math.cos(a) * r, y, Math.sin(a) * r];
        return [...n.map((x) => x / 2), ...n];
      }
      const r = kind === CONE ? 0.5 * (1 - t) : 0.5;
      return [Math.cos(a) * r, t - 0.5, Math.sin(a) * r, Math.cos(a), kind === CONE ? 0.5 : 0, Math.sin(a)];
    };
    for (let i = 0; i < M; i++) {
      for (let j = 0; j < rows; j++) quad(pt(i, j), pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j));
      if (!round) for (const s of kind === CONE ? [-1] : [-1, 1]) {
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
  private lists: number[][] = [];
  /** Balls smaller than this are made of fewer triangles */
  fine = 0;
  private map: WebGLTexture;
  private mapFbo: WebGLFramebuffer;
  private late: { fbo: WebGLFramebuffer; out: WebGLFramebuffer; pic: WebGLTexture; parts: WebGLRenderbuffer[]; w: number; h: number } | null = null;
  /** Shine and extra smooth edges. Switched off when the device is too slow for it. */
  fancy = false;
  /** Flat drawing on top of the picture, for words and little signs. */
  pen: CanvasRenderingContext2D | null = null;
  /** Something was written on it, so it has to be wiped. */
  inked = false;
  private words = new Map<string, HTMLCanvasElement>();
  /** The font came late: write everything again */
  private rewrite = () => this.words.clear();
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
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: matchMedia('(pointer:fine)').matches ? 'high-performance' : 'low-power' });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    document.fonts.addEventListener('loadingdone', this.rewrite);
    this.inst = gl.createBuffer()!;
    this.map = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.map);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 2048, 2048);
    for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.mapFbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.mapFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.map, 0);
    gl.drawBuffers([gl.NONE]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0);
    for (const k of [BOX, BALL, CONE, TUBE, TILE, BEAD]) {
      // Corners that are the same are kept once
      const all = solid(k), seen = new Map<string, number>(), data: number[] = [], index: number[] = [];
      for (let i = 0; i < all.length; i += 6) {
        const v = all.subarray(i, i + 6), key = v.map((x) => Math.round(x * 5000)).join();
        if (!seen.has(key)) {
          seen.set(key, seen.size);
          data.push(...v);
        }
        index.push(seen.get(key)!);
      }
      this.load({ data: new Float32Array(data), index: new Uint16Array(index) });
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

  /** Takes a shape in and gives its number for `add`. */
  load({ data, index }: Mesh): number {
    const gl = this.gl, vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (const i of [0, 1]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    this.perInstance([2, 3, 4, 5]);
    gl.bindVertexArray(null);
    this.lists.push([]);
    return this.meshes.push({ vao, n: index.length }) - 1;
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
    if (u.map) gl.uniform1i(u.map, 1);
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

  /**
   * Where to stand so that all `points` are in the picture, whatever its shape. `pad` keeps part of the
   * sides, top and bottom free. Gives the eye and the point to look at.
   */
  frame(points: Vec3[], dir: Vec3, fov: number, pad: [number, number, number] = [0.03, 0.03, 0.03]): [Vec3, Vec3] {
    const z = unit(dir), x = unit(cross([0, 1, 0], z)), y = cross(z, x), f = 1 / Math.tan(fov / 2);
    const fx = this.aspect < 1 ? f : f / this.aspect, fy = this.aspect < 1 ? f * this.aspect : f;
    const p = points.map((q) => [x, y, z].map((a) => a[0] * q[0] + a[1] * q[1] + a[2] * q[2]));
    const far = (g: (q: number[]) => number) => Math.max(...p.map((q) => q[2] + g(q)));
    const top = (s: number) => far((q) => ((q[1] - s) * fy) / (1 - pad[1] * 2)), low = (s: number) => far((q) => ((s - q[1]) * fy) / (1 - pad[2] * 2));
    let a = -99, b = 99;
    for (let i = 0; i < 26; i++) top((a + b) / 2) > low((a + b) / 2) ? (a = (a + b) / 2) : (b = (a + b) / 2);
    const d = Math.max(top(a), far((q) => (Math.abs(q[0]) * fx) / (1 - pad[0] * 2)));
    const at = y.map((v) => v * a) as Vec3;
    return [at.map((v, i) => v + z[i] * d) as Vec3, at];
  }

  /** From the game to the picture: 0..1 across, 0..1 down, and how big one unit looks there. */
  project(x: number, y: number, z: number): [number, number, number] {
    const m = this.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w / 2 + 0.5, 0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w / 2, Math.hypot(m[0], m[4], m[8]) / w / 2];
  }

  /** From the picture (0..1 across, 0..1 down) to the flat ground at height `y`: the place under the mouse. */
  aim(u: number, v: number, y = 0): [number, number] {
    const m = this.iv, a = u * 2 - 1, b = 1 - v * 2, d = [0, 1, 2].map((i) => m[i] * a + m[4 + i] * b + m[12 + i] - this.eye[i]), k = (y - this.eye[1]) / Math.min(-0.02, d[1]);
    return [this.eye[0] + d[0] * k, this.eye[2] + d[2] * k];
  }

  /** Writes a word or a sign at a place in the game. */
  say(text: string, x: number, y: number, z: number, size: number, color = '#fff', alpha = 1) {
    const c = this.pen;
    if (!c) return;
    const [px, py, k] = this.project(x, y, z), w = c.canvas.width;
    this.inked = true;
    // Letters are slow to draw, so each word is drawn once and then only copied
    const px1 = Math.max(4, size * k * w), px0 = 2 ** Math.ceil(Math.log2(Math.min(256, Math.max(24, px1)))), key = text + color + px0;
    let pic = this.words.get(key);
    if (!pic) {
      if (this.words.size > 90) this.words.clear();
      pic = document.createElement('canvas');
      const font = `800 ${px0}px Changa, "Segoe UI Emoji", "Noto Color Emoji", sans-serif`, d = pic.getContext('2d')!;
      d.font = font;
      pic.width = Math.ceil(d.measureText(text).width + px0 * 0.5);
      pic.height = Math.ceil(px0 * 1.7);
      d.font = font;
      d.textAlign = 'center';
      d.direction = /[\u0600-\u06ff]/.test(text) ? 'rtl' : 'ltr';
      d.textBaseline = 'middle';
      d.lineWidth = px0 * 0.14;
      d.lineJoin = 'round';
      d.strokeStyle = '#0009';
      if (/[\w\u0600-\u06ff]/.test(text)) d.strokeText(text, pic.width / 2, pic.height / 2);
      d.fillStyle = color;
      d.fillText(text, pic.width / 2, pic.height / 2);
      this.words.set(key, pic);
    }
    const f = px1 / px0, pw = pic.width * f, ph = pic.height * f;
    c.globalAlpha = Math.max(0, Math.min(1, alpha));
    c.drawImage(pic, px * w - pw / 2, py * c.canvas.height - ph / 2, pw, ph);
    c.globalAlpha = 1;
  }
  /** Everything drawn inside `parts` moves, turns and scales as one body. A body can be part of another one. */
  body(x: number, y: number, z: number, rx: number, ry: number, rz: number, s: number, parts: () => void, tall = 1) {
    const was = this.base;
    this.base = this.joined(spin(rx, ry, rz).map((v, i) => v * s * (i % 3 === 1 ? tall : 1)), x, y, z);
    parts();
    this.base = was;
  }

  add(mesh: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, c: Vec3, glow = 0, rx = 0, ry = 0, rz = 0) {
    this.set(mesh, rx || ry || rz ? spin(rx, ry, rz) : [1, 0, 0, 0, 1, 0, 0, 0, 1], x, y, z, sx, sy, sz, c, glow);
  }
  /** A shape whose height reaches from `a` to `b` */
  bone(mesh: number, a: Vec3, b: Vec3, sx: number, sy: number, sz: number, c: Vec3, glow = 0) {
    const d = a.map((v, i) => b[i] - v) as Vec3, y = unit(d), x = unit(cross(y, Math.abs(y[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1])), z = cross(x, y);
    this.set(mesh, [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, sx, Math.hypot(...d) * sy, sz, c, glow);
  }
  private joined(m: number[], x: number, y: number, z: number): number[] {
    const b = this.base, o: number[] = [];
    if (!b) return [...m, x, y, z];
    for (let r = 0; r < 9; r += 3) for (let k = 0; k < 3; k++) o.push(b[r] * m[k] + b[r + 1] * m[k + 3] + b[r + 2] * m[k + 6]);
    for (let r = 0; r < 3; r++) o.push(b[r * 3] * x + b[r * 3 + 1] * y + b[r * 3 + 2] * z + b[9 + r]);
    return o;
  }
  private set(mesh: number, m: number[], x: number, y: number, z: number, sx: number, sy: number, sz: number, c: Vec3, glow: number) {
    if (this.base) {
      m = this.joined(m, x, y, z);
      [x, y, z] = m.slice(9);
    }
    if (mesh === BALL && Math.max(sx, sy, sz) < this.fine) mesh = BEAD;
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
    const gl = this.gl, { width, height } = this.canvas, spot = this.look.shadow, sm = new Float32Array(16);
    if (spot) {
      const z = unit(this.look.sun), x = unit(cross([0, 1, 0.01], z)), y = cross(z, x), k = 1 / spot[3];
      [x, y, z].forEach((a, r) => {
        const s = r < 2 ? k : -k / 2;
        for (let c = 0; c < 3; c++) sm[c * 4 + r] = a[c] * s;
        sm[12 + r] = -(a[0] * spot[0] + a[1] * spot[1] + a[2] * spot[2]) * s;
      });
      sm[15] = 1;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.mapFbo);
      gl.viewport(0, 0, 2048, 2048);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      const { u } = this.use('dark', SOLID_V, DARK_F);
      gl.uniformMatrix4fv(u.VP, false, sm);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(2, 4);
      this.solids(() => {});
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fancy ? this.canvasFor(width, height) : null);
    gl.viewport(0, 0, width, height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    // Front to back: what is hidden behind something is never painted
    const s = this.use('solid', SOLID_V, SOLID_F);
    gl.uniformMatrix4fv(s.u.SM, false, sm);
    gl.uniform1f(s.u.shade, spot ? spot[3] * 0.0025 : 0);
    this.solids((i) => gl.uniform1f(s.u.bev, i === BOX ? bevel : 0));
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
    gl.depthMask(false);
    gl.bindVertexArray(this.glowVao);
    const sky = this.use('sky', SKY_V, SKY_F);
    gl.uniformMatrix4fv(sky.u.IV, false, this.iv);
    gl.uniform1f(sky.u.stars, this.look.stars || 0);
    this.put(this.glows);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, 1);
    gl.depthMask(true);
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
    if (this.fancy && this.late) {
      const { fbo, out, pic } = this.late;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, out);
      gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, pic);
      gl.generateMipmap(gl.TEXTURE_2D);
      this.use('last', LAST_V, LAST_F);
      gl.disable(gl.DEPTH_TEST);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }
  }

  private solids(before: (mesh: number) => void) {
    this.lists.forEach((l, i) => {
      if (!l.length) return;
      this.gl.bindVertexArray(this.meshes[i].vao);
      this.put(l);
      before(i);
      this.gl.drawElementsInstanced(this.gl.TRIANGLES, this.meshes[i].n, this.gl.UNSIGNED_SHORT, 0, l.length / 16);
    });
  }

  /** A hidden canvas of the right size, drawn first and shown after the last touch. */
  private canvasFor(w: number, h: number): WebGLFramebuffer {
    const gl = this.gl;
    let l = this.late;
    if (l && l.w === w && l.h === h) return l.fbo;
    if (l) {
      gl.deleteFramebuffer(l.fbo);
      gl.deleteFramebuffer(l.out);
      gl.deleteTexture(l.pic);
      l.parts.forEach((r) => gl.deleteRenderbuffer(r));
    }
    const fbo = gl.createFramebuffer()!, out = gl.createFramebuffer()!, pic = gl.createTexture()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    const parts = [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].map(([format, slot]) => {
      const r = gl.createRenderbuffer()!;
      gl.bindRenderbuffer(gl.RENDERBUFFER, r);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), format, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, slot, gl.RENDERBUFFER, r);
      return r;
    });
    gl.bindTexture(gl.TEXTURE_2D, pic);
    gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, out);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pic, 0);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.late = l = { fbo, out, pic, parts, w, h };
    return l.fbo;
  }

  private put(l: number[]) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
    gl.bufferData(gl.ARRAY_BUFFER, l.length ? new Float32Array(l) : new Float32Array(16), gl.DYNAMIC_DRAW);
  }

  free() {
    document.fonts.removeEventListener('loadingdone', this.rewrite);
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
