/* Real geometry for the cradles, the scale, the weight and the balls: raw WebGL2, one studio light, ray-traced chrome. z = 0 is the ball's plane. */
(function () {
  "use strict";
  var COMMON = [
    "precision highp float;",
    "uniform vec4 uEye; uniform vec4 uView; uniform vec3 uTilt;", // eye x, eye y, F, zoom | W, H, cx, cy | pivot x, y, angle
    "uniform vec4 uSph[8]; uniform int uNs;",
    "const vec3 L=vec3(-.5,-.72,-.48);",
    "vec4 proj(vec3 p){float w=(uEye.z+p.z)/uEye.z,k=1./w;vec2 q=uEye.xy+(p.xy-uEye.xy)*k-uTilt.xy;float c=cos(uTilt.z),s=sin(uTilt.z);",
    "  q=vec2(q.x*c-q.y*s,q.x*s+q.y*c)+uTilt.xy;q=(q-uView.zw)*uEye.w/(uView.xy*.5);return vec4(q.x*w,-q.y*w,w*1.9231-1.5385,w);}",
    "float env(vec3 R,float q,float hz){float up=-R.y,x=R.x,w=.03+.5*q;",
    "  float l=mix(.03+.09*smoothstep(-1.,-.05,up),.1+.2*smoothstep(0.,1.,up),smoothstep(-w,w,up));",
    "  l+=1.4*smoothstep(.6-w,.74+w*.7,up)*(1.-smoothstep(.5-.35*q,.86+.25*q,abs(x)));",
    "  float g=(x+.66)/(.14+.3*q);l+=1.2*exp(-g*g)*smoothstep(-.55-w,.1,up)*(1.-smoothstep(.6,.88+w,up));",
    "  g=(x-.82)/(.075+.22*q);l+=.55*exp(-g*g)*smoothstep(-.6,0.,up)*(1.-smoothstep(.45,.85+w,up));",
    "  g=(up+.01)/(.05+.3*q);l+=hz*exp(-g*g)*(1.-.7*q);return l;}",
    "vec3 tone(vec3 c){return pow(1.-exp(-c*1.35),vec3(.4545));}"
  ].join("\n");
  var VS = "#version 300 es\n" + COMMON + "\n" + [
    "layout(location=0) in vec3 a; layout(location=1) in vec3 b; out vec3 P; out vec3 N;",
    "uniform int uMode; uniform vec3 uO; uniform mat3 uM; uniform vec4 uS; uniform vec3 uB; uniform vec4 uPr[40];",
    "void main(){vec3 p,n;",
    "  if(uMode==0){p=a*(uS.xyz-uS.w)+b*uS.w;n=b;p=uO+uM*p;n=uM*n;}",
    "  else if(uMode==1){vec3 d=uB-uO,t=normalize(d),u=normalize(cross(t,abs(t.y)<.9?vec3(0,1,0):vec3(1,0,0))),v=cross(t,u);",
    "    n=u*cos(a.x)+v*sin(a.x);p=uO+d*a.y+n*mix(uS.x,uS.y,a.y);}",
    "  else{vec4 q=uPr[int(a.y+.5)];vec3 e=vec3(cos(a.x),0,sin(a.x));p=uO+uM*(e*q.x+vec3(0,q.y,0));n=uM*(e*q.z+vec3(0,q.w,0));}",
    "  P=p;N=n;gl_Position=proj(p);}"
  ].join("\n");
  var FS = "#version 300 es\n" + COMMON + "\n" + [
    "in vec3 P; in vec3 N; out vec4 o;",
    "uniform vec4 uMat; uniform vec3 uAlb; uniform float uAl; uniform vec4 uPost[4]; uniform vec4 uInl; uniform vec4 uGlow; uniform vec4 uFx;",
    // material: kind (0 metal, 1 green, 2 light), roughness, reflectance, polish
    "void main(){",
    "  if(uMat.x>1.5){o=vec4(uAlb*uAl,uAl);return;}",
    "  vec3 n=normalize(N),E=vec3(uEye.xy,-uEye.z),V=normalize(P-E);if(dot(n,V)>0.)n=-n;",
    "  vec3 R=reflect(V,n),l=normalize(L);float nv=clamp(-dot(n,V),0.,1.),fr=pow(1.-nv,5.),sh=1.,ao=1.,mir=0.,mw=0.,c0=0.;",
    "  for(int i=0;i<uNs;i++){vec3 b=uSph[i].xyz-P;float r=uSph[i].w,dl=length(b),t=dot(b,l);if(dl<r*1.001)continue;",
    "    if(t>0.)sh*=1.-.85*(1.-smoothstep(.55,1.25+t/(5.*r),length(b-l*t)/r))*exp(-t/(8.*r));",
    "    ao*=1.-.9*clamp(dot(n,b)/dl,0.,1.)*min(1.,r*r/(dl*dl));",
    "    float s=dot(b,R);if(uMat.w>0.&&s>0.){vec3 h=b-R*s;float d=length(h)/r,w=1.-smoothstep(.86,1.06+s/(14.*r),d);if(w>mw){vec3 hn=normalize(-h-R*sqrt(max(r*r-dot(h,h),0.)));mw=w;mir=env(reflect(R,hn),.08,.3)*exp(-s/(5.*r));}}}",
    "  for(int i=0;i<4;i++)if(uPost[i].w>.5){float d=length(P.xz-uPost[i].xy)/uPost[i].z;ao*=1.-.62*exp(-max(d-1.,0.)*.9);}",
    "  if(uMat.x>.5){",
    "    float d=dot(n,l)*.5+.5;vec3 c=mix(vec3(.12,.23,.01),vec3(.714,1.,.165),smoothstep(.22,.93,d));c*=mix(1.1,.66,smoothstep(-.5,.55,(P.y-uGlow.y)/uFx.y));",
    "    c=mix(c,vec3(.9,1.,.62),smoothstep(.88,1.,d)*.6);",
    "    float e=env(R,.1,.1);c*=mix(.55,1.,ao);c=mix(c,vec3(.97,1.,.86),min(.8,e*(.05+.6*fr)+.6*pow(max(dot(n,normalize(l-V)),0.),110.)));",
    "    if(uFx.x>0.&&uFx.x<1.){float q=(P.x-uGlow.x+.4*(P.y-uGlow.y))/uFx.y-(-1.4+2.8*uFx.x);c+=vec3(.45)*exp(-q*q*16.);}",
    "    o=vec4(min(c,1.)*uAl,uAl);return;}",
    "  float e=env(R,uMat.y,.02);fr*=1.-.85*uMat.y;e*=1.-.8*mw*uMat.w;fr*=min(1.,uMat.z*3.5);",
    "  c0=mw*uMat.w*mir*(.1+.55*pow(1.-nv,3.));float d=max(dot(n,l),0.);vec3 c=c0*vec3(.97,1.,1.05)+uAlb*(d*sh*1.15+.16*(.6-.4*n.y))*ao;",
    "  c+=e*(uMat.z+(1.-uMat.z)*fr)*mix(.35,1.,sh)*ao*vec3(.97,1.,1.05);",
    "  c+=.55*uMat.z*pow(max(dot(n,normalize(l-V)),0.),mix(160.,14.,uMat.y))*sh;",
    "  vec3 g=vec3(.45,1.,.05);",
    "  if(uInl.w>0.){vec3 q=P-vec3(clamp(P.x,uInl.x,uInl.y),uInl.z,-uInl.w);float r=length(q);c+=g*.11*exp(-r/5.5);}",
    "  if(uGlow.w>0.){vec3 q=uGlow.xyz-P;float r=length(q);c+=g*uGlow.w*max(dot(n,q/r)+.25,0.)*uFx.y*uFx.y/(r*r+uFx.y*uFx.y*.4);}",
    "  c*=1.-.45*smoothstep(0.,130.,P.z);o=vec4(tone(c)*uAl,uAl);}"
  ].join("\n");
  var VB = "#version 300 es\n" + COMMON + "\n" + [
    "layout(location=0) in vec2 a; uniform vec4 uC; uniform vec4 uBl; out vec2 Q;",
    "void main(){Q=uC.xy+a*(uC.w*1.06+2.+abs(uBl.xy)*.5);gl_Position=proj(vec3(Q,uC.z));}"
  ].join("\n");
  var FB = "#version 300 es\n" + COMMON + "\n" + [
    "in vec2 Q; out vec4 o; uniform vec4 uC; uniform vec4 uBl; uniform vec4 uGr; uniform vec4 uGb; uniform vec4 uP;",
    // uBl: blur x, y, samples, px per unit | uGr: ground kind (1 land, 2 base, 3 dish), y, slope, line spacing | uGb: x0, x1, half depth | uP: spin, alpha, self, seam
    "float floorL(vec3 p,vec3 R,vec3 c,float r,float back){float den=R.y+uGr.z*R.x;if(uGr.x<.5||den<.002)return back;",
    "  float t=-((p.y-uGr.y)+uGr.z*(p.x-uC.x))/den;if(t<0.)t=0.;vec3 q=p+R*t;float far=exp(-t/(7.*r)),dc=length(vec2(q.x-c.x,q.z-c.z))/r,g=.03,in_=1.;",
    "  if(uGr.x<1.5){float w=q.z/uGr.w,f=.05+.02*t/r;g=.03+.02*exp(-pow(abs(fract(w+.5)-.5)/f,2.))/(1.+t/(4.*r));g+=.05*exp(-pow(q.z/(.06*r+.05*t),2.));}",
    "  else if(uGr.x<2.5){in_=smoothstep(-3.,3.,q.x-uGb.x)*smoothstep(-3.,3.,uGb.y-q.x)*smoothstep(-3.,3.,uGb.z-abs(q.z));g=.032+.1*exp(-pow((abs(q.z)-uGb.z+1.5)/2.5,2.));",
    "    for(int i=0;i<uNs;i++){float d=length(q.xz-uSph[i].xz)/uSph[i].w;g*=1.-.8*exp(-d*d*1.1);}}",
    "  else{float d=length(vec2(q.x-uGb.x,q.z))/uGb.z;in_=1.-smoothstep(.55,1.25,d);g=.018+.05*d*d;}",
    "  g*=smoothstep(.1,1.7,dc)*.85+.15;return mix(back,g,in_*(.35+.65*far));}",
    "vec4 ball(vec2 cc){float r=uC.w,px=uBl.w;vec2 d=(Q-cc)/r;float m=length(d),al=clamp((1.-m)*r*px+.5,0.,1.);if(al<=0.)return vec4(0);",
    "  if(m>.9985)d*=.9985/m;vec3 n=vec3(d,-sqrt(1.-dot(d,d))),c=vec3(cc,uC.z),P=c+n*r,E=vec3(uEye.xy,-uEye.z),V=normalize(P-E),l=normalize(L);",
    // two fine machined lines, the brand's two bars, show the ball turning while the reflections stay put
    "  float gv=0.,lip=0.;if(uP.w>0.){vec3 ax=normalize(vec3(sin(uP.x)*.92,-cos(uP.x)*.92,-.4));float q=dot(n,ax),e=1.2/(r*px),h=abs(abs(q)-.05);",
    "    gv=(1.-smoothstep(.011,.011+e,h))*uP.w;}",
    "  vec3 R=reflect(V,n);float nv=clamp(-dot(n,V),0.,1.),F=.64+.36*pow(1.-nv,5.),ao=1.,tm=1e9;vec3 hc=vec3(0);float hr=0.;",
    "  for(int i=0;i<uNs;i++){if(i==int(uP.z))continue;vec3 b=uSph[i].xyz-P;float dl=length(b),rr=uSph[i].w;ao*=1.-.75*clamp(dot(n,b)/dl,0.,1.)*min(1.,rr*rr/(dl*dl));",
    "    float s=dot(b,R),k=s*s-dl*dl+rr*rr;if(k>0.&&s>0.){float t=s-sqrt(k);if(t<tm){tm=t;hc=uSph[i].xyz;hr=rr;}}}",
    "  float v;if(tm<1e8){vec3 p2=P+R*tm,n2=normalize(p2-hc),r2=reflect(R,n2);v=.66*floorL(p2,r2,hc,hr,env(r2,.03,.3));}else v=floorL(P,R,c,r,env(R,.012,.34));",
    "  v=v*F*.86*mix(.5,1.,ao)+1.7*pow(max(dot(n,normalize(l-V)),0.),230.);v=v*(1.-.7*gv)+.01*gv;",
    "  return vec4(tone(v*vec3(.97,1.,1.05))*al,al);}",
    "void main(){vec4 s=vec4(0);int n=int(uBl.z);for(int i=0;i<n;i++){float f=n>1?float(i)/float(n-1)-.5:0.;s+=ball(uC.xy+uBl.xy*f);}",
    "  s=s/float(n)*uP.y;if(s.a<.002)discard;vec2 d=(Q-uC.xy)/uC.w;float z=uC.z-uC.w*sqrt(max(0.,1.-dot(d,d))),k=uEye.z/(uEye.z+z);",
    "  gl_FragDepth=clamp(.5+.5*(1.9231-1.5385*k),0.,1.);o=s;}"
  ].join("\n");
  var VG = "#version 300 es\n" + COMMON + "\nlayout(location=0) in vec2 a;uniform vec4 uC;out vec2 Q;void main(){Q=a;gl_Position=proj(vec3(uC.xy+a*uC.w,uC.z));}";
  var FG = "#version 300 es\nprecision highp float;in vec2 Q;out vec4 o;uniform vec4 uG;void main(){float d=dot(Q,Q),a=exp(-d*4.2)*(1.-smoothstep(.6,1.,d))*uG.w;o=vec4(uG.rgb*a,a);}";

  var gl = null, cv = null, ok = false, prg = {}, geo = {}, cur = null, view = null, res = 1, balls = [], profs = {};
  function program(vs, fs, names) {
    var p = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (a) {
      var s = gl.createShader(a[0]); gl.shaderSource(s, a[1]); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    });
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    var u = {}; ["uEye", "uView", "uTilt", "uSph", "uNs"].concat(names).forEach(function (n) { u[n] = gl.getUniformLocation(p, n); });
    return { p: p, u: u };
  }
  function mesh(a, b, ix, size) {
    var v = gl.createVertexArray(); gl.bindVertexArray(v);
    [a, b].forEach(function (d, i) { if (!d) return; gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 0, 0); });
    if (ix) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); }
    gl.bindVertexArray(null); return { v: v, n: ix ? ix.length : 0 };
  }
  // a rounded box of any size from one mesh: every vertex is a corner sign plus a direction on that corner's sphere
  function boxMesh() {
    var m = 5, c = [], a = [], b = [], ix = [], f, i, j, k;
    for (i = 0; i <= m; i++) c.push([-1, -1 + i / m]); for (i = 0; i <= m; i++) c.push([1, i / m]);
    var n = c.length;
    for (f = 0; f < 6; f++) {
      var ax = f % 3, sg = f < 3 ? 1 : -1, u = (ax + 1) % 3, v = (ax + 2) % 3, base = a.length / 3;
      for (j = 0; j < n; j++) for (i = 0; i < n; i++) {
        var s = [0, 0, 0], d = [0, 0, 0]; s[ax] = sg; s[u] = c[i][0]; s[v] = c[j][0]; d[ax] = sg; d[u] = Math.tan(c[i][1] * Math.PI / 4); d[v] = Math.tan(c[j][1] * Math.PI / 4);
        var l = Math.hypot(d[0], d[1], d[2]); for (k = 0; k < 3; k++) { a.push(s[k]); b.push(d[k] / l); }
      }
      for (j = 0; j < n - 1; j++) for (i = 0; i < n - 1; i++) { var q = base + j * n + i; ix.push(q, q + 1, q + n, q + 1, q + n + 1, q + n); }
    }
    return mesh(a, b, ix, 3);
  }
  function ringMesh(seg, rows) {
    var a = [], ix = [], i, j; for (j = 0; j < rows; j++) for (i = 0; i <= seg; i++) a.push(i / seg * 2 * Math.PI, j, 0);
    for (j = 0; j < rows - 1; j++) for (i = 0; i < seg; i++) { var q = j * (seg + 1) + i; ix.push(q, q + seg + 1, q + 1, q + 1, q + seg + 1, q + seg + 2); }
    return mesh(a, null, ix, 3);
  }
  function build() {
    prg.m = program(VS, FS, ["uMode", "uO", "uM", "uS", "uB", "uPr", "uMat", "uAlb", "uAl", "uPost", "uInl", "uGlow", "uFx"]);
    prg.b = program(VB, FB, ["uC", "uBl", "uGr", "uGb", "uP"]); prg.g = program(VG, FG, ["uC", "uG"]);
    geo.box = boxMesh(); geo.tube = ringMesh(20, 2); geo.lathe = ringMesh(64, 40);
    geo.quad = mesh([-1, -1, 1, -1, -1, 1, 1, 1], null, null, 2); ok = true;
  }
  function use(k) {
    if (cur === k) return prg[k].u; cur = k; gl.useProgram(prg[k].p); var u = prg[k].u, o = view;
    gl.uniform4f(u.uEye, o.ex, o.ey, o.F, o.z); gl.uniform4f(u.uView, o.W, o.H, o.cx, o.cy); gl.uniform3f(u.uTilt, o.tx, o.ty, o.tilt); return u;
  }
  var sph = new Float32Array(32), I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1], env0 = { alpha: 1, ns: 0, post: new Float32Array(16), inl: [0, 0, 0, 0], glow: [0, 0, 0, 0], fx: [0, 1, 0, 0] };
  function spheres(u, list) { var n = Math.min(8, list.length), i; for (i = 0; i < n; i++) sph.set(list[i], i * 4); gl.uniform4fv(u.uSph, sph); gl.uniform1i(u.uNs, n); }
  function setMat(u, m) { gl.uniform4f(u.uMat, m.k || 0, m.q, m.f, m.p || 0); gl.uniform3fv(u.uAlb, m.c); }
  function drawMesh(g, n) { gl.bindVertexArray(geo[g].v); gl.drawElements(gl.TRIANGLES, n || geo[g].n, gl.UNSIGNED_SHORT, 0); }
  // smooth normals along a turned profile, split where the outline has a hard corner
  function profile(pts) {
    var out = [], i, s = []; for (i = 0; i < pts.length - 1; i++) { var dr = pts[i + 1][0] - pts[i][0], dh = pts[i + 1][1] - pts[i][1], l = Math.hypot(dr, dh) || 1; s.push([dh / l, -dr / l]); }
    for (i = 0; i < pts.length; i++) {
      var a = s[i - 1] || s[i], b = s[i] || a;
      if (a[0] * b[0] + a[1] * b[1] > 0.6) { var x = a[0] + b[0], y = a[1] + b[1], m = Math.hypot(x, y); out.push(pts[i][0], pts[i][1], x / m, y / m); }
      else out.push(pts[i][0], pts[i][1], a[0], a[1], pts[i][0], pts[i][1], b[0], b[1]);
    }
    var n = out.length / 4; while (out.length < 160) out.push(out[(n - 1) * 4], out[(n - 1) * 4 + 1], out[(n - 1) * 4 + 2], out[(n - 1) * 4 + 3]);
    return { a: new Float32Array(out.slice(0, 160)), n: Math.min(40, n) };
  }
  window.Objects3 = {
    M: { chrome: { q: 0.05, f: 0.62, c: [0.02, 0.022, 0.024] }, steel: { q: 0.1, f: 0.42, c: [0.012, 0.013, 0.015] }, dark: { q: 0.4, f: 0.04, c: [0.007, 0.008, 0.009], p: 0.85 }, satin: { q: 0.22, f: 0.13, c: [0.012, 0.0135, 0.015], p: 0.5 }, slab: { q: 0.4, f: 0.04, c: [0.007, 0.008, 0.009] },
      dish: { q: 0.2, f: 0.2, c: [0.01, 0.0115, 0.013], p: 0.6 }, dishR: { q: 0.2, f: 0.2, c: [0.01, 0.0115, 0.013] },
      wire: { q: 0.35, f: 0.45, c: [0.16, 0.17, 0.18] }, green: { k: 1, q: 0.1, f: 0.05, c: [0, 0, 0] }, light: { k: 2, q: 0, f: 0, c: [0.714, 1, 0.165] } },
    init: function (canvas) {
      cv = canvas; gl = cv.getContext("webgl2", { alpha: true, antialias: true, depth: true, powerPreference: "high-performance" }); if (!gl) return false;
      cv.addEventListener("webglcontextlost", function (e) { e.preventDefault(); ok = false; cv.style.visibility = "hidden"; });
      cv.addEventListener("webglcontextrestored", function () { try { build(); cv.style.visibility = ""; } catch (e) { ok = false; } });
      try { build(); } catch (e) { ok = false; if (window.console) console.warn("objects:", e.message); }
      return ok;
    },
    ready: function () { return ok; },
    size: function (W, H, r) { res = r; cv.width = Math.round(W * r); cv.height = Math.round(H * r); },
    profile: profile,
    begin: function (o) {
      view = o; cur = null; balls.length = 0;
      gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    },
    // light and shadow context for whatever is drawn next
    ctx: function (o) {
      var u = use("m"), i; env0.post.fill(0); (o.posts || []).forEach(function (p, k) { env0.post.set([p[0], p[1], p[2], 1], k * 4); });
      spheres(u, o.sph || []); gl.uniform4fv(u.uPost, env0.post); gl.uniform4fv(u.uInl, o.inl || [0, 0, 0, 0]); gl.uniform4fv(u.uGlow, o.glow || [0, 0, 0, 0]); gl.uniform4fv(u.uFx, o.fx || [0, 1, 0, 0]);
      gl.uniform1f(u.uAl, 1);
    },
    ctxKeep: function (o) { this.ctx(o); gl.uniform1f(use("m").uAl, env0.alpha); },
    // a see-through group fades as one solid thing: lay down depth first, then colour only what is in front
    group: function (al, fn) {
      if (al < 0.99) { gl.colorMask(false, false, false, false); fn(); gl.colorMask(true, true, true, true); }
      env0.alpha = al; gl.uniform1f(use("m").uAl, al); fn(); env0.alpha = 1; gl.uniform1f(use("m").uAl, 1);
    },
    box: function (x, y, z, hx, hy, hz, r, mat, M) { var u = use("m"); gl.uniform1i(u.uMode, 0); gl.uniform3f(u.uO, x, y, z); gl.uniformMatrix3fv(u.uM, false, M || I3); gl.uniform4f(u.uS, hx, hy, hz, r); setMat(u, mat); drawMesh("box"); },
    tube: function (a, b, ra, rb, mat) { var u = use("m"); gl.uniform1i(u.uMode, 1); gl.uniform3fv(u.uO, a); gl.uniform3fv(u.uB, b); gl.uniform4f(u.uS, ra, rb, 0, 0); setMat(u, mat); drawMesh("tube"); },
    lathe: function (pr, x, y, z, mat, M) { var u = use("m"); gl.uniform1i(u.uMode, 2); gl.uniform4fv(u.uPr, pr.a); gl.uniform3f(u.uO, x, y, z); gl.uniformMatrix3fv(u.uM, false, M || I3); setMat(u, mat); drawMesh("lathe", (pr.n - 1) * 64 * 6); },
    glow: function (x, y, z, r, a) { var u = use("g"); gl.disable(gl.DEPTH_TEST); gl.uniform4f(u.uC, x, y, z, r); gl.uniform4f(u.uG, 0.6, 0.95, 0.12, a); gl.bindVertexArray(geo.quad.v); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.DEPTH_TEST); },
    ball: function (o) { balls.push(o); },
    end: function () {
      var u = use("b"); gl.bindVertexArray(geo.quad.v);
      balls.forEach(function (b) {
        spheres(u, b.sph || []); gl.uniform4f(u.uC, b.x, b.y, b.z || 0, b.r);
        gl.uniform4f(u.uBl, b.dx || 0, b.dy || 0, b.n || 1, res * view.z * view.F / (view.F + (b.z || 0)));
        gl.uniform4fv(u.uGr, b.gr || [0, 0, 0, 1]); gl.uniform4fv(u.uGb, b.gb || [0, 0, 1, 0]);
        gl.uniform4f(u.uP, b.spin || 0, b.al === undefined ? 1 : b.al, b.self === undefined ? -1 : b.self, b.seam || 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      });
      gl.bindVertexArray(null);
    }
  };
})();
