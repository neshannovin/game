/* TIDEBREAK — real-time WebGL ocean.
 * A single full-screen fragment shader renders: multi-octave swell, sun/moon specular,
 * sky fresnel, shallow-water caustics around islands, animated shore foam, storm crests,
 * explosion light reflected on the water and shockwave ripples that physically deform the surface. */
'use strict';

const OCEAN_FS = `
precision highp float;
uniform vec2 uRes; uniform float uTime; uniform vec2 uOff; uniform float uScale;
uniform vec4 uIsl[8]; uniform vec4 uLit[8]; uniform vec4 uRip[8];
uniform float uStorm; uniform float uNight; uniform float uDusk;

float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),u.x), mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),u.x), u.y); }
float fbm(vec2 p){ float v=0.0, a=0.5; mat2 m=mat2(1.6,1.2,-1.2,1.6);
  for(int i=0;i<4;i++){ v+=a*noise(p); p=m*p; a*=0.5; } return v; }
float rip(vec2 p){ float h=0.0;
  for(int i=0;i<8;i++){ vec4 r=uRip[i]; if(r.w>0.0){ float d=length(p-r.xy); float rad=r.z*360.0;
    float u=(d-rad)/(26.0+r.z*50.0); float k=exp(-u*u);
    h+=sin((d-rad)*0.09)*k*r.w*0.28*(1.0-clamp(r.z/1.8,0.0,1.0)); } }
  return h; }
float wv(vec2 p, vec2 dir, float fr, float sp, float amp){ float x=dot(p,normalize(dir))*fr+uTime*sp; return amp*pow(sin(x)*0.5+0.5,2.4); }
float hgt(vec2 p){ float t=uTime; float s=1.0+uStorm*1.4;
  vec2 q=p+(vec2(noise(p*0.004+t*0.03), noise(p*0.004+vec2(5.2,1.3)-t*0.03))-0.5)*140.0;
  float h=wv(q,vec2(1.0,0.35),0.018,1.1,0.5)+wv(q,vec2(0.6,1.0),0.027,1.4,0.32)+wv(q,vec2(-0.8,0.5),0.041,1.9,0.2)+wv(q,vec2(0.2,-1.0),0.063,2.5,0.12);
  h+=fbm(p*0.06+t*vec2(0.3,0.2))*0.16;
  return h*s+rip(p); }

void main(){
  vec2 fc=vec2(gl_FragCoord.x, uRes.y-gl_FragCoord.y);
  vec2 p=(fc-uOff)/uScale;
  float e=1.5;
  float h=hgt(p); float hx=hgt(p+vec2(e,0.0)); float hy=hgt(p+vec2(0.0,e));
  vec3 n=normalize(vec3((h-hx)*26.0,(h-hy)*26.0,1.0));

  float sh=0.0, foam=0.0;
  for(int i=0;i<8;i++){ vec4 il=uIsl[i]; if(il.z>0.0){
    vec2 q=p-il.xy; float ang=atan(q.y,q.x);
    float d=length(q)-il.z*(0.92+0.08*sin(ang*5.0+il.x));
    sh=max(sh, exp(-max(d,0.0)/(il.z*0.9)));
    float fn=noise(p*0.08+uTime*0.6);
    foam=max(foam, smoothstep(13.0+fn*10.0, 0.0, abs(d-5.0-sin(uTime*1.6+ang*3.0)*3.5))*0.9);
  } }

  vec3 deep=mix(vec3(0.015,0.17,0.31), vec3(0.006,0.04,0.09), uNight);
  deep=mix(deep, vec3(0.05,0.09,0.12), uStorm*0.6);
  vec3 shal=mix(vec3(0.0,0.58,0.6), vec3(0.0,0.17,0.24), uNight);
  vec3 col=mix(deep, shal, sh*0.85);
  col*=0.85+0.3*fbm(p*0.004+uTime*0.01);
  float hn=h/(1.0+uStorm*1.4);
  col+=vec3(0.0,0.22,0.22)*max(hn-0.55,0.0)*(1.0-uNight*0.6);

  vec3 L=normalize(mix(vec3(-0.45,-0.55,0.7), vec3(0.35,-0.6,0.72), uDusk));
  float dif=clamp(dot(n,L),0.0,1.0);
  col*=0.7+0.45*dif;
  float spec=pow(max(dot(reflect(-L,n),vec3(0.0,0.0,1.0)),0.0),60.0)+pow(max(dot(reflect(-L,n),vec3(0.0,0.0,1.0)),0.0),600.0)*3.0;
  vec3 sunC=mix(vec3(1.0,0.95,0.85), vec3(1.0,0.55,0.25), uDusk); sunC=mix(sunC, vec3(0.55,0.65,1.0), uNight);
  col+=sunC*spec*(1.2-uStorm*0.8)*(1.0-uNight*0.55);
  float fres=pow(1.0-n.z,3.0)*8.0;
  vec3 sky=mix(vec3(0.45,0.7,0.9), vec3(0.95,0.5,0.32), uDusk); sky=mix(sky, vec3(0.1,0.15,0.3), uNight); sky=mix(sky, vec3(0.4,0.45,0.5), uStorm);
  col+=sky*clamp(fres,0.0,0.35);

  float c=fbm(p*0.05+vec2(uTime*0.25,-uTime*0.2));
  float cau=pow(1.0-abs(sin(c*14.0)),8.0);
  col+=vec3(0.6,1.0,0.95)*cau*sh*0.35*(1.0-uNight*0.7);

  float cr=smoothstep(0.9-uStorm*0.2, 1.1, hn)*(0.35+uStorm*0.8);
  float fm=smoothstep(0.42,0.72,fbm(vec2(p.x*0.05+uTime*0.5,p.y*0.16)+hn*2.0));
  col=mix(col, vec3(0.85,0.92,0.95)*(1.0-uNight*0.6), clamp(cr*fm,0.0,1.0)*0.55);
  col=mix(col, vec3(0.92,0.97,1.0)*(1.0-uNight*0.5), foam);

  for(int i=0;i<8;i++){ vec4 l=uLit[i]; if(l.w!=0.0){
    float d=length(p-l.xy); float k=exp(-d*d/(l.z*l.z));
    vec3 lc = l.w>0.0 ? vec3(1.0,0.5,0.18) : vec3(0.3,0.75,1.0);
    col+=lc*k*abs(l.w)*0.55*(0.45+dif*0.5+spec*1.5); } }

  col=mix(col, col*vec3(1.35,0.82,0.72)+vec3(0.07,0.025,0.0), uDusk*0.75);
  col=(col*(2.51*col+0.03))/(col*(2.43*col+0.59)+0.14);
  col=pow(clamp(col,0.0,1.0),vec3(0.92));
  gl_FragColor=vec4(col,1.0);
}`;

class Ocean {
  constructor(canvas) {
    this.c = canvas; this.ok = false;
    let gl = null;
    try {
      gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' }) ||
           canvas.getContext('experimental-webgl');
    } catch (e) { gl = null; }
    if (!gl) return;
    this.gl = gl;
    const vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.0,1.0);}';
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; } return s; };
    const v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, OCEAN_FS);
    if (!v || !f) return;
    const pr = gl.createProgram(); gl.attachShader(pr, v); gl.attachShader(pr, f); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(pr)); return; }
    this.pr = pr; gl.useProgram(pr);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.u = {};
    ['uRes', 'uTime', 'uOff', 'uScale', 'uIsl', 'uLit', 'uRip', 'uStorm', 'uNight', 'uDusk'].forEach(n => {
      this.u[n] = gl.getUniformLocation(pr, n === 'uIsl' || n === 'uLit' || n === 'uRip' ? n + '[0]' : n); });
    this.isl = new Float32Array(32); this.lit = new Float32Array(32); this.rip = new Float32Array(32);
    this.ok = true;
  }
  resize(w, h) { this.c.width = Math.max(1, w); this.c.height = Math.max(1, h); if (this.ok) this.gl.viewport(0, 0, this.c.width, this.c.height); }
  /* s: {time, offX, offY, scale (GL px per world unit), islands[], lights[], ripples[], storm, night, dusk} */
  render(s) {
    if (!this.ok) return;
    const gl = this.gl, u = this.u;
    this.isl.fill(0); this.lit.fill(0); this.rip.fill(0);
    for (let i = 0; i < Math.min(8, s.islands.length); i++) { const o = s.islands[i]; this.isl.set([o.x, o.y, o.r, 1], i * 4); }
    for (let i = 0; i < Math.min(8, s.lights.length); i++) { const o = s.lights[i]; this.lit.set([o.x, o.y, o.r, o.i], i * 4); }
    for (let i = 0; i < Math.min(8, s.ripples.length); i++) { const o = s.ripples[i]; this.rip.set([o.x, o.y, o.t, o.str], i * 4); }
    gl.uniform2f(u.uRes, this.c.width, this.c.height);
    gl.uniform1f(u.uTime, s.time % 1000);
    gl.uniform2f(u.uOff, s.offX, s.offY);
    gl.uniform1f(u.uScale, s.scale);
    gl.uniform4fv(u.uIsl, this.isl); gl.uniform4fv(u.uLit, this.lit); gl.uniform4fv(u.uRip, this.rip);
    gl.uniform1f(u.uStorm, s.storm); gl.uniform1f(u.uNight, s.night); gl.uniform1f(u.uDusk, s.dusk);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
