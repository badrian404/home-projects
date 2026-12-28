// The visuals. add(id, name, blurb, camera, own sliders, build). Each slider is also a shader uniform with the same name.
import * as T from 'three';
import { LOW, HIGH } from './audio.js?v=7';
import { VS, RAY, COMMON } from './glsl.js?v=7';
export const scenes = [];
const add = (id, name, blurb, cam, params, make) => scenes.push({ id, name, blurb, cam, make,
  params: params.map(([k, label, min, max, def, step, rebuild]) => ({ k, label, min, max, def, step: step || (max - min) / 100, rebuild })) });

// ---- Builders ----
const uni = p => p.map(x => `uniform float ${x};`).join('');
export function kit(U, P, q) {
  const names = uni(Object.keys(P)), group = new T.Group();
  const mat = (vs, fs, o = {}) => new T.ShaderMaterial({ uniforms: { ...U, ...P, ...(o.u || {}) }, vertexShader: VS + names + vs, fragmentShader: COMMON + names + fs,
    transparent: !!o.add, depthWrite: !o.add, depthTest: o.depth !== false, blending: o.add ? T.AdditiveBlending : T.NoBlending, side: o.side ?? T.DoubleSide });
  const put = (m, order = 0) => { m.frustumCulled = false; m.renderOrder = order; group.add(m); return m; };
  const rnd = n => { const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); return a; };
  const idx = n => Float32Array.from({ length: n }, (_, i) => i);
  return {
    U, P, q, group, mat, put, v: k => P[k].value,
    mesh: (geo, vs, fs, o) => put(new T.Mesh(geo, mat(vs, fs, o)), o?.order),
    dots(n, vs, fs, o = {}) {
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(o.pos || new Float32Array(n * 3), 3));
      g.setAttribute('aR', new T.BufferAttribute(rnd(n), 4)); g.setAttribute('aI', new T.BufferAttribute(idx(n), 1));
      return put(new T.Points(g, mat(vs, fs || 'varying vec3 vC;void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,0.,d);gl_FragColor=vec4(vC*a*a,1.);}', { add: true, ...o })), 2);
    },
    many(geo, n, vs, fs, o = {}) {
      const g = new T.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
      g.instanceCount = n; g.setAttribute('aR', new T.InstancedBufferAttribute(rnd(n), 4)); g.setAttribute('aI', new T.InstancedBufferAttribute(idx(n), 1));
      return put(new T.Mesh(g, mat(vs, fs, o)), o.order);
    },
    // A strip for ribbon(): position.x runs 0..1 along it, position.y is -1 or 1.
    strip(seg) {
      const g = new T.BufferGeometry(), p = [], ix = [];
      for (let i = 0; i <= seg; i++) { p.push(i / seg, -1, 0, i / seg, 1, 0); if (i < seg) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g;
    },
    // Tapered round limbs from a to b, all in one draw. g: glow (-1 metal, -2 dark figure, 2 hollow tube); sway grows with height above base.
    limbs(list, base = 0) {
      const g = new T.CylinderGeometry(1, 1, 1, 9, 7, true); g.translate(0, .5, 0);
      const A = new Float32Array(list.length * 4), B = A.slice(), C = A.slice(); list.forEach((l, i) => { A.set([...l.a, l.ra], i * 4); B.set([...l.b, l.rb], i * 4); C.set([l.h, l.sway, l.g, l.open || 0], i * 4); });
      const m = this.many(g, list.length, `attribute vec4 aA,aB,aC;varying vec3 vNm,vV;varying float vH,vG,vY;vec3 sway(vec3 p){float h=max(0.,p.y-(${base.toFixed(2)}));float s=aC.y*h*h/(1.+h)*.42*${'pSway' in P ? 'pSway' : '0.'};return p+vec3(sin(uFlow*.8+p.x*.7+p.y*.9),0.,cos(uFlow*.6+p.z+p.y*.7)*.6)*s*(.5+uBass);}
        void main(){vec3 a=sway(aA.xyz),b=sway(aB.xyz);if(aC.z<-1.5){float bob=uBeat*.05;a.y+=bob*step(-2.7,a.y);b.y+=bob*step(-2.7,b.y);}vec3 d=b-a;float L=length(d);mat3 f=face(d/max(L,1e-4));float y=position.y;float R=mix(aA.w,aB.w,y);float cap=(aC.w>.5||aC.z>1.5)?1.:sqrt(max(0.,1.-pw((y-.84)/.16,2.)*step(.84,y)));float ext=aC.w>.5?0.:R*.8*step(.84,y)*(y-.84)/.16;
        vec3 p=a+f*vec3(position.x*R*cap,y*L+ext,position.z*R*cap);vec4 m=view(p);vV=-m.xyz;vNm=normalMatrix*(f*normalize(normal+vec3(0.,(1.-cap)*2.,0.)));vH=aC.x;vG=aC.z;vY=y;gl_Position=projectionMatrix*m;}`,
        `varying vec3 vNm,vV;varying float vH,vG,vY;void main(){vec3 n=normalize(vNm),v=normalize(vV);float back=dot(n,v)<0.?1.:0.;if(back>.5)n=-n;float f=pw(1.-dot(n,v),2.);float l=.35+.65*max(0.,dot(n,normalize(vec3(.2,.9,.45))));vec3 c=pal(vH);float b=band(fract(vH*1.7)*.85);
        if(vG<-1.5){gl_FragColor=vec4(pal(.04)*f*(.35+uBass)+vec3(.004),1.);return;}if(vG<0.){gl_FragColor=vec4(vec3(.012,.014,.02)*l+pal(.05)*f*.10*(.4+uBeat),1.);return;}
        float tip=vG>1.5?smoothstep(.86,.97,vY):smoothstep(.25,1.,vY)*min(vG,1.);vec3 o=c*l*(.12+.28*b)+c*f*(.30+.7*b)+c*tip*(.14+1.1*b);if(vG>1.5&&back>.5)o*=.30;gl_FragColor=vec4(o*exp(-length(vV)*.018),1.);}`);
      for (const [n, a] of [['aA', A], ['aB', B], ['aC', C]]) m.geometry.setAttribute(n, new T.InstancedBufferAttribute(a, 4)); return m;
    },
    march(fs, o = {}) {
      const m = mat('', '', o); m.vertexShader = 'varying vec2 vN;void main(){vN=position.xy;gl_Position=vec4(position.xy,.9999,1.);}';
      m.fragmentShader = RAY + names + fs; m.depthTest = m.depthWrite = false; return put(new T.Mesh(new T.PlaneGeometry(2, 2), m), -5);
    },
    stars(n = 1500, r = 60) {
      return this.dots(n, `varying vec3 vC;void main(){vec3 p=normalize(aR.xyz-.5)*${r.toFixed(1)}*(.6+aR.w);vec4 m=view(p);gl_Position=projectionMatrix*m;
        float tw=.5+.5*sin(uTime*(1.+aR.x*3.)+aR.y*40.);vC=mix(vec3(.7,.8,1.),pal(aR.z),.5)*(.25+.5*tw+.8*band(aR.w))*.7;gl_PointSize=px(.09+.12*aR.y,m.z)+1.;}`);
    }
  };
}
const LIT = `varying vec3 vC,vNm,vV;varying float vG;`;
const SOLID = LIT + `void main(){vec3 n=normalize(vNm);if(!gl_FrontFacing)n=-n;vec3 v=normalize(vV);float f=pw(1.-max(0.,dot(n,v)),2.5);
 float d=.35+.65*max(0.,dot(n,normalize(vec3(.4,.8,.5))));vec3 h=normalize(v+vec3(.4,.8,.5));gl_FragColor=vec4(vC*(d*.55+vG)+vC*f*1.1+pw(max(0.,dot(n,h)),40.)*.5,1.);}`;

// ---- Spectrum Lab (drawn by scope.js) ----
add('spectrum-lab', 'Spectrum Lab', 'A precise sound analyzer. Drag or pinch to choose which frequencies to watch, and tap to measure one.', { flat: 1, d: 5, p: 0, s: 0, pal: 'Sunset' },
  [['pHigh', 'Loudest level shown (dB)', -60, 0, 0, 5], ['pLow', 'Quietest level shown (dB)', -140, -40, -105, 5], ['pSecs', 'Seconds of history', 2, 30, 10, 1], ['pFocus', 'Detail: sharp timing to sharp pitch', -2, 2, 0, 1], ['pAvg', 'Curve smoothing', 0, 1, .15, .05], ['pFall', 'Peak line falls (dB a second)', 0, 40, 4, 1], ['pCon', 'Color contrast', .5, 3, 1.2, .1], ['pSplit', 'Graph size', .15, .8, .42, .01]], () => {});
// ---- 0 ----
add('sound-waterfall', 'Sound Waterfall', 'A live spectrogram as a river: low notes on the left, high on the right. New sound appears at the back, flows forward and pours over the edge.', { pal: 'Neon', d: 13, p: .42, s: .05, swing: .5, y: -.4, fine: 1, glow: .55 },
  [['pTall', 'Wave height', 0, 3, 1], ['pSpan', 'Seconds shown', 2, 8, 5, .5], ['pDrop', 'Fall height', 4.5, 10, 6.5], ['pMist', 'Spray', 0, 3, 1], ['pRain', 'Color by pitch', 0, 1, .45], ['pGuide', 'Pitch guide', 0, 1, .5]], k => {
    // L is the distance along the water: a flat shelf (4), a rounded lip, then the drop, where the water speeds up.
    const FLOW = `const float A=4.,R=.8,W=11.5;float ageAt(float L){if(L<A)return .45*L/A;float d=(L-A)/pDrop,b=clamp(A*.55/(pDrop*.45),.2,.95),a=1.-b;return .45+.55*(-b+sqrt(b*b+4.*a*d))/(2.*a);}
      float amp(float x,float age){return fine(x,age*pSpan*60./512.);}
      vec3 path(float L,out vec3 n){if(L<A){n=vec3(0,1,0);return vec3(0.,2.,L-A-R);}float q=(L-A)/R;if(q<PI*.5){n=vec3(0.,cos(q),sin(q));return vec3(0.,2.-R,-R)+n*R;}n=vec3(0,0,1);return vec3(0.,2.-R-(L-A-R*PI*.5),0.);}
      vec3 tone(float x,float a){return pal(mix(.66-a*.62,x*.9,pRain));}
      float floorY(){return 2.-R-(pDrop-R*PI*.5);}`;
    const g = new T.PlaneGeometry(1, 1, Math.round(300 * Math.min(1.3, k.q)), Math.round(280 * Math.min(1.3, k.q)));
    const F = [50, 100, 200, 500, 1000, 2000, 5000, 10000], at = f => Math.log(f / LOW) / Math.log(HIGH / LOW);
    k.mesh(g, FLOW + `varying vec2 vU;varying float vL;varying vec3 vN2,vV;void main(){vU=uv;float L=uv.y*(A+pDrop);vL=L;vec3 n;vec3 p=path(L,n);float a=amp(uv.x,ageAt(L));p.x=(uv.x-.5)*W;
        float fall=smoothstep(A,A+1.5,L);p+=n*(a*pTall*mix(1.15,.6,fall)*smoothstep(0.,.25,L)+fall*.12*vn(vec3(uv.x*40.,L*.8-uTime*3.,0.)));vN2=n;vec4 m=view(p);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      FLOW + `uniform mat3 normalMatrix;varying vec2 vU;varying float vL;varying vec3 vN2,vV;
      void main(){float age=ageAt(vL),a=amp(vU.x,age);float e=.004;float dx=amp(vU.x+e,age)-amp(vU.x-e,age),dt=amp(vU.x,age+.006)-amp(vU.x,age-.006);
        float fall=smoothstep(A-.2,A+1.8,vL);float born=(uFRow*512.-age*pSpan*60.);float st=vn(vec3(vU.x*230.,mod(born,512.)*.10,3.))*.6+vn(vec3(vU.x*70.,mod(born,512.)*.05,9.))*.4;
        vec3 c=tone(vU.x,a);float hot=smoothstep(.7,1.2,a);
        vec3 col=c*(.018+a*.35+a*a*1.35)+vec3(1.)*hot*.55;col*=mix(1.,.45+1.1*st,fall);col+=tone(vU.x,.12)*fall*(pw(st,2.5)*.42+.012);
        vec3 n=normalize(normalMatrix*(vN2+vec3(-dx*2.2*pTall,0.,0.)+(vN2.y>.5?vec3(0.,0.,dt*1.6):vec3(0.,-dt*1.6,0.))));vec3 v=normalize(vV);col+=c*pw(1.-abs(dot(n,v)),3.)*(.10+a*.5)+vec3(1.)*pw(max(0.,dot(reflect(-v,n),normalize(vec3(-.3,.8,.5)))),26.)*(.05+a*.35);
        float gl=0.;${F.map(f => `gl=max(gl,smoothstep(1.6,.4,abs(vU.x-${at(f).toFixed(4)})/fwidth(vU.x)));`).join('')}col+=vec3(.5,.55,.65)*gl*pGuide*.22;
        float edge=smoothstep(0.,.015,vU.x)*smoothstep(1.,.985,vU.x);col+=c*smoothstep(.10,0.,vL)*(.5+a)*1.2;gl_FragColor=vec4(col*edge,1.);}`);
    // The pool the water lands in
    const w = new T.PlaneGeometry(1, 1); w.rotateX(-Math.PI / 2);
    k.mesh(w, FLOW + 'varying vec3 vP;void main(){vP=vec3(position.x*34.,floorY(),position.z*18.+8.9);gl_Position=proj(vP);}', FLOW + `varying vec3 vP;void main(){float z=max(0.,vP.z),x=vP.x/W+.5;float r=vn(vec3(vP.x*1.6,z*3.2-uTime*2.2,uTime*.5))-.5+.5*(vn(vec3(vP.x*5.,z*8.-uTime*4.,uTime))-.5);float xx=x+r*.035*(1.+z*.35);
      float in1=smoothstep(-.05,.03,xx)*smoothstep(1.05,.97,xx);float a=amp(xx,1.)*in1;float up=amp(xx,clamp(1.-z*.09,0.,1.))*in1;vec3 c=tone(xx,up);
      float foam=exp(-z*1.5)*(.35+a)*in1*(.55+.9*vn(vec3(vP.x*7.,z*9.-uTime*5.,uTime*2.)));float ring=pw(.5+.5*sin(z*5.-uFlow*6.+r*5.),6.)*exp(-z*.4);
      gl_FragColor=vec4((c*(up*up*.8+.02)*exp(-z*.22)+c*ring*(.05+.5*uBass)*exp(-pw(abs(x-.5)*1.6,4.))+c*foam*.8+vec3(foam*foam*.5))*exp(-abs(vP.x)*.05)*smoothstep(-.05,.1,vP.z),1.);}`);
    // Spray at the bottom, and loose drops falling with the sheet
    k.dots(Math.round(7000 * k.q), FLOW + `varying vec3 vC;void main(){float x=aR.x,t=fract(aR.y+uTime*(.35+.45*aR.z)),b=fract(aR.y*7.3);bool sp=aI<${Math.round(4600 * k.q)}.;vec3 p;float a,s;
      if(sp){a=amp(x,1.-t*.04);float h=(.45+a*3.4)*(.3+aR.w);p=vec3((x-.5)*W+(b-.5)*t*1.4,floorY()+h*4.*t*(1.-t),.15+t*(.3+2.2*aR.z));s=.05+.08*b;vC=mix(tone(x,a),vec3(1.),.35)*(.12+a*2.6)*(1.-t);}
      else{float L=A+t*pDrop;float g=ageAt(L);a=amp(x,g);vec3 n;p=path(L,n);p.x=(x-.5)*W;p+=n*(a*pTall*.8+.1+aR.w*.35*t);s=.03+.04*b;vC=mix(tone(x,a),vec3(1.),.3)*a*a*1.3*(1.-t*.4);}
      vC*=pMist;vec4 m=view(p);gl_Position=projectionMatrix*m;gl_PointSize=px(s,m.z)+.5;}`);
    // Pitch names standing on the back edge
    const c = document.createElement('canvas'); c.width = 2048; c.height = 96; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.font = '600 50px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    F.forEach(f => x.fillText(f < 1000 ? f + ' Hz' : f / 1000 + ' kHz', at(f) * 2048, 48)); const tex = new T.CanvasTexture(c); tex.anisotropy = 8;
    const l = new T.PlaneGeometry(11.5, .54); l.translate(0, 3.75, -5.1);
    k.mesh(l, 'varying vec2 vU;void main(){vU=uv;gl_Position=proj(position);}', 'uniform sampler2D uT;varying vec2 vU;void main(){gl_FragColor=vec4(vec3(.75,.8,.9)*texture2D(uT,vU).a*pGuide*1.3,1.);}', { add: 1, u: { uT: { value: tex } } }).material.addEventListener('dispose', () => tex.dispose());
    k.stars(700, 80);
  });
// ---- Light storm arena ----
add('light-storm', 'Light Storm Arena', 'Layers of dotted light lines burst out over a stadium stage, each ribbon riding its own part of the music.', { d: 15, p: .03, s: .05, swing: .32, y: .7, pal: 'Festival', glow: .8 },
  [['pLay', 'Layers', 1, 6, 4, 1], ['pRib', 'Ribbons', 4, 28, 16, 1, 1], ['pLin', 'Lines in each ribbon', 6, 44, 26, 2, 1], ['pWave', 'Waviness', 0, 2.5, 1], ['pReach', 'Reach', .4, 1.8, 1], ['pDots', 'Dotted lines', 0, 1, .65], ['pBeam', 'Stage beams', 0, 2, 1]], k => {
    const R = k.v('pRib'), M = Math.max(4, Math.round(k.v('pLin') * Math.min(1, k.q + .2))), seg = Math.round(130 * Math.min(1.2, k.q + .25));
    const FR = `varying float vU,vS,vB,vJ;varying vec3 vC;void main(){float d=abs(vS);float dots=mix(1.,smoothstep(.45,.15,abs(fract(vU*150.-uFlow*.7)-.5))*1.7,pDots);gl_FragColor=vec4(vC*pw(1.-d,1.2)*dots*(.13+1.5*vB*vB+.45*vB)*(.55+.9*vJ*vJ),1.);}`;
    // Long ribbons: u runs outward, j picks the line inside the ribbon, and each layer has its own depth and speed.
    k.many(k.strip(seg), R * M, `varying float vU,vS,vB,vJ;varying vec3 vC;vec3 rib(float r,float j,float u){float lay=mod(r,pLay),lz=(lay-(pLay-1.)*.5)*1.25;vec3 s=h13(r*7.+3.);float t=uFlow*(.55+.18*lay),x=fract(r*.381)*.8+.04;float b=(hist(x,u*.45)+hist(x,u*.45+.03)+hist(x,u*.45+.06)+hist(x+.03,u*.45+.045))*.25;
        float a=(r+.5)/${R}.*TAU+.35*sin(uTime*.13+r*2.);vec2 d=vec2(cos(a)*1.5,sin(a)*.78+.12),n=normalize(vec2(-d.y,d.x));float len=(4.6+4.4*s.x)*pReach;vec2 p=d*len*(u+.02);
        float w=sin(u*(5.+3.*s.y)-t*1.6+s.z*6.+j*.38)*(.18+u*1.25)+.32*sin(u*9.-t*2.3+s.x*9.+j*.7)*u;p+=n*w*pWave*(.75+.45*b);
        float tw=u*4.6+uTime*.35+s.y*6.;float open=(.05+.85*pw(sin(min(u*1.08,1.)*PI),1.4))*(.6+.6*b+.25*uBass);p+=n*j*open*cos(tw);return vec3(p.x,p.y+1.1,lz+sin(u*4.+t+s.x*6.)*1.1*u+j*open*sin(tw)*.9);}
      void main(){float r=floor(aI/${M}.),j=mod(aI,${M}.)/${Math.max(1, M - 1)}.*2.-1.,u=position.x;vU=u;vS=position.y;vJ=j;vB=hist(fract(r*.381)*.8+.04,u*.45);vC=pal(r*.29+u*.16)*pw(1.-u,.55)*smoothstep(0.,.05,u);gl_Position=ribbon(rib(r,j,u),rib(r,j,u+.006),vS,.011+.012*vB);}`, FR, { add: 1 });
    // The knot in the middle, with three flat rings around it
    k.many(k.strip(seg), 11 * 16, `varying float vU,vS,vB,vJ;varying vec3 vC;vec3 lp(float r,float j,float u){float q=u*TAU,t=uFlow*.5;vec3 s=h13(r*5.+11.);vec3 p;if(r<3.){float R=2.05+r*.42+j*.17+.35*uBass;p=vec3(cos(q)*R,sin(q*2.+t*2.)*.05,sin(q)*R*.95);p.yz*=rot(.32+.12*sin(uTime*.2+r));p.xy*=rot(-.16+r*.12);}
        else{float R=(1.15+.5*s.x+.55*uBass)+j*(.12+.35*uMid);p=vec3(cos(q+j*.2),sin(q*(1.+floor(s.y*2.))+j*.35+t),sin(q*(1.+floor(s.z*3.))+t*.7+j*.3))*R;p*=1.+.14*sin(q*5.+t*3.+r);p.xz*=rot(t*.4+r);p.xy*=rot(r*1.3+t*.2);}return p+vec3(0.,1.1,0.);}
      void main(){float r=floor(aI/16.),j=mod(aI,16.)/15.*2.-1.,u=position.x;vU=u*.9;vS=position.y;vJ=j;vB=hist(fract(r*.27)*.7+.03,abs(u*2.-1.)*.2)*.8+.1;vC=pal(r*.17+u*.3)*.42;gl_Position=ribbon(lp(r,j,u),lp(r,j,u+.005),vS,.011+.01*vB);}`, FR, { add: 1 });
    // Comet streaks and sparks
    k.many(k.strip(12), 70, `varying float vU,vS;varying vec3 vC;void main(){float t=fract(aR.x+uFlow*.10*(1.+aR.y));float a=aR.z*TAU;vec3 d=normalize(vec3(cos(a)*1.4,sin(a)*.9+.15,(aR.w-.5)*1.4));float s=1.+t*11.;float u=position.x;vU=u;vS=position.y;vC=pal(aR.w)*(1.-t)*smoothstep(0.,.1,t)*(.15+1.8*band(aR.y));gl_Position=ribbon(vec3(0.,1.1,0.)+d*(s+u*1.1),vec3(0.,1.1,0.)+d*(s+u*1.1+.1),vS,.022);}`,
      'varying float vU,vS;varying vec3 vC;void main(){gl_FragColor=vec4(vC*vU*vU*(1.-abs(vS)),1.);}', { add: 1 });
    k.dots(Math.round(2600 * k.q), `varying vec3 vC;void main(){vec3 d=normalize(aR.xyz-.5);float r=1.+pw(fract(aR.w+uFlow*.03),.7)*9.;vec4 m=view(d*vec3(1.4,.9,.8)*r+vec3(0.,1.1,0.));gl_Position=projectionMatrix*m;gl_PointSize=px(.03+.04*aR.x,m.z);vC=pal(aR.y)*(.06+1.5*pw(hist(aR.z,r*.05),2.))*step(-3.3,(d.y*.9*r));}`);
    // Stage beams
    k.many(k.strip(16), 18, `varying float vU,vS,vB;varying vec3 vC;void main(){float s=mod(aI,2.)*2.-1.,i=floor(aI/2.);vB=band(i*.09+.03);vec3 o=vec3(s*(1.5+i*.62),-3.05,-.6-mod(i,3.)*.5);float sw=sin(uFlow*.45+i*.8)*.28;vec3 d=normalize(vec3(s*(.12+i*.13+sw),1.,-.18+.1*sin(i*3.)));float u=position.x;vU=u;vS=position.y;vC=pal(.02+mod(i,3.)*.17);gl_Position=ribbon(o+d*13.*u,o+d*13.*(u+.03),vS,.05+u*.62);}`,
      'varying float vU,vS,vB;varying vec3 vC;void main(){float d=abs(vS);float h=.6+.6*vn(vec3(vU*9.-uTime*.7,vS*2.,uTime*.3));gl_FragColor=vec4(vC*(pw(1.-d,1.3)*.30+exp(-d*14.)*.25)*h*pw(1.-vU,1.4)*(.18+1.3*vB+.3*uBeat)*pBeam,1.);}', { add: 1 });
    // Floor, neon stage rings, desk and light towers
    const f = new T.PlaneGeometry(60, 34); f.rotateX(-Math.PI / 2); f.translate(0, -3.4, 2);
    k.mesh(f, 'varying vec3 vP;void main(){vP=position;gl_Position=proj(position);}', `varying vec3 vP;void main(){float d=length(vP.xz*vec2(.75,1.));float n=fbm(vec3(vP.xz*.6,uTime*.25));vec3 c=pal(.02)*exp(-d*.45)*(.10+.5*uBass)*(.4+n)+pal(.3)*exp(-abs(d-4.5)*1.2)*.05*(1.+2.*uMid);gl_FragColor=vec4(c+vec3(.002,.003,.006),1.);}`);
    k.many(k.strip(90), 9, `varying float vS,vB;varying vec3 vC;vec3 c(float i,float u){float a=u*TAU;float g=floor(i/3.),q=mod(i,3.);float R=g<.5?1.7+q*.28:1.25-q*.3;float x=g<.5?0.:(g<1.5?-3.:3.);return vec3(x+cos(a)*R,-3.32+(g<.5?.12*(2.-q):.05*q),sin(a)*R*.9);}void main(){vS=position.y;vB=band(aI*.07);vC=mix(pal(.02+aI*.06),vec3(1.),.25);gl_Position=ribbon(c(aI,position.x),c(aI,position.x+.01),vS,.035);}`, 'varying float vS,vB;varying vec3 vC;void main(){gl_FragColor=vec4(vC*pw(1.-abs(vS),1.5)*(.3+1.7*vB),1.);}', { add: 1 });
    const L = [], rod = (a, b, r, o = {}) => L.push({ a, b, ra: r, rb: r, h: 0, sway: 0, g: -1, ...o });
    for (const s of [-1, 1]) { const x = s * 4.7; for (const [dx, dz] of [[-.16, -.16], [.16, -.16], [-.16, .16], [.16, .16]]) rod([x + dx, -3.4, -.6 + dz], [x + dx, .55, -.6 + dz], .022); for (let i = 0; i < 13; i++) { const y = -3.3 + i * .3, z = i % 2 ? .16 : -.16; rod([x - .16, y, -.6 + z], [x + .16, y + .3, -.6 + z], .013); } for (let i = 0; i < 7; i++) rod([x - s * .5, -.05 - i * .27, -.45], [x - s * .5 + .001, -.3 - i * .27, -.45 + i * .02], .19); }
    // The DJ: head, body, arms and legs
    const D = (a, b, r, r2 = r) => L.push({ a, b, ra: r, rb: r2, h: 0, sway: 0, g: -2 }); D([0, -2.02, -.3], [0, -1.83, -.3], .085); D([0, -2.6, -.3], [0, -2.07, -.3], .12, .15); D([-.14, -2.14, -.3], [-.3, -2.4, -.12], .045); D([-.3, -2.4, -.12], [-.2, -2.52, .12], .04); D([.14, -2.14, -.3], [.31, -2.38, -.12], .045); D([.31, -2.38, -.12], [.2, -2.52, .12], .04); D([-.07, -3.1, -.3], [-.07, -2.55, -.3], .06); D([.07, -3.1, -.3], [.07, -2.55, -.3], .06);
    k.limbs(L);
    const desk = new T.BoxGeometry(1.7, .5, .5, 1, 1, 1); desk.translate(0, -2.83, .15);
    k.mesh(desk, 'varying vec2 vU;varying vec3 vNm,vP;void main(){vU=uv;vP=position;vNm=normal;gl_Position=proj(position);}', `varying vec2 vU;varying vec3 vNm,vP;void main(){vec2 e=abs(vU*2.-1.);float l=smoothstep(.93,.98,max(e.x*1.02,e.y*.98));float b=band(abs(vP.x)*1.0);float bar=step(abs(vNm.z),1.1)*step(.5,vNm.z)*step(vU.y,.1+b*.8)*step(.25,fract(vU.x*28.));gl_FragColor=vec4(pal(.02)*l*.9+pal(.1+abs(vP.x)*.3)*bar*.55+vec3(.004),1.);}`);
    // Back light and haze behind the desk
    const bk = new T.PlaneGeometry(9, 5); bk.translate(0, -2, -1.4);
    k.mesh(bk, 'varying vec2 vU;void main(){vU=uv*2.-1.;gl_Position=proj(position);}', 'varying vec2 vU;void main(){float n=fbm(vec3(vU*vec2(4.,2.5)+vec2(0.,-uTime*.15),uTime*.12));float r=length(vU*vec2(1.,1.2));gl_FragColor=vec4(mix(pal(.05),vec3(1.),.35)*max(0.,exp(-r*3.2)-.04)*(.3+n)*(.22+.8*uBass+.4*uBeat),1.);}', { add: 1, order: -1 });
    // Two stands full of people with phone lights
    k.dots(Math.round(9000 * k.q), `varying vec3 vC;void main(){float s=aR.x<.5?-1.:1.;float row=floor(aR.y*22.);float along=aR.z;float jump=abs(sin(uFlow*3.+aR.w*40.))*.09*(.3+uBass*2.);vec3 p=vec3(s*(7.+row*.33+along*1.5),-3.5+row*.155+jump+floor(row/11.)*.45,5.5-along*13.)+(vec3(fract(aR.w*91.),fract(aR.w*57.),fract(aR.w*33.))-.5)*vec3(.3,.12,.5);float ph=step(.93,aR.w);float fl=.4+.6*sin(uTime*(2.+aR.z*3.)+aR.y*50.);
      vec4 m=view(p);gl_Position=projectionMatrix*m;gl_PointSize=px(mix(.085,.05,ph),m.z)+.4;float lit=exp(-abs(p.z)*.10);vC=mix(mix(pal(aR.z*.5+.02),vec3(.6),.4)*(.08+.26*uLevel+.14*uBeat)*lit,vec3(.9,.95,1.)*(.25+1.4*band(aR.y))*fl,ph);}`);
    k.stars(900, 70);
  });
// ---- Magnetic pool ----
add('magnetic-pool', 'Magnetic Pool', 'Black magnetic liquid rises into spikes for every note, while beats drop splashes that spread oil-slick rings.', { d: 9, p: .52, s: .05, y: .1, min: .16, pal: 'Oil slick', glow: .4, flash: .1 },
  [['pSpike', 'Spike height', 0, 2.5, 1], ['pCell', 'Spike spacing', .4, 1.1, .66], ['pArea', 'Spiky area', 1, 4.5, 2.9], ['pRing', 'Ripple strength', 0, 2.5, 1], ['pFilm', 'Oil colors', 0, 2, 1], ['pSharp', 'Sharpness', 1, 4, 2]], k => {
    const N = 12, Dp = { value: Array.from({ length: N }, (_, i) => new T.Vector4(0, 0, -99, 0)) }, clk = { value: 0 };
    const H = `uniform vec4 uD[${N}];uniform float uClk;
      float cell(vec2 id,vec2 p){vec2 c=vec2(id.x+.5*mod(id.y,2.),id.y*.866)*pCell;float r=length(c);float w=smoothstep(pArea+.35,pArea-.7,r);if(w<=0.)return 0.;float b=band(r/pArea*.75+.05*h21(id));float d=sqrt(dot(p-c,p-c)+.0009)/(pCell*.60);return pw(1.-d,pSharp)*w*(.38+1.75*b+.25*uBass)*pSpike*(1.15-.35*r/pArea);}
      float hgt(vec2 p){float r=length(p),h=0.;if(r<pArea+1.){vec2 g=vec2(p.x,p.y/.866)/pCell;float y=floor(g.y+.5);for(float j=-1.;j<=1.;j++){float yy=y+j;float x=floor(g.x-.5*mod(yy,2.)+.5);for(float i=-1.;i<=1.;i++)h=max(h,cell(vec2(x+i,yy),p));}h+=.16*exp(-r*r/(pArea*pArea)*1.6)*(.4+1.3*uBass)*pSpike*smoothstep(pArea+1.,pArea,r);}
        for(int i=0;i<${N};i++){float t=uClk-uD[i].z;if(t<0.||t>5.)continue;vec2 q=p-uD[i].xy;float d=length(q),s=uD[i].w*pRing;float front=t*1.25;if(d<front+.5){float env=smoothstep(front+.25,front-.25,d)*exp(-t*.62)*exp(-d*.42);h+=.085*s*sin((d-front)*13.)*env;}
          if(t<.6&&d<1.2){float R=.16+t*.75;float cr=exp(-pw(abs(d-R)*13.,2.));h+=s*cr*.62*sin(min(1.,t/.6)*PI)*(.55+.45*cos(atan(q.y,q.x)*9.+uD[i].x*9.));h-=s*.24*exp(-d*d*16.)*sin(min(1.,t/.6)*PI);}else if(t<1.25&&d<.6){h+=s*.95*exp(-d*d*90.)*sin((t-.6)/.65*PI);}}
        return h+.004*(sin(p.x*3.1+uTime)+sin(p.y*3.7-uTime*.8+p.x*1.3)+.6*sin(p.x*6.3-p.y*5.1+uTime*1.4));}
      vec3 pos(vec2 p){float h=hgt(p);float r=length(p);return vec3(p.x+p.x*h*.13*smoothstep(pArea+1.,pArea,r),h,p.y+p.y*h*.13*smoothstep(pArea+1.,pArea,r));}`;
    const ENV = `vec3 env(vec3 r,float th){float a=atan(r.z,r.x);float up=r.y;float low=smoothstep(.26,.16,up)*smoothstep(-.35,-.2,up);float box=low*smoothstep(.55,.8,sin(a*3.+.7))*.9+smoothstep(.035,.0,abs(up-.06)-.015)*.7;vec3 film=pal(th);return film*box*(1.7*pFilm)+mix(film,vec3(1.),.5)*box*.28+vec3(.010,.011,.016)*(1.+up);}`;
    const s = Math.round(330 * Math.min(1.35, k.q + .1)), g = new T.PlaneGeometry(2, 2, s, s);
    k.mesh(g, H + `varying vec2 vQ;varying vec3 vW;void main(){vec2 u=position.xy;vQ=sign(u)*(abs(u)*.42+pow(abs(u),vec2(2.2))*.58)*8.6;vW=pos(vQ);gl_Position=proj(vW);}`,
      H + ENV + `varying vec2 vQ;varying vec3 vW;uniform vec3 uCamP;void main(){float R=length(vQ);if(R>8.3)discard;float e=.012+.004*R;vec3 a=pos(vQ+vec2(e,0.))-pos(vQ-vec2(e,0.)),b=pos(vQ+vec2(0.,e))-pos(vQ-vec2(0.,e));vec3 n=normalize(cross(b,a));vec3 v=normalize(uCamP-vW);if(dot(n,v)<0.)n=normalize(n-2.*dot(n,v)*v);vec3 r=reflect(-v,n);
        float th=0.;float near=0.;for(int i=0;i<${N};i++){float t=uClk-uD[i].z;if(t<0.||t>7.)continue;float d=length(vQ-uD[i].xy);float fr2=.35+t*1.05;float w=smoothstep(fr2,fr2-.5,d)*exp(-t*.36)*exp(-d*.30)*uD[i].w*1.25;near+=w;th+=w*(d*1.7-t*.35);}
        float nz=fbm(vec3(vQ*.55,uTime*.07));float fr=pw(1.-max(0.,dot(n,v)),3.);th=th*.7+nz*.8+.45*(1.-dot(n,v))+vW.y*.35+uTime*.015;float spike=smoothstep(.12,.6,vW.y);
        vec3 c=env(r,th);float flatf=smoothstep(.75,.98,n.y);vec3 oil=pal(th*1.3);oil=mix(oil*oil,oil,.65);c+=oil*pFilm*(flatf*(pw(min(near,1.),1.5)*.62+.003)*(.30+.9*smoothstep(.36,.64,nz))*(.55+.45*sin(near*3.+vW.y*60.))+fr*.05+spike*fr*.8);
        vec3 l=normalize(vec3(-.35,.9,-.45));c+=vec3(1.)*pw(max(0.,dot(r,l)),500.)*1.6+mix(pal(th+.2),vec3(1.),.4)*pw(max(0.,dot(r,normalize(vec3(.8,.12,.2)))),30.)*.5;c+=pal(length(vQ)/pArea*.6)*spike*uBeat*.05;c*=mix(1.,.25,smoothstep(5.5,8.3,R));gl_FragColor=vec4(c,1.);}`, { u: { uD: Dp, uClk: clk } });
    const rim = new T.TorusGeometry(8.4, .16, 16, 160); rim.rotateX(Math.PI / 2);
    k.mesh(rim, 'varying vec3 vNm,vV;void main(){vec4 m=view(position);vV=-m.xyz;vNm=normalMatrix*normal;gl_Position=projectionMatrix*m;}', 'varying vec3 vNm,vV;void main(){vec3 n=normalize(vNm),v=normalize(vV);float f=pw(1.-abs(dot(n,v)),3.);gl_FragColor=vec4(vec3(.01)+vec3(.5,.6,.75)*(f*.18+pw(max(0.,dot(reflect(-v,n),normalize(vec3(-.2,.9,.3)))),20.)*.5),1.);}');
    // Flying droplets
    k.many(new T.SphereGeometry(1, 14, 10), N * 20, H + LIT + `varying float vT;void main(){int b=int(floor(aI/20.));vec4 D=uD[b];float t=uClk-D.z-.12*aR.y;float a=aR.x*TAU,sp=.35+aR.z*1.1,vy=1.6+aR.w*2.7;vec3 p=vec3(D.x+cos(a)*(.25+sp*t),vy*t-2.4*t*t+.05,D.y+sin(a)*(.25+sp*t));float s=(t<0.||p.y<0.)?0.:(.018+.045*aR.y*aR.y)*D.w*min(1.,pRing+.3);vT=aR.x+aR.z;vec4 m=view(p+position*s);vV=(inverse(viewMatrix)*vec4(0.,0.,0.,1.)).xyz-p;vNm=normal;vC=vec3(1.);vG=0.;gl_Position=projectionMatrix*m;}`,
      ENV + LIT + 'varying float vT;void main(){vec3 n=normalize(vNm),v=normalize(vV);vec3 r=reflect(-v,n);float f=pw(1.-max(0.,dot(n,v)),2.);gl_FragColor=vec4(env(r,vT+n.y*.4)+pal(vT)*f*.5+pw(max(0.,dot(r,normalize(vec3(-.35,.9,-.45)))),40.)*1.5,1.);}', { u: { uD: Dp, uClk: clk } });
    let i = 0, wait = 0; const fall = p => { const a = Math.random() * 6.283, r = Math.min(7, k.v('pArea') + .8 + Math.random() * 2.6); Dp.value[i++ % N].set(Math.cos(a) * r, Math.sin(a) * r, clk.value, p); };
    for (let j = 0; j < 6; j++) { fall(.8); Dp.value[j].z = -.5 * j - .2; }
    return (dt, a) => { clk.value += dt; wait -= dt; if (a.hit && wait < .4) { fall(.55 + a.bass * .7); wait = .6; } else if (wait < -.6) { fall(.3 + a.level * .8); wait = .75; } };
  });
// ---- Singing shell reef ----
add('shell-reef', 'Singing Shell Reef', 'A glass shell plays the music: deep notes light its widest chambers and high notes its heart, over a reef of swaying coral.', { d: 11.5, p: .03, s: .05, swing: .38, y: 0, min: -.06, pal: 'Reef', glow: .5 },
  [['pGlow', 'Shell glow', .2, 2.5, 1], ['pRibs', 'Shell ribs', 8, 28, 17, 1], ['pFlow', 'Energy ribbons', 0, 2, 1], ['pSway', 'Current', 0, 3, 1], ['pPulse', 'Jellyfish swim', 0, 2.5, 1], ['pNum', 'Jellyfish', 0, 14, 9, 1, 1], ['pReef', 'Coral amount', .2, 1.8, 1, .1, 1]], k => {
    const ground = (x, z) => -3.75 + Math.pow(Math.min(9, Math.abs(x)) / 6.5, 2) * 1.35 - z * .10;
    // Deep water with light shafts
    k.march(`void main(){vec3 d=ray();float y=d.y;vec3 deep=mix(vec3(.001,.006,.014),vec3(.002,.034,.052),smoothstep(-.35,.6,y));float a=atan(d.x,1.35-y);float s=vn(vec3(a*11.,uTime*.12,1.))*.6+vn(vec3(a*27.,uTime*.2,5.))*.4;float ray=pw(s,3.)*smoothstep(-.35,.55,y)*exp(-abs(a)*1.5);gl_FragColor=vec4(deep+vec3(.03,.20,.24)*ray*(.45+.9*uLevel)+pal(.1)*ray*uBass*.10,1.);}`);
    const g = new T.PlaneGeometry(1, 1, Math.round(620 * Math.min(1.2, k.q + .2)), 48);
    // The spiral: every turn is about twice as wide as the last, so the tube just touches itself.
    const SH = `const float TH=23.3;vec3 shell(float u,float f,out float th){th=u*TH;float r=.178*exp(.1092*th),c=.335*r;float lip=smoothstep(.965,1.,u);c*=1.+lip*.28;float rb=pw(abs(cos((th*pRibs/TAU+.35*cos(f))*PI)),6.);c*=1.+.085*rb*smoothstep(4.,9.,th);float cr=cos(f),sr=sin(f);r+=cr*c;return vec3(cos(-th-.17)*r,sin(-th-.17)*r,sr*c*1.12);}`;
    const SPIN = 'p.xz*=rot(.28*sin(uTime*.23));p.yz*=rot(.12*sin(uTime*.31));p*=1.+.035*uBeat;p.y+=.25+.10*sin(uTime*.5);';
    k.mesh(g, SH + `varying float vT,vF,vB;varying vec3 vNm,vV;void main(){float th,q;float f=uv.y*TAU;vec3 p=shell(uv.x,f,th);vec3 a=shell(min(uv.x+.0015,1.),f,q)-shell(max(uv.x-.0015,0.),f,q),b=shell(uv.x,f+.03,q)-shell(uv.x,f-.03,q);vec3 n=normalize(cross(a,b)+1e-7);vT=th;vF=f;vB=band(1.-uv.x*.97);{${SPIN}}vec3 pn=n;pn.xz*=rot(.28*sin(uTime*.23));vec4 m=view(p);vV=-m.xyz;vNm=normalMatrix*pn;gl_Position=projectionMatrix*m;}`,
      `const float TH=23.3;varying float vT,vF,vB;varying vec3 vNm,vV;void main(){vec3 n=normalize(vNm),v=normalize(vV);float fr=pw(1.-abs(dot(n,v)),2.);float x=vT*pRibs/TAU+.35*cos(vF);float d=abs(fract(x)-.5);float rib=smoothstep(.40,.49,d);float soft=smoothstep(.15,.5,d);float u=vT/TH;float run=hist(.08,(1.-u)*.55);
        float grow=smoothstep(1.5,7.,vT);vec3 c=pal(u*.55-.05+.06*sin(vF)),c2=pal(u*.55+.22);float film=vn(vec3(vF*2.,vT*1.3,uTime*.3));gl_FragColor=vec4((c*(fr*(.20+.75*vB)+rib*(.10+1.05*vB+.5*run*run)*mix(.5,1.,grow)+soft*.05*(1.+3.*vB)+.012)+c2*film*film*.16*(.25+vB+uMid)+mix(c,vec3(1.),.5)*rib*fr*.30+mix(c,vec3(1.),.4)*smoothstep(.985,1.,u)*.5)*pGlow*.6,1.);}`, { add: 1 });
    // Bright line along the outside seam of the spiral
    k.many(k.strip(420), 2, SH + `varying float vS,vU,vB;void main(){float u=position.x,q;float f=aI<.5?.55*PI:PI*.98;vec3 p=shell(u*.998,f,q);vec3 a=p;{${SPIN}a=p;}p=shell(min(u*.998+.002,1.),f,q);{${SPIN}}vS=position.y;vU=u;vB=band(1.-u*.97);gl_Position=ribbon(a,p,vS,.010+.03*u);}`,
      'varying float vS,vU,vB;void main(){gl_FragColor=vec4(mix(pal(vU*.55),vec3(1.),.35)*pw(1.-abs(vS),1.5)*(.22+1.5*vB+pw(hist(.08,(1.-vU)*.55),2.))*pGlow*.7,1.);}', { add: 1 });
    // Ribbons of dust circling the shell
    k.many(k.strip(200), 6 * 12, `varying float vU,vS,vB,vJ;varying vec3 vC;vec3 en(float r,float j,float u){float q=u*TAU*.8+r*1.05+uFlow*.22*(mod(r,2.)*2.-1.);float w=uFlow*.7+r*2.;float R=3.0+.16*r+.30*sin(q*4.+w)+.16*sin(q*7.-w*1.3)+.35*uBass+j*(.05+.20*pw(sin(u*PI),2.)*(1.+uMid));return vec3(cos(q)*R*1.04,sin(q)*R*.98+.25,sin(q*3.+w+j*.6)*.65+(r-2.5)*.12);}
      void main(){float r=floor(aI/12.),j=mod(aI,12.)/11.*2.-1.,u=position.x;vU=u;vS=position.y;vJ=j;vB=hist(r*.13+.04,u*.4);vC=pal(r*.19+u*.25);gl_Position=ribbon(en(r,j,u),en(r,j,u+.006),vS,.010+.014*vB);}`,
      'varying float vU,vS,vB,vJ;varying vec3 vC;void main(){float dots=.45+.9*smoothstep(.4,.1,abs(fract(vU*120.-uFlow*.8+vJ*3.)-.5));gl_FragColor=vec4(vC*(1.-abs(vS))*pw(sin(vU*PI),1.3)*dots*(.10+1.1*vB)*pFlow,1.);}', { add: 1 });
    // Jellyfish around the edges
    const n = k.v('pNum');
    if (n) {
      const HEAD = `float phs(float i){return uFlow*1.05+i*1.9;}float siz(float i){return i<6.?.62+.25*h11(i+4.):.26+.16*h11(i+9.);}vec3 home(float i){vec3 r=h13(i*5.3+2.);float s=mod(i,2.)*2.-1.;float far=step(6.,i);return vec3(s*(4.3+r.x*1.5+far*(r.z*2.5-1.))+sin(uTime*.17+i*2.)*.35,mix(2.3-floor(i*.5)*1.5+r.y*.7,(r.y-.4)*5.,far)+sin(phs(i))*.10*pPulse+sin(uTime*.23+i)*.2,mix(.4+r.z*1.4,-3.-r.z*2.,far));}
        float sq(float i,float y){return 1.+pPulse*(.10+.30*uBass)*sin(phs(i)-y*1.6);}vec3 lean(float i,vec3 p){p.xy*=rot((mod(i,2.)*2.-1.)*-.22+.1*sin(uTime*.4+i));return p;}`;
      k.many(new T.SphereGeometry(1, 56, 26, 0, Math.PI * 2, 0, Math.PI * .6), n, HEAD + `varying vec3 vNm,vV,vP;varying float vI,vB;void main(){float y=1.-position.y;vec3 p=position;float s=sq(aI,y);p.xz*=mix(1.,s,smoothstep(0.,1.2,y));p.y*=.88/mix(1.,s,.5);float a=atan(position.z,position.x);p*=1.+.045*sin(a*14.)*smoothstep(.7,1.3,y);vI=aI;vB=band(fract(aI*.37)*.7+.03);vP=position;vec4 m=view(home(aI)+lean(aI,p*siz(aI)));vV=-m.xyz;vNm=normalMatrix*lean(aI,normal);gl_Position=projectionMatrix*m;}`,
        `varying vec3 vNm,vV,vP;varying float vI,vB;void main(){float f=1.-abs(dot(normalize(vNm),normalize(vV)));float a=atan(vP.z,vP.x);float rib=pw(abs(cos(a*7.)),14.)*smoothstep(1.,.3,vP.y);float petal=smoothstep(.75,.9,vP.y)*(.5+.5*cos(a*4.));float dots=smoothstep(.8,.95,vn(vP*13.+vI*3.));float edge=smoothstep(-.18,-.3,vP.y);vec3 c=pal(vI*.21+.10*vP.y);gl_FragColor=vec4((c*(pw(f,1.8)*.7+rib*.18+dots*.35+edge*.6+.07)+mix(c,vec3(1.),.35)*petal*(.25+.9*vB))*(.42+1.2*vB+.25*uBeat)*(vI<6.?1.:.45),1.);}`, { add: 1 });
      // 16 thin tentacles and 4 frilly arms each
      k.many(k.strip(46), n * 20, HEAD + `varying float vU,vS,vB,vI,vA;vec3 ten(float i,float t,float u){float arm=step(16.,t);float a=t/mix(16.,4.,arm)*TAU+i;float R=mix(.9,.22,arm)*sq(i,1.4+u*2.);float len=mix(2.1+h11(t+i*9.)*1.6,2.7,arm);float w=u*(.22+.25*uMid)*(.4+pSway*.6);vec3 p=vec3(cos(a)*R*(1.-u*.45),-.2-u*len,sin(a)*R*(1.-u*.45));p.x+=sin(u*5.-phs(i)+t)*w;p.z+=cos(u*4.3-phs(i)*.9+t*2.)*w;return home(i)+lean(i,p*siz(i));}
        void main(){float i=floor(aI/20.),t=mod(aI,20.),u=position.x;vA=step(16.,t);vU=u;vS=position.y;vI=i;vB=hist(fract(i*.37)*.7+.03,u*.35);float wd=mix(.014,.13*(1.-u*.6)*(1.+.45*sin(u*38.-uFlow*2.+t+position.y*1.5)),vA)*siz(i);gl_Position=ribbon(ten(i,t,u),ten(i,t,u+.02),vS,wd);}`,
        'varying float vU,vS,vB,vI,vA;void main(){float d=abs(vS);float a=mix(1.-d,.16+.75*smoothstep(.7,.98,d)+.25*exp(-d*9.),vA);gl_FragColor=vec4(pal(vI*.21+vU*.14)*a*pw(1.-vU,.8)*(.16+1.1*vB)*(vI<6.?1.:.45),1.);}', { add: 1 });
    }
    // Sea bed
    const sea = new T.PlaneGeometry(26, 13, 130, 70); sea.rotateX(-Math.PI / 2);
    k.mesh(sea, 'varying vec3 vW,vV;varying float vN1;void main(){vec3 p=position;p.z-=1.5;float s=pw(min(9.,abs(p.x))/6.5,2.)*1.35;float n=fbm(vec3(p.x*.9,p.z*.9,2.));p.y=-3.75+s-p.z*.10+(n-.5)*1.2-.12+(vn(vec3(p.x*4.,p.z*4.,1.))-.5)*.28;vN1=n;vec4 m=view(p);vW=p;vV=m.xyz;gl_Position=projectionMatrix*m;}',
      'varying vec3 vW,vV;varying float vN1;void main(){vec3 n=normalize(cross(dFdx(vW),dFdy(vW)));if(n.y<0.)n=-n;float ca=pw(vn(vec3(vW.xz*2.2+uTime*.2,uTime*.35)),4.)*.8;float fog=exp(vV.z*.05);vec3 c=vec3(.016,.050,.056)*(.35+1.1*max(0.,dot(n,normalize(vec3(0.,.8,.5)))))+vec3(.03,.13,.14)*ca*(.5+uLevel)+pal(vN1*.8)*smoothstep(.62,.8,vn(vW*6.))*.05*(.4+2.*uMid);c+=pal(.1)*exp(-length(vW.xz*vec2(.45,.7)))*.06*(.4+2.*uBass);gl_FragColor=vec4(c*fog,1.);}');
    // Coral: every branch, tube, tentacle and blade is one tapered limb
    const L = [], rnd = (a, b) => a + Math.random() * (b - a), amt = k.v('pReef');
    const branch = (a, dir, len, r, depth, h, flat) => { const b = a.map((v, i) => v + dir[i] * len); L.push({ a, b, ra: r, rb: r * .74, h, sway: .10, g: depth ? .25 : 1 }); if (!depth) return; const kids = depth > 2 ? 3 : 2; for (let i = 0; i < kids; i++) { const s = (i - (kids - 1) / 2) * rnd(.65, 1), t = rnd(-.45, .45) * flat, c = Math.cos(s), q = Math.sin(s); const d = [dir[0] * c - dir[1] * q, dir[0] * q + dir[1] * c, dir[2] + t], l = Math.hypot(...d); if (d[1] < .1) d[1] = .1; branch(b, d.map(v => v / l), len * rnd(.7, .92), r * .74, depth - 1, h + .02, flat); } };
    const spot = (i, n) => { const s = i % 2 ? 1 : -1, x = s * (1.9 + Math.pow((i + .5) / n, .8) * 5.2 + rnd(-.3, .3)), z = rnd(-1.6, 2.2); return [x, ground(x, z) - .05, z]; };
    const many = (n, f) => { n = Math.round(n * amt); for (let i = 0; i < n; i++) f(spot(i, n), i); };
    many(11, (p, i) => branch(p, [rnd(-.2, .2), 1, 0], rnd(.28, .42), rnd(.055, .085), 4, [.55, .78, .5, .33][i % 4] + rnd(-.03, .03), 1));
    many(7, (p, i) => { const R = rnd(.42, .7), h = [.02, .8, .55][i % 3]; for (let j = 0; j < 80; j++) { const y = 1 - j / 80 * .95, a = j * 2.4, q = Math.sqrt(1 - y * y), d = [Math.cos(a) * q, y, Math.sin(a) * q]; L.push({ a: p.map((v, x) => v + d[x] * R * .3), b: p.map((v, x) => v + d[x] * R), ra: .032, rb: .042, h, sway: .32, g: .9 }); } });
    many(8, (p, i) => { const h = [.36, .52, .05][i % 3]; for (let j = 0; j < 9; j++) { const a = j * 2.4, r = Math.sqrt(j) * .15; const b = [p[0] + Math.cos(a) * r, p[1] + rnd(.3, .75), p[2] + Math.sin(a) * r]; L.push({ a: [p[0] + Math.cos(a) * r * .6, p[1] - .1, p[2] + Math.sin(a) * r * .6], b, ra: .085, rb: .115, h, sway: 0, g: 2 }); } });
    many(12, (p, i) => { const N = 3 + i % 3; for (let j = 0; j < N; j++) { let a = [p[0] + rnd(-.25, .25), p[1] - .1, p[2] + rnd(-.25, .25)]; const T2 = rnd(1.3, 2.9), ph = rnd(0, 6), S = 9, r = rnd(.045, .09); for (let q = 0; q < S; q++) { const u = (q + 1) / S, b = [a[0] + Math.sin(u * 5 + ph) * .10, a[1] + T2 / S, a[2] + Math.cos(u * 4 + ph) * .06]; const w = x => r * (1 + .5 * Math.sin(x * 11 + ph)) * (1.05 - x * .6); L.push({ a, b, ra: w(u - 1 / S), rb: w(u), h: .04 + .03 * j, sway: .85, g: 0, open: 1 }); a = b; } } });
    k.limbs(L, -3.75);
    k.dots(Math.round(2200 * k.q), `varying vec3 vC;void main(){vec3 p=(aR.xyz-.5)*vec3(18.,10.,11.);p.y=mod(p.y+uTime*.10*(1.+aR.w)+5.,10.)-5.;p.x+=sin(uTime*.3*(.5+pSway*.5)+aR.y*20.)*.4*pSway;vec4 m=view(p);gl_Position=projectionMatrix*m;gl_PointSize=px(.022+.05*aR.w*aR.w,m.z)+.3;vC=mix(pal(aR.x),vec3(.6,.9,1.),.5)*(.05+.9*pw(band(.4+aR.w*.5),1.5));}`);
  });
// ---- 1 ----
add('pulse-star', 'Pulse Star', 'A living star whose surface boils with the melody and throws dust on every beat.', { pal: 'Sunset', d: 6, p: .2, s: .12 },
  [['pSpike', 'Spikes', 0, 2, 1], ['pRough', 'Surface detail', .5, 4, 1.6], ['pDust', 'Dust', 0, 2, 1]], k => {
    k.stars();
    k.mesh(new T.IcosahedronGeometry(1.5, Math.round(48 * k.q)), `varying vec3 vP,vV;varying float vH;
      float hgt(vec3 d){float n=vn(d*pRough*2.+uTime*.35)-.5,m=vn(d*pRough*5.-uTime*.5);float b=band(abs(d.y)*.75+.05*m);return n*(.35+.6*uBass)*pSpike+pw(m,3.)*b*1.5*pSpike+uBass*.22;}
      void main(){vec3 d=normalize(position);float h=hgt(d);vP=d*(1.5+h);vH=h;vec4 m=view(vP);vP=m.xyz;vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying vec3 vP,vV;varying float vH;void main(){vec3 n=normalize(cross(dFdx(vP),dFdy(vP)));float f=pw(1.-abs(dot(n,normalize(vV))),2.);
      vec3 c=pal(vH*.55+uTime*.02);gl_FragColor=vec4(c*(.12+smoothstep(.1,.9,vH)*1.3)+pal(vH*.55+.25)*f*(.8+uBeat*.8),1.);}`);
    k.dots(Math.round(9000 * k.q), `varying vec3 vC;void main(){vec3 d=normalize(aR.xyz-.5);float a=fract(aR.w+uFlow*.09);float r=1.7+a*3.6+uBeat*.25*(1.-a);
      d.xz*=rot(a*1.5+uTime*.1);vec4 m=view(d*r);gl_Position=projectionMatrix*m;gl_PointSize=px(.035,m.z)*(1.+2.*hist(aR.x,a*.5));vC=pal(aR.y*.3+a*.5)*(1.-a)*smoothstep(0.,.1,a)*pDust*(.25+1.4*hist(aR.x,a*.5));}`);
  });
// ---- 2 ----
add('neon-skyline', 'Neon Skyline', 'Fly down a night avenue where each tower is a frequency and its windows light with the sound.', { pal: 'Neon', fly: 1, y: 3.2, p: -.06 },
  [['pTall', 'Tower height', .3, 2.5, 1], ['pSpeed', 'Flight speed', 0, 3, 1], ['pLit', 'Lit windows', 0, 1.5, .8]], k => {
    const n = Math.round(44 * Math.min(1, k.q)) , rows = n;
    const box = new T.BoxGeometry(1, 1, 1); box.translate(0, .5, 0);
    k.trav = { value: 0 };
    k.many(box, 28 * rows, `uniform float uTrav;varying vec3 vP,vNm;varying float vH,vB,vF,vS;void main(){float c=mod(aI,28.),r=floor(aI/28.);float L=${rows}.*2.4;
      float z=mod(r*2.4+uTrav,L);float id=floor((r*2.4+uTrav)/L);float sd=c<14.?-1.:1.;float j=mod(c,14.);vec3 rr=h13(r*31.+c*7.+id*113.);
      float b=band(j/14.+rr.x*.06);vH=(.8+rr.y*2.2+j*.12+b*(5.+4.*rr.z))*pTall;vec3 s=vec3(1.1+rr.x*.7,vH,1.2+rr.z*.7);vP=position*s;vNm=normal;
      vec3 p=vP+vec3(sd*(2.7+j*2.2),0.,-z+3.);vB=b;vS=rr.x*50.+j;vF=exp(-z*.028);vP.xz+=.5*s.xz;gl_Position=proj(p);}`,
      `varying vec3 vP,vNm;varying float vH,vB,vF,vS;void main(){vec2 w=(abs(vNm.x)>.5?vP.zy:vP.xy)*vec2(4.,3.);vec2 g=fract(w),i=floor(w);
      float on=step(1.-pLit*(.22+.75*vB),h21(i+floor(vS)*3.7+floor(vNm.x*2.)));float m=step(.2,g.x)*step(g.x,.8)*step(.25,g.y)*step(g.y,.8);
      if(abs(vNm.y)>.5){m=0.;on=0.;}float edge=smoothstep(.12,0.,vH-vP.y);vec3 c=pal(vS*.021+vP.y*.03);
      gl_FragColor=vec4((vec3(.008,.01,.02)+c*m*on*(.35+1.2*vB)+c*edge*(.3+1.8*vB))*vF,1.);}`, { u: { uTrav: k.trav } });
    const pl = new T.PlaneGeometry(120, 130); pl.rotateX(-Math.PI / 2); pl.translate(0, 0, -55);
    k.mesh(pl, 'varying vec3 vP;void main(){vP=position;gl_Position=proj(position);}', `uniform float uTrav;varying vec3 vP;void main(){float z=vP.z-uTrav;float f=exp(vP.z*.028);
      float dash=step(.5,fract(z*.25))*smoothstep(.09,.05,abs(vP.x));float side=smoothstep(.08,.02,abs(abs(vP.x)-1.8));float wv=pw(hist(.1,clamp(-vP.z*.012,0.,1.)),2.);
      gl_FragColor=vec4((pal(.1)*dash*.8+pal(.4)*side*(.5+2.*wv)+pal(.55)*wv*.12*smoothstep(2.,0.,abs(vP.x)))*f,1.);}`, { u: { uTrav: k.trav } });
    k.stars(900, 90);
    return dt => { k.trav.value += dt * k.v('pSpeed') * (4 + 9 * k.U.uBass.value); };
  });
// ---- 3 ----
add('sound-canyon', 'Sound Canyon', 'The last few seconds of music become mountains rolling toward you under a striped sun.', { pal: 'Sunset', fly: 1, y: 2.6, p: -.1 },
  [['pTall', 'Mountain height', .2, 3, 1.2], ['pValley', 'Valley width', 0, 1, .35], ['pGrid', 'Grid glow', .2, 2, 1]], k => {
    const g = new T.PlaneGeometry(1, 1, Math.round(150 * k.q), Math.round(170 * k.q));
    k.mesh(g, `varying vec2 vU;varying float vH;varying float vA;float hh(vec2 u){float x=abs(u.x*2.-1.);return hist(pw(x,.8)*.9,u.y)*smoothstep(pValley*.6,pValley*.6+.45,x)*(.4+x)*10.*pTall+vn(vec3(x*14.,u.y*18.+uRow*20.,1.))*.35*x*pTall;}
      void main(){vU=uv;vH=hh(uv);vA=uv.y;gl_Position=proj(vec3((uv.x-.5)*44.,vH,3.-uv.y*50.));}`,
      `varying vec2 vU;varying float vH;varying float vA;void main(){vec2 g=vec2(vU.x*70.,(vU.y-uRow*1.015)*80.);vec2 w=fwidth(g);vec2 a=abs(fract(g-.5)-.5)/max(w,1e-4);float l=1.-min(min(a.x,a.y),1.);
      l*=1.-smoothstep(.3,.9,max(w.x,w.y))*.8;vec3 c=pal(vH*.09+.05);float f=pw(1.-vA,1.3);gl_FragColor=vec4((c*l*pGrid*(.35+vH*.35)+c*smoothstep(.5,5.,vH)*.14+vec3(.006,.004,.014))*f,1.);}`);
    const s = new T.PlaneGeometry(26, 26); s.translate(0, 7, -56);
    k.mesh(s, 'varying vec2 vU;void main(){vU=uv*2.-1.;gl_Position=proj(position);}', `varying vec2 vU;void main(){float r=length(vU)/(.72+.1*uBass+.03*uBeat);float d=smoothstep(1.,.985,r);
      float bar=smoothstep(.0,.06,abs(fract(vU.y*7.-uTime*.15)-.5)-.24*clamp(.35-vU.y,0.,1.));vec3 c=mix(pal(.0),pal(.22),vU.y*.5+.5);gl_FragColor=vec4(c*d*bar*1.1+c*.35*exp(-max(0.,r-1.)*7.)*(1.-d)*(.4+uBass),1.);}`, { add: 1, order: -2, depth: true });
    k.stars(1100, 80);
  });
// ---- 4 ----
add('warp-tunnel', 'Warp Tunnel', 'A bending tube of light that swells with the bass while sound rings race past.', { pal: 'Rainbow', fly: 1, y: 0, p: 0 },
  [['pTwist', 'Twist', -3, 3, 1], ['pSpeed', 'Speed', .1, 3, 1], ['pBend', 'Bends', 0, 2, 1], ['pCells', 'Pattern size', 4, 24, 12, 2]], k => {
    const g = new T.CylinderGeometry(1, 1, 1, Math.round(120 * k.q), Math.round(260 * k.q), true); const e = k.trav = { value: 0 };
    k.mesh(g, `uniform float uTrav;varying vec2 vU;varying float vB;void main(){float t=uv.y,z=t*60.;float a=uv.x*TAU;float x=abs(uv.x*2.-1.);float b=hist(x*.9,t*.55);vB=b;
      float r=2.3-b*1.1+uBass*.25*sin(z*.6-uFlow*3.);vec2 c=pBend*vec2(sin(z*.11+uTrav*.13)-sin(uTrav*.13),cos(z*.09+uTrav*.1)-cos(uTrav*.1))*z*.075;vU=vec2(uv.x,z);gl_Position=proj(vec3(cos(a)*r+c.x,sin(a)*r+c.y,1.5-z));}`,
      `uniform float uTrav;varying vec2 vU;varying float vB;void main(){float n=floor(pCells);vec2 p=vec2((vU.x+vU.y*.012*pTwist+uTime*.01)*n,vU.y*n*.09+uTrav*.7);p.x+=.5*mod(floor(p.y),2.);vec2 f=fract(p)-.5,i=floor(p);
      i.x=mod(i.x,n);float h=h21(i);float d=max(abs(f.x),abs(f.y));float line=smoothstep(.40,.47,d);float fill=smoothstep(.42,.3,d)*step(.55,h)*band(h);
      vec3 c=pal(vU.y*.018+h*.12-uTime*.03);float fog=exp(-vU.y*.045)*smoothstep(0.,2.5,vU.y);gl_FragColor=vec4((c*line*(.18+1.6*vB)+pal(h*.5+vU.y*.02)*fill*1.3+c*.03)*fog+pal(.1)*pw(vU.y/60.,3.)*(.15+uBass),1.);}`, { u: { uTrav: e }, side: T.DoubleSide });
    k.dots(1400, `uniform float uTrav;varying vec3 vC;void main(){float z=mod(aR.x*60.-uTrav*3.5,60.);float a=aR.y*TAU;vec2 c=pBend*vec2(sin(z*.11+uTrav*.13)-sin(uTrav*.13),cos(z*.09+uTrav*.1)-cos(uTrav*.1))*z*.075;
      vec4 m=view(vec3(vec2(cos(a),sin(a))*(.4+aR.z)+c,1.5-z));gl_Position=projectionMatrix*m;gl_PointSize=px(.03+.05*uTreb,m.z);vC=pal(aR.w)*exp(-z*.05)*(.3+uTreb*2.);}`, 0, { u: { uTrav: e } });
    return dt => { e.value += dt * k.v('pSpeed') * (1.2 + 4 * k.U.uBass.value + k.U.uBeat.value); };
  });
// ---- 5 ----
add('spiral-galaxy', 'Spiral Galaxy', 'Tens of thousands of stars; every beat sends a shock wave out through the arms.', { pal: 'Royal', d: 8, p: .55, s: .06 },
  [['pArms', 'Arms', 1, 8, 3, 1], ['pTwist', 'Winding', 0, 2, .75], ['pSpin', 'Swirl speed', 0, 3, 1], ['pLift', 'Shock wave', 0, 3, 1]], k => {
    k.stars(900, 70);
    k.dots(Math.round(42000 * k.q), `varying vec3 vC;void main(){float r=pw(aR.x,.65)*5.5+.05;float arm=floor(aR.y*pArms);float sp=(aR.z-.5)*(aR.w-.5)*5.5;float a=(arm+sp*.35)/pArms*TAU+pw(r,.8)*pTwist*1.6-uFlow*pSpin*.14;
      float e=hist(.08,r*.06),b=hist(r/5.6,r*.02);vec3 p=vec3(cos(a)*r,(aR.w-.5)*(aR.z-.5)*(1.6*exp(-r*.6)+.35),sin(a)*r);p.y+=pw(e,2.)*pLift*.9*sin(r*1.5+aR.w*2.)*(.5+aR.z);p*=1.+e*.05;
      vec4 m=view(p);gl_Position=projectionMatrix*m;gl_PointSize=px(.02+.03*aR.w*aR.w+.03*b,m.z)+.6;vC=mix(vec3(1.,.85,.65),pal(r*.11+aR.y*.08),smoothstep(0.,1.4,r))*(.10+.75*b+.5*e*pLift)*(.4+aR.w);}`);
    k.dots(300, `varying vec3 vC;void main(){vec3 d=normalize(aR.xyz-.5)*aR.w*.7*(1.+uBass*.5);vec4 m=view(d*vec3(1.,.6,1.));gl_Position=projectionMatrix*m;gl_PointSize=px(.5,m.z);vC=vec3(1.,.8,.55)*.018*(1.+2.*uBass);}`);
  });
// ---- 6 ----
add('liquid-chrome', 'Liquid Chrome', 'Mirror-bright drops that split and merge, one for each part of the spectrum.', { pal: 'Vapor', d: 5.5, p: .15, s: .1 },
  [['pDrops', 'Drops', 2, 10, 7, 1], ['pMelt', 'Melt together', .05, 1, .45], ['pRip', 'Ripples', 0, 2, .8]], k => {
    const B = k.B = { value: Array.from({ length: 10 }, () => new T.Vector4()) };
    k.march(`uniform vec4 uB[10];float map(vec3 p){float d=9.;for(int i=0;i<10;i++){if(float(i)>=pDrops)break;float s=length(p-uB[i].xyz)-uB[i].w;float h=clamp(.5+.5*(s-d)/pMelt,0.,1.);d=mix(s,d,h)-pMelt*h*(1.-h);}
      return d+pRip*.03*sin(p.x*9.+uTime*2.)*sin(p.y*9.-uTime*1.5)*sin(p.z*9.)*(.3+3.*uTreb+uMid);}
      vec3 env(vec3 r){float a=r.y*.5+.5;float s=smoothstep(.45,.5,abs(fract(r.y*2.5+r.x*.7+uTime*.05)-.5)+.12*vn(r*3.));float b=band(abs(atan(r.x,r.z))/PI);
      vec3 c=pal(a*.6+.1*r.x)*(.12+.5*a*a);c+=pal(a*.8+.3)*s*(.35+2.*b);c+=vec3(1.)*pw(max(0.,dot(r,normalize(vec3(.4,.9,.3)))),30.)*1.3;return c;}
      void main(){vec3 ro=uCamP,rd=ray();float t=max(0.,length(ro)-3.6),d=1.;float g=0.;for(int i=0;i<64;i++){d=map(ro+rd*t);g+=exp(-max(d,0.)*5.)*.02;if(d<.004||t>14.)break;t+=d*.8;}
      vec3 c=pal(rd.y*.3+.6)*.008*(1.+uBass*2.);if(d<.02){vec3 p=ro+rd*t;vec2 e=vec2(.006,0);vec3 n=normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx)));
      float f=pw(1.-max(0.,dot(n,-rd)),4.);c=env(reflect(rd,n))*(.75+.6*f)+pal(.2+n.y*.2)*f*.6;}else c+=pal(.15)*g*(.25+.9*uBass);gl_FragColor=vec4(c,1.);}`, { u: { uB: B } });
    return (dt, a) => { const t = k.U.uTime.value; B.value.forEach((v, i) => { const b = a.bands[Math.min(62, 2 + i * 6)], r = i ? .62 + .7 * a.bass + .2 * Math.sin(i * 2.1) + .6 * b : 0, p = t * (.35 + i * .045) + i * 2.4;
      v.set(Math.cos(p) * r * 1.2, Math.sin(p * 1.3 + i) * r, Math.sin(p) * r * 1.2, i ? .26 + .42 * b : .55 + .5 * a.bass); }); };
  });
// ---- 7 ----
add('crystal-geode', 'Crystal Geode', 'Hundreds of crystals grow out of the dark, each tuned to its own note.', { pal: 'Rainbow', d: 7.5, p: .25, s: .14 },
  [['pLen', 'Length', .2, 2.5, 1], ['pThick', 'Thickness', .3, 2.5, 1], ['pNum', 'Crystals', 80, 900, 420, 20, 1]], k => {
    const g = new T.CylinderGeometry(.55, 1, 1, 6, 1, true).toNonIndexed(), tip = new T.ConeGeometry(.55, .28, 6, 1, true).toNonIndexed(); g.translate(0, .5, 0); tip.translate(0, 1.14, 0);
    const m = new T.BufferGeometry(); for (const a of ['position']) { const x = g.attributes[a].array, y = tip.attributes[a].array, z = new Float32Array(x.length + y.length); z.set(x); z.set(y, x.length); m.setAttribute(a, new T.BufferAttribute(z, 3)); }
    m.computeVertexNormals(); const n = k.v('pNum');
    k.many(m, n, `varying vec3 vC,vNm,vV;varying float vY,vG;void main(){vec3 d=sph(aI,${n}.);float x=abs(d.y*.6+.4*sin(atan(d.z,d.x)*2.))*.9;float b=band(x+aR.x*.05);
      float w=(.05+.09*aR.y)*pThick,l=(.35+aR.z*.6+b*2.6)*pLen;mat3 f=face(normalize(d+(aR.xyz-.5)*.25));vec3 p=d*.95+f*(position*vec3(w,l,w));vY=position.y;vG=b;
      vec4 mv=view(p);vV=-mv.xyz;vNm=normalMatrix*(f*normal);vC=pal(x*.7+aR.w*.1+uTime*.015);gl_Position=projectionMatrix*mv;}`,
      `varying vec3 vC,vNm,vV;varying float vY,vG;void main(){vec3 n=normalize(vNm),v=normalize(vV);if(dot(n,v)<0.)n=-n;float f=pw(1.-dot(n,v),2.);float s=pw(max(0.,dot(reflect(-v,n),normalize(vec3(.3,.8,.5)))),24.);
      gl_FragColor=vec4(vC*(.06+.35*max(0.,n.y*.6+.4)*(.4+vY*.6)+f*.7+smoothstep(.55,1.25,vY)*(.15+2.2*vG))+s*.9,1.);}`);
    k.mesh(new T.IcosahedronGeometry(.98, 3), LIT + 'void main(){vec4 m=view(position);vV=-m.xyz;vNm=normalMatrix*normal;vC=pal(.1)*.25;vG=uBass;gl_Position=projectionMatrix*m;}', SOLID);
    k.dots(1200, `varying vec3 vC;void main(){vec3 d=normalize(aR.xyz-.5)*(1.5+aR.w*4.);d.xz*=rot(uTime*.05*(1.+aR.x));d.y+=sin(uTime*.4+aR.y*20.)*.2;vec4 m=view(d);gl_Position=projectionMatrix*m;gl_PointSize=px(.05,m.z);vC=pal(aR.x)*(.08+2.*pw(band(.5+aR.y*.45),2.));}`);
  });
// ---- 8 ----
add('aurora-ribbons', 'Aurora Ribbons', 'Curtains of light shaped by the sound wave itself, trailing back through time.', { pal: 'Aurora', d: 7.5, p: .1, s: .08, swing: .6, y: .6 },
  [['pAmp', 'Wave height', 0, 4, 2.2], ['pTall', 'Curtain height', .2, 4, 2.4], ['pNum', 'Ribbons', 3, 24, 12, 1, 1]], k => {
    const n = k.v('pNum'), g = new T.PlaneGeometry(1, 1, Math.round(240 * k.q), 8); k.stars(1000);
    k.many(g, n, `varying vec2 vU;varying float vB,vI;void main(){float i=aI/${n}.;vI=i;vU=uv;float x=uv.x*2.-1.;float t=uTime*.35;float fade=1.-x*x;float b=hist(uv.x*.9,i*.35);vB=b;
      vec3 p=vec3(x*6.5,0.,(i-.5)*5.);p.z+=sin(x*2.2+t+i*5.)*.9;p.y=sin(x*1.6-t*1.2+i*3.)*.7+(wav(uv.x)*(1.-i*.6)+(b-.2)*.9)*pAmp*fade;p.y+=(uv.y-.25)*pTall*(.5+1.6*b)*(1.+.4*vn(vec3(x*7.,i*9.,t*2.)));gl_Position=proj(p);}`,
      `varying vec2 vU;varying float vB,vI;void main(){float e=smoothstep(0.,.12,vU.x)*smoothstep(1.,.88,vU.x);float y=clamp(vU.y,0.,1.);float ray=.55+.45*vn(vec3(vU.x*90.,vI*30.,uTime));float a=pw(max(0.,1.-y),2.2)*smoothstep(0.,.03,y)*ray+exp(-pw((y-.03)*40.,2.))*1.2;
      gl_FragColor=vec4(pal(vI*.45+y*.25+vU.x*.15)*a*e*(.05+.42*vB),1.);}`, { add: 1 });
  });
// ---- 9 ----
add('ring-reactor', 'Ring Reactor', 'Spinning equalizer rings around a core that fires on the kick drum.', { pal: 'Neon', d: 8.5, p: .45, s: .1 },
  [['pBar', 'Bar length', .2, 3, 1], ['pTilt', 'Ring tilt', 0, 1.6, .5], ['pSpin', 'Ring spin', -3, 3, 1], ['pRings', 'Rings', 2, 9, 6, 1, 1]], k => {
    const R = k.v('pRings'), box = new T.BoxGeometry(1, 1, 1); k.stars();
    k.many(box, 72 * R, LIT + `void main(){float r=floor(aI/72.),j=mod(aI,72.)/72.;float x=abs(j*2.-1.);float b=band((x+r*.13)*.8);float rad=1.5+r*.52;float a=j*TAU;float l=.06+b*1.1*pBar;
      vec3 p=position*vec3(.055+rad*.018,l,.09+.05*b);vec3 n=normal;p.y+=rad;p.xy*=rot(a);n.xy*=rot(a);float s=(mod(r,2.)*2.-1.)*uFlow*pSpin*.25;p.xy*=rot(s);n.xy*=rot(s);
      p.yz*=rot(PI*.5+pTilt*sin(uTime*.3+r*1.1));n.yz*=rot(PI*.5+pTilt*sin(uTime*.3+r*1.1));p.xz*=rot(pTilt*r*.4);n.xz*=rot(pTilt*r*.4);vec4 m=view(p);vV=-m.xyz;vNm=normalMatrix*n;vC=pal(r*.09+x*.25);vG=.1+1.5*b;gl_Position=projectionMatrix*m;}`, SOLID);
    k.mesh(new T.IcosahedronGeometry(.75, 24), `varying vec3 vP,vNm,vV;void main(){vec3 d=normalize(position);vP=d;vec4 m=view(d*(.62+.3*uBass+.12*uBeat+.12*vn(d*4.+uTime)));vV=-m.xyz;vNm=normalMatrix*d;gl_Position=projectionMatrix*m;}`,
      `varying vec3 vP,vNm,vV;void main(){float n=fbm(vP*3.+uTime*.6);float f=1.-max(0.,dot(normalize(vNm),normalize(vV)));gl_FragColor=vec4(pal(n*.5)*(pw(n*1.7,4.)*(.5+1.6*uBass+uBeat)+f*f*.8),1.);}`);
  });
// ---- 10 ----
add('fractal-temple', 'Fractal Temple', 'Drift through an endless folding cathedral whose geometry shifts with the chords.', { pal: 'Neon', fly: 1, y: 0, p: 0 },
  [['pFold', 'Fold', 0, 1, .15], ['pDeep', 'Detail', 2, 6, 4, 1], ['pSpeed', 'Drift speed', 0, 3, 1], ['pGlow', 'Light in the seams', 0, 3, 1]], k => {
    const e = { value: 0 };
    k.march(`uniform float uTrav;vec2 map(vec3 p){float d=-9.,s=1.,tr=9.;vec3 q=p;float a=pFold*.55+.05*sin(uTime*.13)+.06*uMid;for(int i=0;i<6;i++){if(float(i)>=pDeep)break;vec3 u=mod(q*s,2.)-1.;s*=3.;vec3 r=abs(1.-3.*abs(u));
      float c=(min(max(r.x,r.y),min(max(r.y,r.z),max(r.z,r.x)))-1.)/s;if(c>d){d=c;tr=float(i);}q.xy*=rot(a);q.xz+=.13*pFold;}return vec2(max(d,.2-length(p.xy)),tr);}
      void main(){vec3 ro=vec3(.09*sin(uTime*.2),.09*cos(uTime*.23),-uTrav);vec3 rd=ray();rd.xy*=rot(uTime*.05);float t=.02;vec2 h=vec2(1.);float g=0.,st=0.;for(int i=0;i<80;i++){h=map(ro+rd*t);g+=exp(-h.x*60.)*.012*exp(-t*.5);if(h.x<.0008*(1.+t)||t>9.)break;t+=h.x*.9;st+=1.;}
      vec3 c=vec3(0.);float f=exp(-t*.55);if(t<9.){vec3 p=ro+rd*t;vec2 e=vec2(.0012*(1.+t),0);vec3 n=normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x)+1e-6);
      float ao=clamp(map(p+n*.06).x/.06,0.,1.)*.7+.3*(1.-st/80.);float w=hist(.1,clamp(t*.12,0.,1.));float lamp=max(0.,dot(n,-rd))/(1.+t*t*1.5);vec3 b=pal(h.y*.17+p.z*.05);c=b*(.04+lamp*.34)*ao;
      float seam=smoothstep(.35,.0,ao);c+=pal(h.y*.17+.35)*seam*(.12+1.5*w)*pGlow;c+=pal(.6+p.z*.05)*w*w*.5*ao*pGlow*step(1.5,h.y)*band(.2+h.y*.16);c+=b*pw(1.-abs(dot(n,rd)),5.)*.2;}
      gl_FragColor=vec4(c*f*1.5+pal(.15)*g*pGlow*(.15+1.*uBass)+pal(.1)*(1.-f)*uBass*.05,1.);}`, { u: { uTrav: e } });
    return dt => { e.value = (e.value + dt * k.v('pSpeed') * (.08 + .3 * k.U.uBass.value)) % 200; };
  });
// ---- 11 ----
add('firework-orchestra', 'Firework Orchestra', 'Beats launch shells. Low notes make big willows, high notes make crackling stars.', { pal: 'Rainbow', d: 15, p: .05, s: .07, y: 1 },
  [['pSize', 'Burst size', .3, 2.5, 1], ['pFall', 'Gravity', 0, 3, 1], ['pTwk', 'Crackle', 0, 2, 1], ['pMany', 'Shells per beat', 1, 6, 2, 1]], k => {
    const N = 26, S = Math.round(420 * k.q), A = { value: Array.from({ length: N }, () => new T.Vector4(0, 0, 0, -99)) }, D = { value: Array.from({ length: N }, () => new T.Vector4()) }, clk = { value: 0 };
    k.stars(1200, 80); let at = 0, wait = 0;
    k.dots(N * S, `uniform vec4 uA[${N}],uD[${N}];uniform float uClk;varying vec3 vC;void main(){int b=int(floor(aI/${S}.));float j=mod(aI,${S}.);vec4 A=uA[b],D=uD[b];float t=uClk-A.w;vec3 p;float a=0.;float sz=.09;
      if(t<.7){float l=j/${S}.*.35;float u=clamp(t/.7-l,0.,1.);p=mix(vec3(A.x*.6,-6.,A.z*.6),A.xyz,1.-pw(1.-u,2.));p.xz+=(aR.xy-.5)*.12*l*3.;a=j<60.?(1.-l*3.)*.35*step(l,t/.7):0.;vC=vec3(1.,.75,.45)*a;}
      else{t-=.7;vec3 d=sph(j,${S}.);if(D.y>.66)d=normalize(vec3(cos(j*2.4),.12*sin(j),sin(j*2.4))),d.xy*=rot(D.w*3.),d.yz*=rot(D.w*7.);else if(D.y>.33)d*=.55+.45*step(.5,fract(j*.5));float dr=1.-exp(-t*2.4);p=A.xyz+d*(aR.x*.15+.9)*D.x*pSize*dr*3.1;p.y-=pFall*(.35*t*t+.1*t);
      float life=1.-smoothstep(.9+D.z,2.1+D.z+aR.y*.6,t);a=life*(1.-pTwk*.5*step(.5,fract(aR.z*9.+t*(5.+aR.w*7.))));vC=mix(vec3(1.),pal(D.w+aR.y*.07+t*.05),smoothstep(0.,.25,t))*a*(.6+.7*exp(-t*3.));sz*=.7+D.x*.3;}
      vec4 m=view(p);gl_Position=a<=.001?vec4(9.,9.,9.,1.):projectionMatrix*m;gl_PointSize=px(sz,m.z);}`, 0, { u: { uA: A, uD: D, uClk: clk } });
    const w = new T.PlaneGeometry(90, 60); w.rotateX(-Math.PI / 2); w.translate(0, -6, 0);
    k.mesh(w, 'varying vec3 vP;void main(){vP=position;gl_Position=proj(position);}', `uniform vec4 uA[${N}],uD[${N}];uniform float uClk;varying vec3 vP;void main(){vec3 c=vec3(0.);float n=vn(vec3(vP.x*2.,vP.z*7.,uTime*1.5));for(int i=0;i<${N};i++){float t=uClk-uA[i].w-.7;if(t<0.||t>2.5)continue;vec2 d=vP.xz-uA[i].xz;
      c+=pal(uD[i].w)*exp(-t*2.)*exp(-d.x*d.x*.12-abs(d.y)*.10)*uD[i].x;}gl_FragColor=vec4(c*(.08+n*n*.5),1.);}`, { add: 1, u: { uA: A, uD: D, uClk: clk } });
    const shoot = big => { const i = at++ % N; A.value[i].set((Math.random() - .5) * 13, 1.2 + Math.random() * 4.5, (Math.random() - .5) * 9, clk.value + Math.random() * .1); D.value[i].set(big, Math.random(), big * .7, Math.random()); };
    return (dt, a) => { clk.value += dt * Math.max(.2, k.U.uSpd.value); wait -= dt;
      if (a.hit) for (let i = 0; i < k.v('pMany'); i++) shoot(.45 + Math.random() * .4 + a.bass * .8);
      else if (wait < 0 && a.level > .06) { shoot(.35 + a.level); wait = .9 - Math.min(.6, a.level); } };
  });
// ---- 12 ----
add('jellyfish-deep', 'Jellyfish Deep', 'Glowing jellyfish swim on the bass and trail beaded tentacles through dark water.', { pal: 'Neon', d: 9, p: .05, s: .06 },
  [['pPulse', 'Swim strength', 0, 2.5, 1], ['pTent', 'Tentacle length', .3, 2.5, 1.2], ['pNum', 'Jellyfish', 1, 18, 9, 1, 1]], k => {
    const n = k.v('pNum'), bell = new T.SphereGeometry(1, 64, 28, 0, Math.PI * 2, 0, Math.PI * .62);
    const HEAD = `float phs(float i){return uFlow*1.1+i*1.7;}vec3 home(float i){vec3 r=h13(i*3.7+1.);float a=i*2.4;float R=i<.5?0.:1.6+r.x*3.2;return vec3(cos(a+uTime*.05)*R,(r.y-.5)*3.6+sin(uTime*.25+i)*.5+.7+sin(phs(i))*.12*pPulse,sin(a+uTime*.05)*R);}float siz(float i){return i<.5?1.05:.4+.45*h11(i+3.);}
      float sq(float i,float y){return 1.+pPulse*(.12+.4*uBass)*sin(phs(i)-y*1.6);}`;
    k.many(bell, n, HEAD + `varying vec3 vNm,vV,vP;varying float vI,vB;void main(){float y=1.-position.y;vec3 p=position;float s=sq(aI,y);p.xz*=mix(1.,s,smoothstep(0.,1.2,y));p.y*=.85/mix(1.,s,.5);float a=atan(position.z,position.x);p*=1.+.035*sin(a*12.)*smoothstep(.6,1.3,y);
      vI=aI;vB=band(fract(aI*.37)*.7);vP=position;vec4 m=view(home(aI)+p*siz(aI));vV=-m.xyz;vNm=normalMatrix*normal;gl_Position=projectionMatrix*m;}`,
      `varying vec3 vNm,vV,vP;varying float vI,vB;void main(){float f=1.-abs(dot(normalize(vNm),normalize(vV)));float a=atan(vP.z,vP.x);float rib=pw(abs(cos(a*6.)),18.)*smoothstep(1.,.2,vP.y);float core=smoothstep(.55,1.,vP.y);float dots=smoothstep(.75,.95,vn(vP*9.+vI));
      gl_FragColor=vec4(pal(vI*.13+.1*vP.y)*(pw(f,2.2)*.75+rib*(.1+.6*vB)+core*.1+dots*vB*.8+.03)*(.55+1.1*vB+.4*uBeat),1.);}`, { add: 1 });
    const per = 12 * 56;
    k.dots(n * per, HEAD + `varying vec3 vC;void main(){float i=floor(aI/${per}.),j=mod(aI,${per}.),t=floor(j/56.),u=mod(j,56.)/56.;float S=siz(i);float a=t/12.*TAU+i;float mid=step(9.,t);float R=mix(.93,.22,mid)*sq(i,1.4+u*2.);float len=(1.6+h11(t+i*9.)*1.6)*pTent*(1.+mid*.2);
      vec3 p=vec3(cos(a)*R*(1.-u*.35),-.22-u*len,sin(a)*R*(1.-u*.35));float w=u*(.25+.35*uMid);p.x+=sin(u*5.-phs(i)+t)*w;p.z+=cos(u*4.3-phs(i)*.9+t*2.)*w;float b=hist(fract(i*.37)*.7+.05,u*.35);
      vec4 m=view(home(i)+p*S);gl_Position=projectionMatrix*m;gl_PointSize=px((.045+.07*mid)*S*(1.-u*.6)*(1.+b),m.z)+.5;vC=pal(i*.13+u*.25)*(1.-u*.8)*(.12+1.1*b);}`);
    k.dots(1500, `varying vec3 vC;void main(){vec3 p=(aR.xyz-.5)*vec3(18.,12.,18.);p.y=mod(p.y+uTime*.12*(1.+aR.w)+6.,12.)-6.;p.x+=sin(uTime*.3+aR.y*20.)*.3;vec4 m=view(p);gl_Position=projectionMatrix*m;gl_PointSize=px(.035,m.z)+.4;vC=pal(.5+aR.x*.2)*(.08+1.2*uTreb*aR.w);}`);
  });
// ---- 13 ----
add('black-hole', 'Black Hole', 'Light bends around the dark while the music burns in the disk.', { pal: 'Ember', d: 11, p: .16, s: .05, min: .05, glow: .35 },
  [['pBend', 'Light bending', 0, 1.6, 1], ['pWide', 'Disk width', .4, 2, 1], ['pSpin', 'Disk speed', 0, 3, 1], ['pHeat', 'Disk brightness', .2, 3, 1]], k => {
    k.march(`vec3 sky(vec3 d){vec3 c=vec3(0.);vec3 q=d*90.;vec3 i=floor(q);float h=h31(i);c+=smoothstep(.45,.0,length(fract(q)-.5))*step(.985,h)*(.5+1.5*band(fract(h*777.)))*vec3(.8,.9,1.);float n=fbm(d*2.5+4.);return c+pal(n*.7)*pw(n,5.)*.22*(.6+uLevel);}
      void main(){vec3 p=uCamP,v=ray();vec3 c=vec3(0.);float a=1.;vec3 h=cross(p,v);float h2=dot(h,h);float eat=0.;float t0=max(0.,-dot(p,v)-11.);p+=v*t0;
      for(int i=0;i<110;i++){float r=length(p);if(r<1.){eat=1.;break;}if(r>14.&&dot(p,v)>0.)break;float st=.05+.085*r*smoothstep(.0,.5,abs(p.y)+.12*r);vec3 op=p;v+=-1.5*pBend*h2*p/pw(r,5.)*st;p+=v*st;
      if(op.y*p.y<0.){vec3 q=mix(op,p,op.y/(op.y-p.y));float R=length(q.xz),o=2.3+3.6*pWide;if(R>2.2&&R<o){float x=(R-2.2)/(o-2.2);float an=atan(q.z,q.x);float w=uFlow*pSpin*2.2/pw(R,1.1);float n=.55*vn(vec3(R*5.,cos(an+w)*4.,sin(an+w)*4.))+.45*vn(vec3(R*16.,cos(an+w*1.1)*9.,sin(an+w*1.1)*9.));
      float b=hist(x*.85,x*.12);float dop=1.+.65*dot(normalize(vec3(-q.z,0.,q.x)),-normalize(v));float e=smoothstep(0.,.06,x)*pw(1.-x,1.3);float den=clamp(e*(n*1.7-.25+b*.5),0.,1.);
      c+=a*mix(pal(x*.5+n*.12),vec3(1.,.92,.8),pw(1.-x,6.)*.7)*den*(.12+1.3*b+.3*uBeat*(1.-x))*dop*dop*pHeat;a*=1.-den*.75;}}if(a<.03)break;}
      if(eat<.5)c+=a*sky(normalize(v));gl_FragColor=vec4(c,1.);}`);
  });
// ---- 14 ----
add('dna-helix', 'Living Helix', 'Two strands of music twisted together; each rung is a slice of the spectrum.', { pal: 'Vapor', d: 9, p: .1, s: .16 },
  [['pTwist', 'Twist', 0, 2, .8], ['pWide', 'Width', .4, 2.5, 1.2], ['pBall', 'Bead size', .3, 2.5, 1], ['pHel', 'Helixes', 1, 5, 1, 1, 1]], k => {
    const n = 90, H = k.v('pHel'), at = `float a=u*13.*pTwist+uTime*.5+h*2.1;float w=pWide*(.75+hist(.1,abs(u*2.-1.)*.4)*.7);vec3 c=vec3(0.,(u-.5)*13.,0.);c.x+=sin(u*4.+uTime*.3)*.35;if(${H}.>1.){float o=h/${H}.*TAU+uTime*.1;c.xz+=vec2(cos(o),sin(o))*2.7;w*=.6;}`; k.stars();
    k.many(new T.SphereGeometry(1, 20, 14), n * 2 * H, LIT + `void main(){float h=floor(aI/${n * 2}.),j=mod(aI,${n * 2}.),s=mod(j,2.),u=floor(j*.5)/${n}.;${at}a+=s*PI;float b=band(abs(u*2.-1.)*.9);vec3 p=c+vec3(cos(a),0.,sin(a))*w+position*(.09+.2*b)*pBall;
      vec4 m=view(p);vV=-m.xyz;vNm=normalMatrix*normal;vC=pal(u*.6+s*.33+h*.2);vG=.12+1.5*b;gl_Position=projectionMatrix*m;}`, SOLID);
    k.many(new T.BoxGeometry(1, 1, 1, 24), n * H, `varying vec3 vC;varying float vX;void main(){float h=floor(aI/${n}.),u=mod(aI,${n}.)/${n}.;${at}float b=band(abs(u*2.-1.)*.9);float x=position.x*2.;vX=x;vec3 d=vec3(cos(a),0.,sin(a));vec3 p=c+d*x*w+vec3(0.,position.y*.05+wav(x*.5+.5)*.25*b,0.)+cross(d,vec3(0,1,0))*position.z*.05;
      vC=mix(pal(u*.6+h*.2+.33),pal(u*.6+h*.2),x*.5+.5)*(.1+1.7*b*b);gl_Position=proj(p);}`, `varying vec3 vC;varying float vX;void main(){gl_FragColor=vec4(vC*(.6+.9*pw(abs(sin(vX*9.-uTime*5.)),6.)),1.);}`);
    k.dots(2600, `varying vec3 vC;void main(){float y=fract(aR.x+uTime*.03*(1.+aR.y));float a=aR.z*TAU+y*9.;float r=pWide*(1.5+aR.w*2.2);vec4 m=view(vec3(cos(a)*r,(y-.5)*14.,sin(a)*r));gl_Position=projectionMatrix*m;gl_PointSize=px(.04,m.z);vC=pal(y+aR.y*.2)*(.08+1.3*pw(band(aR.w),2.));}`);
  });
// ---- 15 ----
add('cube-storm', 'Cube Storm', 'A block of cubes that breathes, spins and bursts apart on the drop.', { pal: 'Rainbow', d: 12, p: .35, s: .12 },
  [['pBoom', 'Burst', 0, 3, 1], ['pCube', 'Cube size', .2, 1.6, .8], ['pSwirl', 'Swirl', 0, 3, .8], ['pSide', 'Cubes per side', 5, 18, 11, 1, 1]], k => {
    const s = k.v('pSide'), g = new T.BoxGeometry(1, 1, 1);
    k.many(g, s * s * s, `varying vec3 vC,vNm,vV;varying vec2 vU;varying float vG;void main(){float N=${s}.;vec3 q=vec3(mod(aI,N),mod(floor(aI/N),N),floor(aI/(N*N)))/(N-1.)*2.-1.;float r=length(q)/1.732;float b=hist(r*.85,r*.12);
      vec3 o=q*2.9;float k=uKick*pBoom;o+=normalize(q+.001)*(k*(1.2+aR.x*3.)+uBass*pBoom*.7*r);o.xz*=rot(pSwirl*(uMid*1.6*(q.y)+sin(uTime*.3+q.y*1.5)*.5));o.xy*=rot(pSwirl*.25*sin(uTime*.23));
      float z=5.4/N*pCube*(.18+1.05*b+.12*uBeat);vec3 p=position*z,n=normal;float a=k*(aR.y-.5)*9.+b*pSwirl*1.2+uTime*.2*(aR.z-.5);p.xy*=rot(a);n.xy*=rot(a);p.yz*=rot(a*.7);n.yz*=rot(a*.7);
      vec4 m=view(o+p);vV=-m.xyz;vNm=normalMatrix*n;vC=pal(r*.75+q.y*.18+b*.15);vG=b;vU=uv;gl_Position=projectionMatrix*m;}`,
      `varying vec3 vC,vNm,vV;varying vec2 vU;varying float vG;void main(){vec2 e=abs(vU*2.-1.);float l=smoothstep(.8,.94,max(e.x,e.y));vec3 n=normalize(vNm);float d=.3+.7*max(0.,dot(n,normalize(vec3(.3,.8,.5))));gl_FragColor=vec4(vC*(d*(.10+.45*vG)+l*(.15+1.5*vG)),1.);}`);
    k.stars(800);
  });
// ---- 16 ----
add('strange-attractor', 'Strange Attractor', 'Chaos theory as jewellery: one endless looping path, lit by the notes running along it.', { pal: 'Rose', d: 5.8, p: .3, s: .14 },
  [['pMorph', 'Morph', 0, 1, .15], ['pRun', 'Pulse speed', 0, 3, 1], ['pFuzz', 'Vibration', 0, 3, 1], ['pDot', 'Dot size', .3, 3, 1]], k => {
    const n = Math.round(60000 * k.q), A = new Float32Array(n * 3), B = new Float32Array(n * 3);
    let x = .1, y = 0, z = 0; const fit = (a, i, s, cx, cy, cz) => { a[i * 3] = (x - cx) * s; a[i * 3 + 1] = (z - cz) * s; a[i * 3 + 2] = (y - cy) * s; };
    for (let i = -500; i < n; i++) { const h = .011, dx = (z - .7) * x - 3.5 * y, dy = 3.5 * x + (z - .7) * y, dz = .6 + .95 * z - z * z * z / 3 - (x * x + y * y) * (1 + .25 * z) + .1 * z * x * x * x; x += dx * h; y += dy * h; z += dz * h; if (i >= 0) fit(A, i, 1.75, 0, 0, .65); }
    x = 1; y = 1; z = 20; for (let i = -500; i < n; i++) { const h = .0045, dx = 10 * (y - x), dy = x * (28 - z) - y, dz = x * y - 8 / 3 * z; x += dx * h; y += dy * h; z += dz * h; if (i >= 0) fit(B, i, .105, 0, 0, 25); }
    const m = k.dots(n, `attribute vec3 aB;varying vec3 vC;void main(){float t=aI/${n}.;float mo=clamp(pMorph+.25*uMid*pMorph,0.,1.);vec3 p=mix(position,aB,smoothstep(0.,1.,mo));float s=fract(t*38.-uFlow*pRun*.35);float b=band(s*.9);float pulse=pw(1.-s,3.);
      p+=(aR.xyz-.5)*(.02+.28*uTreb*pFuzz*b)+normalize(p+.01)*uBass*.25*pFuzz*sin(t*400.);vec4 mv=view(p);gl_Position=projectionMatrix*mv;gl_PointSize=px((.02+.035*b)*pDot,mv.z)+.5;vC=pal(t*3.+length(p)*.12)*(.05+.4*pulse+.95*b*b);}`, 0, { pos: A });
    m.geometry.setAttribute('aB', new T.BufferAttribute(B, 3)); k.stars(700);
  });
// ---- 17 ----
add('tesla-globe', 'Tesla Globe', 'Lightning crawls over the inside of a glass globe and snaps to the snare.', { pal: 'Neon', d: 6, p: .1, s: .08 },
  [['pBolts', 'Bolts', 3, 40, 18, 1, 1], ['pJag', 'Jaggedness', 0, 3, 1], ['pFat', 'Bolt width', .3, 3, 1]], k => {
    const n = k.v('pBolts'), C = `vec3 bolt(float u,float i,float sub){float e=floor(uFlow*(.8+h11(i)))+i*17.;vec3 d=normalize(mix(h13(e)-.5,h13(e+1.)-.5,smoothstep(.0,1.,fract(uFlow*(.8+h11(i))))));vec3 p=d*mix(.32,2.02,u);float t=floor(uTime*18.)*3.1+i*9.+sub*31.;float w=sin(u*PI)*pJag*(.16+.35*uTreb+.15*sub);
      p+=(vec3(vn(vec3(u*6.,t,i)),vn(vec3(u*6.,i,t+9.)),vn(vec3(t+5.,u*6.,i)))-.5)*w*2.4;p+=(vec3(vn(vec3(u*24.,t,i)),vn(vec3(u*24.,i,t+9.)),vn(vec3(t+5.,u*24.,i)))-.5)*w*.6;return p;}`;
    k.many(k.strip(80), n * 3, C + `varying float vS,vU,vB;varying vec3 vC;void main(){float i=floor(aI/3.),s=mod(aI,3.);float b=band(i/${n}.*.9);vB=(b+.12)*(s<.5?1.:.45);vU=position.x;vS=position.y;vC=pal(i/${n}.*.5+.1*s);gl_Position=ribbon(bolt(vU,i,s),bolt(vU+.012,i,s),vS,(.028+.05*b)*pFat*(s<.5?1.:.6));}`,
      `varying float vS,vU,vB;varying vec3 vC;void main(){float d=abs(vS);gl_FragColor=vec4((vC*pw(max(0.,1.-d),2.)*1.1+vec3(1.)*smoothstep(.3,.0,d)*.9)*vB*1.7*smoothstep(0.,.05,vU),1.);}`, { add: 1 });
    k.mesh(new T.SphereGeometry(2.08, 64, 48), `varying vec3 vNm,vV,vP;void main(){vP=normalize(position);vec4 m=view(position);vV=-m.xyz;vNm=normalMatrix*normal;gl_Position=projectionMatrix*m;}`,
      `varying vec3 vNm,vV,vP;void main(){float f=1.-abs(dot(normalize(vNm),normalize(vV)));float n=fbm(vP*4.+uTime*.3);gl_FragColor=vec4(pal(.1+n*.3)*(pw(f,3.)*.55*(.6+uBass)+pw(n,3.)*.35*uLevel)+vec3(1.)*pw(max(0.,dot(normalize(vNm),normalize(vec3(-.5,.7,.6)))),60.)*.25,1.);}`, { add: 1, side: T.FrontSide });
    k.mesh(new T.SphereGeometry(.3, 32, 24), LIT + 'void main(){vec4 m=view(position*(1.+uBass*.6));vV=-m.xyz;vNm=normalMatrix*normal;vC=pal(.1);vG=.5+2.*uBass;gl_Position=projectionMatrix*m;}', SOLID); k.stars(900);
  });
// ---- 18 ----
add('moonlit-sea', 'Moonlit Sea', 'Swells rise with the bass, ripples follow the melody and fireflies answer the high notes.', { pal: 'Ice', fly: 1, y: 2.1, p: -.04 },
  [['pSwell', 'Swell', 0, 3, 1], ['pChop', 'Chop', 0, 3, 1], ['pFly', 'Fireflies', 0, 3, 1]], k => {
    const g = new T.PlaneGeometry(1, 1, Math.round(190 * k.q), Math.round(190 * k.q));
    k.mesh(g, `varying vec3 vP,vW;varying float vH;float hh(vec2 p){float d=length(p-vec2(0.,-22.));float h=(sin(p.x*.35+uFlow*.9)+sin(p.y*.42-uFlow*1.1+p.x*.12))*(.12+.55*uBass)*pSwell;h+=(vn(vec3(p*.9,uTime*.8))-.5)*(.5+1.3*uMid)*pChop;h+=(hist(.12+.3*fract(d*.01),d*.022)-.15)*sin(d*1.3-uFlow*3.)*.7*pSwell*exp(-d*.02);return h*mix(.3,1.,smoothstep(1.,12.,length(p)));}
      void main(){float v=uv.y*uv.y;vec2 q=vec2((uv.x-.5)*(16.+v*110.),4.-v*64.);vH=hh(q);vW=vec3(q.x,vH,q.y);float e=.15+v;vP=normalize(vec3(vH-hh(q+vec2(e,0)),e,vH-hh(q+vec2(0,e))));gl_Position=proj(vW);}`,
      `varying vec3 vP,vW;varying float vH;void main(){vec3 n=normalize(vP);n.xz+=(vec2(vn(vec3(vW.xz*3.5,uTime*1.4)),vn(vec3(vW.zx*3.5,uTime*1.4+9.)))-.5)*.35;n=normalize(n);vec3 v=normalize(vec3(0.,2.1,0.)-vW);float f=pw(1.-max(0.,dot(n,v)),4.);
      vec3 l=normalize(vec3(0.,9.,-60.));float s=pw(max(0.,dot(reflect(-v,n),l)),70.);vec3 c=pal(.55)*.02+pal(.45+vH*.12)*f*.28+pal(.08)*s*(1.3+2.*uBass)+pal(.3+vH*.2)*smoothstep(.25,1.4,vH)*.45;gl_FragColor=vec4(c*exp(vW.z*.016),1.);}`);
    const s = new T.PlaneGeometry(40, 40); s.translate(0, 13, -66);
    k.mesh(s, 'varying vec2 vU;void main(){vU=uv*2.-1.;gl_Position=proj(position);}', `varying vec2 vU;void main(){float r=length(vU);float a=atan(vU.x,vU.y);float R=.3+.02*uBass;float cr=fbm(vec3(vU*9.,2.));float disc=smoothstep(R,R-.01,r);float b=band(abs(a)/PI*.9);float cor=smoothstep(R+.03+b*.42,R+.02,r)*(1.-disc)*step(.35,abs(fract(a*14.)-.5)+.2);
      gl_FragColor=vec4(pal(.08)*disc*(.45+.7*cr)+pal(.08+b*.3)*cor*(.2+b)*.8+pal(.1)*.10*exp(-r*3.)*(1.+2.*uBass)*smoothstep(1.,.6,r),1.);}`, { add: 1, order: -2 });
    k.dots(420, `varying vec3 vC;void main(){vec3 p=vec3((aR.x-.5)*26.,.6+aR.y*4.,-4.-aR.z*22.);float t=uTime*(.3+aR.w*.5);p+=vec3(sin(t+aR.y*30.),sin(t*1.3+aR.x*30.)*.5,cos(t*.8+aR.z*30.))*1.1;vec4 m=view(p);gl_Position=projectionMatrix*m;float b=band(.5+aR.w*.45);gl_PointSize=px(.10+.18*b,m.z);vC=pal(.18+aR.x*.15)*(.06+1.8*b)*pFly;}`); k.stars(1200, 90);
  });
// ---- 19 ----
add('lotus-mandala', 'Lotus Mandala', 'A flower with layer upon layer of glowing petals that open as the music fills out.', { pal: 'Festival', d: 8, p: .85, s: .05 },
  [['pOpen', 'Open', 0, 1.5, .6], ['pSpin', 'Layer spin', -2, 2, .5], ['pFat', 'Petal width', .3, 2, 1], ['pPet', 'Petals per layer', 5, 28, 14, 1, 1]], k => {
    const n = k.v('pPet'), L = 8, g = new T.PlaneGeometry(1, 1, 10, 22); g.translate(0, .5, 0);
    k.many(g, n * L, `varying vec2 vU;varying float vB,vL;void main(){float l=floor(aI/${n}.),j=mod(aI,${n}.);vL=l/${L}.;vU=uv;float b=band(vL*.85+.03);vB=b;float y=uv.y;float w=sin(pw(y,.75)*PI)*.42*pFat*(.6+vL);float len=(.7+l*.42)*(1.+.45*b);float bend=(1.55-vL*1.25)-pOpen*.6-b*.75*vL-.12*sin(uTime*.5+l);
      float th=bend+y*(.3-.9*vL*pOpen);vec3 p=vec3(position.x*w*(1.+l*.18),0.,0.);p.y=sin(th)*y*len;p.z=cos(th)*y*len+.12;p.y+=abs(position.x)*w*.5-.25;float a=(j+.5*mod(l,2.))/${n}.*TAU+uFlow*pSpin*.2*(mod(l,2.)*2.-1.);p.xz*=rot(a);gl_Position=proj(p);}`,
      `varying vec2 vU;varying float vB,vL;void main(){float x=abs(vU.x*2.-1.);float e=smoothstep(.72,.98,x)+smoothstep(.9,1.,vU.y);float vein=pw(abs(sin(x*14.+vU.y*3.)),14.)*.35+exp(-x*18.)*.6;float run=pw(.5+.5*sin(vU.y*7.-uFlow*4.+vL*6.),4.);
      gl_FragColor=vec4(pal(vL*.55+vU.y*.2)*(.018+e*(.12+.75*vB)+vein*run*(.06+.9*vB)+.12*vB*vU.y)*(1.-.3*vL),1.);}`, { add: 1 });
    k.dots(2600, `varying vec3 vC;void main(){float t=fract(aR.x+uFlow*.05);float a=aR.y*TAU+t*3.;float r=.15+t*(1.+aR.z*3.5);vec4 m=view(vec3(cos(a)*r,t*3.2*(.5+aR.w)-.1,sin(a)*r));gl_Position=projectionMatrix*m;gl_PointSize=px(.045,m.z);vC=pal(t*.6)*(1.-t)*(.05+1.6*pw(hist(aR.z,t*.4),2.));}`); k.stars(700);
  });
// ---- 20 ----
add('laser-arena', 'Laser Arena', 'A full stage show: sweeping beams, haze, speaker stacks and new light cues on the beat.', { pal: 'Toxic', d: 15, p: .1, s: .04, y: 2.2, swing: .5 },
  [['pBeams', 'Beams', 8, 80, 40, 2, 1], ['pFan', 'Spread', .1, 1.6, .8], ['pFat', 'Beam width', .3, 3, 1], ['pHaze', 'Haze', 0, 2, 1]], k => {
    const n = k.v('pBeams'), cue = { value: 0 }, old = { value: 0 }, mix = { value: 1 };
    k.many(k.strip(24), n, `uniform float uCue,uOld,uMix;varying float vU,vS,vB;varying vec3 vC;vec3 aim(float c,float i,float s){float a=(i-.5)*2.,t=uFlow*.9;float m=mod(c,6.);if(m<1.)return vec3(a*pFan*1.6,1.,.6+sin(t+a*3.)*.5);if(m<2.)return vec3(sin(t+i*TAU)*pFan,1.,cos(t+i*TAU)*pFan+.4);
      if(m<3.)return vec3(s*pFan*(.3+.7*abs(a))*sin(t*.8),.55+.4*sin(i*9.+t),1.);if(m<4.)return vec3(-a*pFan*1.8,.8+.3*cos(t*2.),.4);if(m<5.)return vec3(sin(i*40.+t)*pFan,.7,cos(i*23.-t)*.7+.5);return vec3(a*.3+sin(t)*pFan,.8,.8+.5*cos(t*1.3));}
      void main(){float i=aI/${n - 1}.,s=mod(aI,2.)*2.-1.;float b=band(abs(i*2.-1.)*.85);vec3 o=vec3((i-.5)*13.,s>0.?.4:5.6,-3.5+s*.3);vec3 d=normalize(mix(aim(uOld,i,s),aim(uCue,i,s),uMix));if(s<0.)d.y=-d.y*.8;float len=22.;float u=position.x;vU=u;vS=position.y;vB=b;vC=pal(floor(i*5.)*.11+uCue*.17);
      gl_Position=ribbon(o+d*len*u,o+d*len*(u+.02),vS,(.035+u*.22)*pFat);}`,
      `varying float vU,vS,vB;varying vec3 vC;void main(){float d=abs(vS);float h=mix(1.,.45+1.1*vn(vec3(vU*26.-uTime*1.2,vS*1.5,uTime*.5)),min(1.,pHaze));gl_FragColor=vec4((vC*pw(max(0.,1.-d),2.)+vec3(.8)*smoothstep(.25,.0,d)*exp(-vU*7.))*h*pw(max(0.,1.-vU),1.8)*(.05+1.25*vB*vB+.18*uBeat),1.);}`, { add: 1, u: { uCue: cue, uOld: old, uMix: mix } });
    const f = new T.PlaneGeometry(44, 34); f.rotateX(-Math.PI / 2); f.translate(0, 0, 4);
    k.mesh(f, 'varying vec3 vP;void main(){vP=position;gl_Position=proj(position);}', `varying vec3 vP;void main(){vec2 g=abs(fract(vP.xz*.7)-.5)/fwidth(vP.xz*.7);float l=1.-min(min(g.x,g.y),1.);float d=length(vP.xz-vec2(0.,-3.));float w=hist(.1,d*.035);float n=fbm(vec3(vP.xz*.4,uTime*.2));gl_FragColor=vec4(pal(d*.03)*(l*(.06+w*w*1.2)+n*w*.08*pHaze)*exp(-d*.09),1.);}`);
    k.many(new T.BoxGeometry(1, 1, 1), 24, `varying vec3 vP,vNm;varying float vI,vB;void main(){float s=aI<12.?-1.:1.,j=mod(aI,12.);float r=floor(j/2.),c=mod(j,2.);vI=aI;vB=band(r*.12+c*.03);vP=position;vNm=normal;gl_Position=proj(vec3(s*(8.2+c*1.65),.55+r*1.05,-3.6)+position*vec3(1.55,.98,1.2));}`,
      `varying vec3 vP,vNm;varying float vI,vB;void main(){float r=length(vP.xy*vec2(1.5,1.));float cone=smoothstep(.40,.37,r);float ring=smoothstep(.03,.0,abs(r-.40))+smoothstep(.02,.0,abs(r-.12-.18*vB))*2.*vB;vec2 e=abs(vP.xy)*2.;float ed=smoothstep(.92,1.,max(e.x,e.y));gl_FragColor=vec4(step(.5,vNm.z)*(pal(vI*.03+.2)*(ring*(.2+1.1*vB)+ed*.15)+vec3(.012)*(1.-cone))+vec3(.006),1.);}`);
    const scr = new T.PlaneGeometry(13.6, 5); scr.translate(0, 3, -4.6);
    k.mesh(scr, 'varying vec2 vU;void main(){vU=uv;gl_Position=proj(position);}', `varying vec2 vU;void main(){vec2 c=vec2(48.,18.);vec2 q=floor(vU*c)/c,f=fract(vU*c)-.5;float b=band(abs(q.x*2.-1.)*.9);float on=step(abs(q.y-.47)*2.,b*1.1);gl_FragColor=vec4(pal(q.y*.4+q.x*.2)*smoothstep(.45,.3,length(f))*(on*.75+.025),1.);}`);
    k.dots(700, `varying vec3 vC;void main(){vec3 p=vec3((aR.x-.5)*26.,.2+aR.w*.25+uBeat*.3*step(.5,aR.y),2.+aR.z*12.);p.y+=.25*abs(sin(uFlow*3.+aR.x*60.));vec4 m=view(p);gl_Position=projectionMatrix*m;gl_PointSize=px(.07,m.z);vC=pal(aR.y*.4+.3)*(.05+.6*band(aR.x));}`);
    let since = 0; return (dt, a) => { since += dt; mix.value = Math.min(1, mix.value + dt * 3); if ((a.hit && since > 3.6) || since > 9) { since = 0; old.value = cue.value; cue.value = (cue.value + 1 + Math.floor(Math.random() * 4)) % 6; mix.value = 0; } };
  });
// ---- 21 ----
add('neon-knot', 'Neon Knot', 'An endless knotted tube with the last few seconds of sound flowing around it.', { pal: 'Vapor', d: 8, p: .2, s: .15 },
  [['pA', 'Winds', 1, 7, 2, 1, 1], ['pC', 'Loops', 2, 11, 3, 1, 1], ['pFat', 'Thickness', .3, 2.5, 1], ['pStripe', 'Stripes', 0, 60, 24, 1]], k => {
    let a = k.v('pA'), c = k.v('pC'); const gcd = (x, y) => y ? gcd(y, x % y) : x; if (gcd(a, c) > 1) c++; if (gcd(a, c) > 1) c++;
    const g = new T.TorusKnotGeometry(1.75, .34, Math.round(520 * k.q), 28, a, c); k.stars();
    k.mesh(g, `varying vec3 vNm,vV;varying vec2 vU;varying float vB;void main(){vU=uv;float x=abs(uv.x*2.-1.);float b=hist(abs(uv.y*2.-1.)*.55+.03,x*.6);vB=b;vec3 p=position+normal*(-.34+.34*pFat*(.5+1.25*b));vec4 m=view(p*(1.+.05*uBass));vV=-m.xyz;vNm=normalMatrix*normal;gl_Position=projectionMatrix*m;}`,
      `varying vec3 vNm,vV;varying vec2 vU;varying float vB;void main(){vec3 n=normalize(vNm),v=normalize(vV);float f=pw(1.-max(0.,dot(n,v)),2.);float s=smoothstep(.35,.5,abs(fract(vU.x*pStripe*4.-uFlow*.5+vU.y)-.5));float w=smoothstep(.44,.5,abs(fract(vU.y*8.)-.5));vec3 c=pal(vU.x*1.0+vU.y*.15);
      gl_FragColor=vec4(c*(.03+s*(.12+1.4*vB)+w*.18)+pal(vU.x+.35)*f*(.6+.8*vB)+pw(max(0.,dot(reflect(-v,n),normalize(vec3(.4,.8,.4)))),30.)*.6,1.);}`);
    k.dots(3000, `varying vec3 vC;void main(){vec3 d=normalize(aR.xyz-.5);float r=2.4+aR.w*3.;d.xz*=rot(uTime*.12/r*4.);vec4 m=view(d*r*(1.+.1*uBeat));gl_Position=projectionMatrix*m;gl_PointSize=px(.035,m.z);vC=pal(aR.x)*(.05+1.6*pw(band(aR.y),2.));}`);
  });
// ---- 22 ----
add('planet-parade', 'Planet Parade', 'A toy solar system: bass drives the sun, and each planet is a note range with its own orbit.', { pal: 'Sunset', d: 13, p: .42, s: .05 },
  [['pOrb', 'Orbit speed', 0, 4, 1], ['pBig', 'Planet size', .3, 2.5, 1], ['pTilt', 'Orbit tilt', 0, 1, .15], ['pNum', 'Planets', 3, 14, 9, 1, 1]], k => {
    const n = k.v('pNum'), O = `vec3 orb(float i,float a){float r=1.9+i*.62;vec3 p=vec3(cos(a),0.,sin(a))*r;p.yz*=rot(pTilt*sin(i*2.3));p.xy*=rot(pTilt*cos(i*1.7));return p;}float ang(float i){return i*2.4+uFlow*pOrb*1.4/pw(1.+i*.45,1.2);}float bnd(float i){return band(i/${n}.*.88+.04);}`; k.stars(2000, 70);
    k.many(new T.SphereGeometry(1, 48, 32), n, O + LIT + `varying vec3 vP;varying float vI;void main(){float b=bnd(aI);vI=aI;float s=(.2+.18*aR.x+.4*b)*pBig;vec3 c=orb(aI,ang(aI));vP=position;vP.xz*=rot(uTime*.5);vec4 m=view(c+position*s);vV=normalMatrix*normalize(-c);vNm=normalMatrix*normal;vG=b;vC=pal(aI*.11+.1);gl_Position=projectionMatrix*m;}`,
      LIT + `varying vec3 vP;varying float vI;void main(){float n=fbm(vec3(vP.x*1.5,vP.y*(4.+mod(vI,4.)*3.),vP.z*1.5)+vI*7.);float l=max(0.,dot(normalize(vNm),normalize(vV)));gl_FragColor=vec4(mix(vC,pal(vI*.11+.35),smoothstep(.35,.65,n))*(.03+l*(.75+1.5*vG)*(.5+n))+vC*vG*vG*.4,1.);}`);
    k.many(k.strip(220), n, O + `varying float vU,vS,vB;varying vec3 vC;void main(){float i=aI,u=position.x;float a=ang(i)-u*TAU;float w=wav(fract(u*4.))*.12*bnd(i);vec3 p=orb(i,a),q=orb(i,a-.03);p.y+=w;q.y+=w;vU=u;vS=position.y;vB=bnd(i);vC=pal(i*.11+.1);gl_Position=ribbon(p,q,vS,.018+.03*vB*(1.-u));}`,
      `varying float vU,vS,vB;varying vec3 vC;void main(){gl_FragColor=vec4(vC*(1.-abs(vS))*(.10+pw(max(0.,1.-vU),4.)*(.3+2.*vB)),1.);}`, { add: 1 });
    k.mesh(new T.IcosahedronGeometry(1, 30), `varying vec3 vP,vNm,vV;void main(){vec3 d=normalize(position);vP=d;vec4 m=view(d*(.72+.34*uBass+.08*uBeat));vV=-m.xyz;vNm=normalMatrix*d;gl_Position=projectionMatrix*m;}`,
      `varying vec3 vP,vNm,vV;void main(){float n=fbm(vP*3.5+uTime*.25);float f=max(0.,dot(normalize(vNm),normalize(vV)));gl_FragColor=vec4(mix(pal(.02),pal(.14),n*1.4)*(.35+pw(n*1.6,3.)*(.7+1.2*uBass))*(.5+.5*f)+pal(.05)*pw(1.-f,3.)*1.1,1.);}`);
    const c = new T.PlaneGeometry(7, 7); k.mesh(c, 'varying vec2 vU;void main(){vU=uv*2.-1.;vec4 m=view(vec3(0.));m.xy+=position.xy;gl_Position=projectionMatrix*m;}', `varying vec2 vU;void main(){float r=length(vU);float a=atan(vU.x,vU.y);float b=band(abs(a)/PI*.8);gl_FragColor=vec4(pal(.05)*max(0.,exp(-r*4.5)-.011)*(.35+1.2*b+uBass*.6)*smoothstep(1.,.7,r),1.);}`, { add: 1 });
  });
// ---- 23 ----
add('storm-cloud', 'Storm Cloud', 'A real volume of glowing gas with lightning deep inside it, triggered by the beat.', { pal: 'Royal', d: 6.5, p: .1, s: .07 },
  [['pDen', 'Density', .3, 2.5, 1], ['pTurb', 'Turbulence', .4, 3, 1.3], ['pFlash', 'Inner lightning', 0, 2, 1], ['pSize', 'Cloud size', .5, 1.5, 1]], k => {
    const s = { value: new T.Vector3() }; k.stars(1200);
    k.march(`uniform vec3 uS;float den(vec3 p){float r=length(p*vec3(1.,1.35,1.))/pSize;vec3 q=p;q.xz*=rot(uTime*.06+r*.3);float n=fbm(q*pTurb*1.15+vec3(0.,-uTime*.12,uFlow*.12));return clamp((n*1.9-.62-r*.27+uBass*.22)*pDen*1.6,0.,1.);}
      void main(){vec3 ro=uCamP,rd=ray();float b=dot(ro,rd),R=2.9*pSize;float h=b*b-dot(ro,ro)+R*R;vec3 c=vec3(0.);float a=1.;if(h>0.){h=sqrt(h);float t=max(0.,-b-h),e=-b+h;float st=(e-t)/40.;t+=st*h21(gl_FragCoord.xy+fract(uTime)*61.);for(int i=0;i<40;i++){vec3 p=ro+rd*t;float d=den(p);if(d>.01){float r=length(p);float sh=clamp((d-den(p+normalize(vec3(.4,.9,.3))*.28))*2.2+.35,0.,1.);
      vec3 l=pal(r*.16+.05)*(.10+.55*sh)+pal(r*.2+.4)*pw(band(r/3.*.85),1.6)*1.1*exp(-r*.4)+pal(.1)*exp(-r*1.8)*(.3+1.3*uBass);float dl=length(p-uS);l+=mix(vec3(1.),pal(.3),.4)*uBeat*uBeat*pFlash*2.6*exp(-dl*2.2);float k=1.-exp(-d*st*4.2);c+=a*k*l;a*=1.-k;if(a<.03)break;}t+=st;}}
      gl_FragColor=vec4(c,1.);}`, { add: 1, u: { uS: s } });
    return (dt, a) => { if (a.hit) s.value.set((Math.random() - .5) * 3, (Math.random() - .5) * 2, (Math.random() - .5) * 3); };
  });
// ---- 24 ----
add('tesseract', 'Tesseract', 'Nested four-dimensional cubes turning through a direction we can’t point to.', { pal: 'Aurora', d: 7.5, p: .25, s: .1 },
  [['pSpin', '4D spin', 0, 3, 1], ['pNest', 'Copies', 1, 14, 5, 1, 1], ['pLag', 'Copy delay', 0, 1, .15], ['pFat', 'Edge width', .3, 3, 1]], k => {
    const n = k.v('pNest'), E = []; for (let a = 0; a < 16; a++) for (let d = 0; d < 4; d++) if (!(a >> d & 1)) E.push([a, a | 1 << d]);
    const m = k.many(k.strip(14), 32 * n, `attribute vec4 aA,aB;varying float vU,vS,vB,vW,vC;vec4 v4;vec3 pj(vec4 v,float c){float t=uFlow*pSpin*.55-c*pLag*.5;v.xw*=rot(t);v.yz*=rot(t*.7);v.zw*=rot(t*.45+uMid*.5);v.xy*=rot(t*.3);v4=v;float s=1.35+c*.10;return v.xyz*s*2.4/(3.3-v.w*(1.+.25*uBass));}
      void main(){float c=floor(aI/32.);float e=mod(aI,32.);float u=position.x;float b=hist(e/32.*.85,c*.035);vec4 q=mix(aA,aB,u),q2=mix(aA,aB,u+.02);float bow=sin(u*PI)*b*.14;q*=1.+bow;q2*=1.+sin((u+.02)*PI)*b*.14;vec3 p=pj(q,c),p2=pj(q2,c);vW=v4.w;vU=u;vS=position.y;vB=b;vC=c/${n}.;gl_Position=ribbon(p,p2,vS,(.03+.06*b)*pFat*(1.-.5*vC));}`,
      `varying float vU,vS,vB,vW,vC;void main(){float d=abs(vS);float run=pw(.5+.5*sin(vU*TAU-uFlow*5.),8.);gl_FragColor=vec4((pal(vW*.22+vC*.4+.2)*pw(max(0.,1.-d),1.5)+vec3(.7)*smoothstep(.25,0.,d)*vB)*(.14+1.3*vB+.4*run*vB)*(1.-vC*.8),1.);}`, { add: 1 });
    const A = new Float32Array(32 * n * 4), B = A.slice(), pt = (v, o, arr) => { for (let d = 0; d < 4; d++) arr[o + d] = (v >> d & 1) * 2 - 1; };
    for (let i = 0; i < 32 * n; i++) { pt(E[i % 32][0], i * 4, A); pt(E[i % 32][1], i * 4, B); }
    m.geometry.setAttribute('aA', new T.InstancedBufferAttribute(A, 4)); m.geometry.setAttribute('aB', new T.InstancedBufferAttribute(B, 4));
    k.dots(16 * 60, `varying vec3 vC;void main(){float v=mod(aI,16.);vec4 q=vec4(mod(v,2.),mod(floor(v/2.),2.),mod(floor(v/4.),2.),floor(v/8.))*2.-1.;q+=(aR-.5)*(.1+1.4*uTreb+.4*uBeat);float t=uFlow*pSpin*.55;q.xw*=rot(t);q.yz*=rot(t*.7);q.zw*=rot(t*.45+uMid*.5);q.xy*=rot(t*.3);vec4 m=view(q.xyz*1.35*2.4/(3.3-q.w*(1.+.25*uBass)));gl_Position=projectionMatrix*m;gl_PointSize=px(.05,m.z);vC=pal(q.w*.2+.2)*(.1+uLevel*.9);}`); k.stars();
  });
