// Shared by every shader: the sound textures, the palette and some noise.
export const COMMON = /* glsl */`
uniform float uTime,uFlow,uBass,uMid,uTreb,uLevel,uBeat,uRow,uPx,uHue,uKick;
uniform float uFRow;uniform sampler2D uFine;
uniform sampler2D uSpec,uHist,uWave,uPal;
#define PI 3.14159265
#define TAU 6.2831853
// pow() of a slightly negative number is undefined and some graphics cards return a broken pixel, so use pw().
float pw(float a,float b){return pow(max(a,0.),b);}
float band(float x){return texture2D(uSpec,vec2(clamp(x,.008,.992),.5)).r;}
float hist(float x,float age){return texture2D(uHist,vec2(clamp(x,.008,.992),uRow-clamp(age,0.,1.)*.985)).r;}
float fine(float x,float age){return texture2D(uFine,vec2(clamp(x,.002,.998),uFRow-clamp(age,0.,1.)*.99)).r;}
float wav(float x){return texture2D(uWave,vec2(clamp(x,.002,.998),.5)).r;}
vec3 pal(float t){return texture2D(uPal,vec2(t+uHue,.5)).rgb;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 h13(float p){vec3 q=fract(vec3(p)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}
vec3 sph(float i,float n){float y=1.-2.*(i+.5)/n,r=sqrt(max(0.,1.-y*y)),a=i*2.3999632;return vec3(cos(a)*r,y,sin(a)*r);}
mat3 face(vec3 d){vec3 u=abs(d.y)>.99?vec3(1,0,0):vec3(0,1,0);vec3 x=normalize(cross(u,d)),z=cross(x,d);return mat3(x,d,z);}
`;
export const VS = COMMON + `
attribute vec4 aR; attribute float aI;
vec4 view(vec3 p){return modelViewMatrix*vec4(p,1.);}
vec4 proj(vec3 p){return projectionMatrix*view(p);}
float px(float s,float z){return clamp(s*uPx/max(.05,-z),0.,uPx*.25);}
vec4 ribbon(vec3 p,vec3 q,float side,float w){vec4 a=view(p),b=view(q);vec2 d=normalize(b.xy*(-a.z)-a.xy*(-b.z)+1e-6);a.xy+=vec2(-d.y,d.x)*side*w;return projectionMatrix*a;}
`;
export const RAY = COMMON + `
varying vec2 vN; uniform vec3 uCamP; uniform mat3 uCamR; uniform vec2 uFov;
vec3 ray(){return normalize(uCamR*vec3(vN*uFov,-1.));}
`;
