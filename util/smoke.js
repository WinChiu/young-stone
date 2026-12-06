// Persistent realistic smoke along the bottom of the page: WebGL domain-warped fractal noise.
// - the mouse pushes the smoke along (desktop)
// Returns a controller, or null when WebGL is unavailable (caller keeps the CSS fallback).
const VS = 'attribute vec2 a;varying vec2 uv;void main(){uv=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
const PREC = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;
const NOISE = `float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p,int oct){float v=0.,a=.5;for(int i=0;i<4;i++){if(i>=oct)break;v+=a*n(p);p=p*2.02+vec2(17.3,9.1);a*=.5;}return v;}
`;
// Wispy threads: ridged noise stretched vertically makes fine rising filaments on top of the advected density.
const FS = PREC + `varying vec2 uv;
uniform vec2 r;uniform float t;
uniform sampler2D dye;uniform float cover;uniform float gain;
` + NOISE + `
void main(){
  float asp=r.x/r.y;
  // the smoke ceiling wanders: some columns billow up higher, others sink back, and it drifts over time
  float vary=.4+.8*n(vec2(uv.x*asp*2.,t*.22))+.55*n(vec2(uv.x*asp*5.5,7.-t*.35));
  float plume=smoothstep(cover*vary,.0,uv.y);
  if(plume<=0.){gl_FragColor=vec4(0.);return;}
  float D=texture2D(dye,uv).r;
  // soft billows: moderately domain-warped fbm (Quilez-style f(p+k*q)), near-isotropic and low frequency,
  // then a soft threshold so thick puffs and thin hazy gaps alternate (no ridged/stretched noise = no streaks)
  vec2 p=vec2(uv.x*asp*2.4,uv.y*2.1-t*.2);
  vec2 q=vec2(fbm(p+vec2(0.,t*.05),3),fbm(p+vec2(5.2,1.3-t*.04),3));
  float e=fbm(p+1.9*q,4);
  float th=smoothstep(.28,.82,e);
  float dens=D*(.18+1.05*th);
  float al=clamp(dens*plume,0.,1.)*gain;
  vec3 col=mix(vec3(.46,.46,.48),vec3(.9,.9,.93),th);
  gl_FragColor=vec4(col*al,al);
}`;

// density advection: smoke rises, is carried by the pointer's velocity field, and is fed from the bottom
const DYE_FS = PREC + `varying vec2 uv;
uniform sampler2D src;uniform sampler2D vel;uniform float t;uniform float asp;uniform float emit;uniform float height;uniform float k;uniform float keep;
` + NOISE + `
void main(){
  vec2 v=(texture2D(vel,uv).rg-128./255.)*2.;
  // strong buoyancy + curling drift + pointer velocity (k = elapsed frames, so speed is frame-rate independent)
  float wob=n(vec2(uv.x*asp*3.5,uv.y*2.5+t*.45))-.5;
  vec2 u=(vec2(wob*.007,.0046*(.7+.8*uv.y))+v*vec2(1./asp,1.)*.022)*k;
  float d=texture2D(src,uv-u).r;
  d=max(d*keep-.0016*k,0.);
  // fresh smoke welling up along the bottom edge, in separate threads
  float src_=.25+.75*n(vec2(uv.x*asp*3.4,t*.4));
  src_*=.55+.9*n(vec2(uv.x*asp*2.4,t*.3+3.)); // stronger and weaker stretches along the bottom
  float band=exp(-uv.y*(6./max(height,.15)));
  d=min(d+src_*src_*band*.075*emit*k,1.);
  gl_FragColor=vec4(d,0.,0.,1.);
}`;

const SIM_FS = `precision mediump float;
varying vec2 uv;
uniform sampler2D src;uniform vec2 pt;uniform vec2 d;uniform float rad;uniform float asp;uniform float mode;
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
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100lvh;pointer-events:none;z-index:20001;';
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
  const smokeP = program(FS, ['r', 't', 'dye', 'cover', 'gain']);
  const dyeP = program(DYE_FS, ['src', 'vel', 't', 'asp', 'emit', 'height', 'k', 'keep']);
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
  const dyePass = (now, asp, k) => {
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
    gl.uniform1f(dyeP.u.k, k);
    gl.uniform1f(dyeP.u.keep, Math.pow(0.99, k));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    [DA, DB] = [DB, DA];
    gl.activeTexture(gl.TEXTURE0);
  };

  const S = { cover: 0.1, coverT: 0.78, gain: 0, gainT: 0.65 };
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

  // phones: lower render resolution, 30fps cap, and no velocity-field work (there is no pointer to push the smoke)
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const sc = coarse ? 0.3 : 0.45;
  const minDt = coarse ? 30 : 0;
  let last = performance.now(), velIdle = 999;
  let stopped = false;
  const draw = (now) => {
    if (stopped) return;
    requestAnimationFrame(draw);
    if (document.hidden || now - last < minDt) return;
    const k = Math.min((now - last) / 16.667, 3);
    last = now;
    const asp = cv.clientWidth / Math.max(1, cv.clientHeight);
    // 1) update velocity field (skipped while it has fully faded)
    if (splats.length) velIdle = 0;
    if (velIdle < 140) {
      simPass(0, [0, 0], [0, 0], asp);
      for (const s of splats.splice(0, 24)) simPass(1, [s.x, s.y], [s.dx, s.dy], asp);
      velIdle++;
    }
    // 2) advect + feed smoke density
    const w = Math.max(2, Math.round(cv.clientWidth * sc)), h = Math.max(2, Math.round(cv.clientHeight * sc));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    if (!settled) {
      // loading: smoke wells up from the bottom and thickens
      const kk = Math.min((now - tStart) / 3000, 1), e = kk * kk * (3 - 2 * kk);
      S.cover = 0.1 + 0.18 * e; // same height as the settled band
      S.gain = 0.6 * e;
    } else {
      const f = 1 - Math.pow(0.97, k);
      S.cover += (S.coverT - S.cover) * f;
      S.gain += (S.gainT - S.gain) * f;
    }
    dyePass(now, asp, k);
    gl.useProgram(smokeP.pr);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, DA.tex);
    gl.uniform1i(smokeP.u.dye, 0);
    gl.uniform2f(smokeP.u.r, w, h);
    gl.uniform1f(smokeP.u.t, (now - t0) / 1000);
    gl.uniform1f(smokeP.u.cover, S.cover);
    gl.uniform1f(smokeP.u.gain, S.gain);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  requestAnimationFrame(draw);

  return {
    // after the loader: smoke settles into a lower, subtler band along the bottom
    settle() {
      if (coarse) {
        // phones: the smoke only belongs to the loading screen; fade it out, then stop rendering entirely
        cv.style.transition = 'opacity 0.9s ease-out';
        cv.style.opacity = '0';
        setTimeout(() => { stopped = true; cv.remove(); }, 1000);
        return;
      }
      settled = true; cv.style.zIndex = '1500'; /* below the franchise strip (2000) and popup */ S.coverT = 0.28; S.gainT = 0.6; },
  };
}
