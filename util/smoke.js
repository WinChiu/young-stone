// Persistent realistic smoke along the bottom of the page: WebGL domain-warped fractal noise.
// - mouse pushes / parts the smoke (desktop)
// - device tilt makes it sway, shaking the phone puffs it sideways (mobile)
// Returns a controller, or null when WebGL is unavailable (caller keeps the CSS fallback).
const VS = 'attribute vec2 a;varying vec2 uv;void main(){uv=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
const FS = `precision mediump float;
varying vec2 uv;
uniform vec2 r;uniform float t;
uniform sampler2D dye;uniform float tilt;uniform float cover;uniform float gain;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.03+vec2(17.3,9.1);a*=.5;}return v;}
void main(){
  float asp=r.x/r.y;
  float D=texture2D(dye,uv).r;
  // fine wispy detail rides along with the (advected) density
  vec2 p=vec2(uv.x*asp,uv.y)*vec2(3.2,2.6)-vec2(tilt*.4,t*.09);
  float e=fbm(p+1.6*vec2(fbm(p+3.1),fbm(p-4.7)));
  float dens=D*(.75+.5*e);
  float plume=smoothstep(cover,.0,uv.y);
  float a=clamp(dens*plume,0.,1.)*gain;
  vec3 col=mix(vec3(.42,.42,.43),vec3(.9,.9,.92),smoothstep(.25,.85,e));
  gl_FragColor=vec4(col*a,a);
}`;

// density advection: smoke rises, is carried by the pointer's velocity field, and is fed from the bottom
const DYE_FS = `precision mediump float;
varying vec2 uv;
uniform sampler2D src;uniform sampler2D vel;uniform float t;uniform float asp;uniform float emit;uniform float height;uniform float tilt;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n(p);p=p*2.03+vec2(17.3,9.1);a*=.5;}return v;}
void main(){
  vec2 v=(texture2D(vel,uv).rg-128./255.)*2.;
  // buoyancy + slow billowing drift + tilt wind + pointer velocity
  float wob=n(vec2(uv.x*asp*2.2,uv.y*2.+t*.25))-.5;
  vec2 u=vec2(wob*.0045+tilt*.0025,.0021*(.6+.8*uv.y))+v*vec2(1./asp,1.)*.022;
  float d=texture2D(src,uv-u).r;
  d=max(d*.989-.0014,0.);
  // fresh smoke welling up along the bottom edge
  float src_=.55+.45*fbm(vec2(uv.x*asp*5.5,-t*.18)+vec2(0.,t*.05)); // fairly even along the whole width
  float band=exp(-uv.y*(6./max(height,.15)));
  d=min(d+src_*band*.06*emit,1.);
  gl_FragColor=vec4(d,0.,0.,1.);
}`;

const SIM_FS = `precision mediump float;
varying vec2 uv;
uniform sampler2D src;uniform vec2 pt;uniform vec2 d;uniform float rad;uniform float asp;uniform float mode;
float dec(float c){return (c-128./255.)*2.;}
void main(){
  vec2 v0=(texture2D(src,uv).rg-128./255.)*2.;
  vec2 nv;
  if(mode<.5){
    // no self-advection (that is what makes swirls): the push just spreads out a little and fades
    vec2 e=vec2(1./192.,0.);
    vec2 b=v0*.5+.125*((texture2D(src,uv+e.xy).rg+texture2D(src,uv-e.xy).rg+texture2D(src,uv+e.yx).rg+texture2D(src,uv-e.yx).rg-4.*128./255.)*2.);
    nv=sign(b)*max(abs(b)*.955-.004,0.);
  }else{
    // splat: gaussian push along the pointer's motion
    vec2 dp=(uv-pt)*vec2(asp,1.);
    nv=v0+d*exp(-dot(dp,dp)/rad);
  }
  nv=clamp(nv,-.99,.99);
  gl_FragColor=vec4(nv*.5+128./255.,0.,1.);
}`;

export function startSmoke() {
  const cv = document.createElement('canvas');
  cv.id = 'ys-smoke';
  cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:20001;';
  const gl = cv.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) return null;
  const shader = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
  };
  const program = (fsSrc, names) => {
    const vs = shader(gl.VERTEX_SHADER, VS), fs = shader(gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    const pr = gl.createProgram();
    gl.attachShader(pr, vs);
    gl.attachShader(pr, fs);
    gl.bindAttribLocation(pr, 0, 'a');
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    const u = {};
    names.forEach((k) => (u[k] = gl.getUniformLocation(pr, k)));
    return { pr, u };
  };
  const smokeP = program(FS, ['r', 't', 'dye', 'tilt', 'cover', 'gain']);
  const dyeP = program(DYE_FS, ['src', 'vel', 't', 'asp', 'emit', 'height', 'tilt']);
  const simP = program(SIM_FS, ['src', 'pt', 'd', 'rad', 'asp', 'mode']);
  if (!smokeP || !simP || !dyeP) return null;
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = 0;
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  // velocity field: two 8-bit textures ping-ponging (0 is stored as 128/255)
  const N = 192;
  const mk = (zero = 128) => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const z = new Uint8Array(N * N * 4);
    for (let i = 0; i < N * N; i++) { z[i * 4] = zero; z[i * 4 + 1] = zero; z[i * 4 + 3] = 255; }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, z);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fb };
  };
  let A = mk(), B = mk();
  let DA = mk(0), DB = mk(0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  document.body.appendChild(cv);

  const simPass = (mode, pt, d, asp) => {
    gl.useProgram(simP.pr);
    gl.bindFramebuffer(gl.FRAMEBUFFER, B.fb);
    gl.viewport(0, 0, N, N);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, A.tex);
    gl.uniform1i(simP.u.src, 0);
    gl.uniform2f(simP.u.pt, pt[0], pt[1]);
    gl.uniform2f(simP.u.d, d[0], d[1]);
    gl.uniform1f(simP.u.rad, 0.012);
    gl.uniform1f(simP.u.asp, asp);
    gl.uniform1f(simP.u.mode, mode);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    [A, B] = [B, A];
  };

  const t0 = performance.now();
  const dyePass = (now, asp) => {
    gl.useProgram(dyeP.pr);
    gl.bindFramebuffer(gl.FRAMEBUFFER, DB.fb);
    gl.viewport(0, 0, N, N);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, DA.tex);
    gl.uniform1i(dyeP.u.src, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, A.tex);
    gl.uniform1i(dyeP.u.vel, 1);
    gl.uniform1f(dyeP.u.t, (now - t0) / 1000);
    gl.uniform1f(dyeP.u.asp, asp);
    gl.uniform1f(dyeP.u.emit, Math.min(1, S.gain / 0.65 + 0.02));
    gl.uniform1f(dyeP.u.height, S.cover);
    gl.uniform1f(dyeP.u.tilt, S.tilt);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    [DA, DB] = [DB, DA];
    gl.activeTexture(gl.TEXTURE0);
  };

  const S = { tilt: 0, tiltT: 0, cover: 0.1, coverT: 0.78, gain: 0, gainT: 0.65 };
  let settled = false;
  const tStart = performance.now();
  const splats = []; // queued {x,y,dx,dy}
  let lastX = null, lastY = null;
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const x = e.clientX / innerWidth, y = 1 - e.clientY / innerHeight;
    if (lastX !== null) {
      const dx = x - lastX, dy = y - lastY;
      const dist = Math.hypot(dx * (innerWidth / innerHeight), dy);
      const n = Math.min(8, Math.max(1, Math.ceil(dist / 0.025)));
      for (let i = 1; i <= n; i++) {
        splats.push({ x: lastX + (dx * i) / n, y: lastY + (dy * i) / n, dx: (dx / n) * 14, dy: (dy / n) * 14 });
      }
    }
    lastX = x; lastY = y;
  }, { passive: true });
  document.addEventListener('pointerleave', () => { lastX = null; });

  // phone: tilt sways the smoke, a shake kicks a puff sideways from the bottom
  let lastAx = 0;
  const onTilt = (e) => {
    if (e.gamma != null) S.tiltT = Math.max(-1, Math.min(1, e.gamma / 35));
  };
  const onMotion = (e) => {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x == null) return;
    const jerk = a.x - lastAx;
    lastAx = a.x;
    if (Math.abs(jerk) > 2.5) {
      const dir = -Math.sign(jerk);
      for (let i = 0; i < 6; i++) {
        splats.push({ x: 0.15 + (i / 5) * 0.7, y: 0.12 + Math.random() * 0.2, dx: dir * 0.45, dy: 0.25 });
      }
    }
  };
  const bindMotion = () => {
    window.addEventListener('deviceorientation', onTilt, { passive: true });
    window.addEventListener('devicemotion', onMotion, { passive: true });
  };
  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    const ask = () => {
      DeviceOrientationEvent.requestPermission().then((r) => r === 'granted' && bindMotion()).catch(() => {});
      DeviceMotionEvent.requestPermission?.().catch(() => {});
    };
    window.addEventListener('touchend', ask, { once: true });
  } else if ('ondeviceorientation' in window) {
    bindMotion();
  }

  const draw = (now) => {
    requestAnimationFrame(draw);
    if (document.hidden) return;
    const asp = cv.clientWidth / Math.max(1, cv.clientHeight);
    // 1) update velocity field
    simPass(0, [0, 0], [0, 0], asp);
    for (const s of splats.splice(0, 24)) simPass(1, [s.x, s.y], [s.dx, s.dy], asp);
    // 2) advect + feed smoke density (after the S ramp below is updated)
    const sc = 0.45;
    const w = Math.max(2, Math.round(cv.clientWidth * sc)), h = Math.max(2, Math.round(cv.clientHeight * sc));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    S.tilt += (S.tiltT - S.tilt) * 0.06;
    if (!settled) {
      // loading: smoke slowly wells up from the bottom and thickens
      const k = Math.min((now - tStart) / 4200, 1), e = k * k * (3 - 2 * k);
      S.cover = 0.1 + 0.68 * e;
      S.gain = 0.65 * e;
    } else {
      S.cover += (S.coverT - S.cover) * 0.03;
      S.gain += (S.gainT - S.gain) * 0.03;
    }
    dyePass(now, asp);
    gl.useProgram(smokeP.pr);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, DA.tex);
    gl.uniform1i(smokeP.u.dye, 0);
    gl.uniform2f(smokeP.u.r, w, h);
    gl.uniform1f(smokeP.u.t, (now - t0) / 1000);
    gl.uniform1f(smokeP.u.tilt, S.tilt);
    gl.uniform1f(smokeP.u.cover, S.cover);
    gl.uniform1f(smokeP.u.gain, S.gain);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  requestAnimationFrame(draw);

  return {
    // after the loader: smoke settles into a lower, subtler band along the bottom
    settle() { settled = true; cv.style.zIndex = '1500'; /* below the franchise strip (2000) and popup */ S.coverT = 0.28; S.gainT = 0.6; },
  };
}
