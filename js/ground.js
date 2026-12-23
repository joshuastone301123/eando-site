/* The landscape: a lit height field and misty ridgelines, in raw WebGL2. z = 0 is the plane the ball rolls in, so nothing here moves the ball. */
(function () {
  "use strict";
  var NOISE = [
    "float hs(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}",
    "vec2 gd(vec2 i){float a=6.2831853*hs(i);return vec2(cos(a),sin(a));}",
    "float gn(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(dot(gd(i),f),dot(gd(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(gd(i+vec2(0,1)),f-vec2(0,1)),dot(gd(i+vec2(1,1)),f-vec2(1,1)),u.x),u.y);}",
    "float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}"
  ].join("\n");
  var HEIGHT = [
    "uniform sampler2D uHt; uniform vec4 uHm; uniform vec4 uGeo; uniform vec4 uLay;", // x0, step, count | F, H, scl, floorY | skew, far relief, track line, -
    "float prof(float x){float f=clamp((x-uHm.x)/uHm.y,0.,uHm.z-1.01);int i=int(f);return mix(texelFetch(uHt,ivec2(i,0),0).r,texelFetch(uHt,ivec2(i+1,0),0).r,f-float(i));}",
    "float hgt(float x,float z){",
    "  float F=uGeo.x,H=uGeo.y,q=smoothstep(0.,.9*F,z);",
    "  float h=prof(x+uLay.x*z+.16*F*q*sin(z/(.55*F)+x/(1.7*F)));if(h>0.)h*=1.-.9*smoothstep(0.,.24*F,-z);",
    // the near shoulder rolls away toward the viewer, so it can never cover the ball
    "  float n=max(0.,-z-.12*F)/(.3*F);h-=.34*H*n*n;",
    "  float r=smoothstep(.1*F,1.7*F,z);",
    "  h+=r*H*uLay.y*(.34*gn(vec2(x,z*1.1)/(.66*F))+.05*gn(vec2(x+91.,z)/(.31*F))+.02);",
    "  return h;}"
  ].join("\n");
  var VS = "#version 300 es\nprecision highp float;precision highp sampler2D;\n" + NOISE + "\n" + HEIGHT + "\n" + [
    "in vec2 uv; out vec3 vP; out vec3 vN;",
    "uniform vec4 uCam; uniform vec4 uView; uniform vec3 uTilt;", // eye x, eye y, zoom, - | W, H, cx, cy | pivot x, y, angle
    "void main(){",
    "  float F=uGeo.x,kf=.12,kn=1.7,k=mix(kf,kn,uv.y),z=F/k-F;",
    "  float sx=(uv.x-.5)*uView.x*1.14/uCam.z,x=uCam.x+(uView.z+sx-uCam.x)/k;",
    "  float y=uGeo.w-hgt(x,z);vP=vec3(x,y,z);",
    "  float e=5.*uGeo.z+.006*max(z,0.),ez=7.*uGeo.z+.02*max(z,0.);",
    "  vN=vec3(-(hgt(x+e,z)-hgt(x-e,z))/(2.*e),-1.,-(hgt(x,z+ez)-hgt(x,z-ez))/(2.*ez));",
    "  vec2 p=uCam.xy+(vec2(x,y)-uCam.xy)*k-uTilt.xy;float c=cos(uTilt.z),s=sin(uTilt.z);",
    "  p=vec2(p.x*c-p.y*s,p.x*s+p.y*c)+uTilt.xy;",
    "  vec2 n=(p-uView.zw)*uCam.z/(uView.xy*.5);float w=1./k;",
    "  gl_Position=vec4(n.x*w,-n.y*w,(1.-2.*k/(kn*1.02))*w,w);}"
  ].join("\n");
  var FS = "#version 300 es\nprecision highp float;\n" + NOISE + "\n" + [
    "in vec3 vP; in vec3 vN; out vec4 o;",
    "uniform vec4 uCam; uniform vec4 uBall; uniform vec3 uFade; uniform vec3 uMist; uniform vec4 uGeo; uniform vec4 uLay; uniform vec4 uBox;", // ball x, y, r, on | alpha, lip y, - | base x0, x1, half depth, on
    "void main(){",
    "  float F=uGeo.x,H=uGeo.y,s=uGeo.z,x=vP.x,z=vP.z;",
    // satin stone: soft key light from the left, a broad sheen, and a cool rim where the land turns away
    "  vec3 N=normalize(vN),L=normalize(vec3(-.66,-.56,-.1)),V=normalize(vec3(uCam.xy,-F)-vP);",
    "  float d=max(dot(N,L),0.),nv=max(dot(N,V),0.);",
    "  float v=.004+.07*pow(d,1.8)+.12*pow(d,8.);",
    "  v+=.06*pow(max(dot(N,normalize(L+V)),0.),18.);",
    "  v+=.085*pow(1.-nv,3.5)*smoothstep(0.,.35*F,z+.1*F);",
    "  float n=clamp((-z-.03*F)/(.38*F),0.,1.);n=n*n*(3.-2.*n);v*=mix(1.,.22,n);",
    // hairlines run along the land; the bright one at z = 0 is the ball's track
    "  float c=z/(.055*F),fw=max(fwidth(c),1e-4),ln=(1.-smoothstep(.35,1.35,abs(fract(c+.5)-.5)/fw))*(1.-smoothstep(.1,.36,fw));",
    "  v+=ln*(.012+.075*d*d)*(1.-n);",
    "  float tw=max(fwidth(z),1e-3);v=mix(v,.74*(.4+.75*d),(1.-smoothstep(.55,1.55,abs(z)/tw))*.66*uLay.z);",
    // a stand resting on the land darkens the stone around it
    "  if(uBox.w>.5){vec2 q=max(abs(vec2(x-.5*(uBox.x+uBox.y),z))-vec2(.5*(uBox.y-uBox.x),uBox.z),0.);v*=1.-.88*exp(-length(q)/(.062*F));}",
    // the ball blocks the key light and the sky above its contact point
    "  if(uBall.w>.5){vec3 b=vec3(uBall.xy,0.)-vP;float r=uBall.z,t=dot(b,L),dl=length(b);",
    "    float sh=t>0.?1.-smoothstep(.62,1.32+.5*t/(6.*r),length(b-L*t)/r):0.;v*=1.-.8*sh*exp(-t/(9.*r));",
    "    float ao=clamp(dot(N,b)/dl,0.,1.)*min(1.,r*r/(dl*dl));v*=1.-.95*ao;}",
    "  float f=1.-exp(-max(z,0.)/(2.1*F));vec3 col=mix(v*vec3(.94,1.,1.055),uMist*.9,f*f*.9);",
    "  col+=(hs(gl_FragCoord.xy)-.5)/255.;",
    "  float a=(1.-smoothstep(.42*H,1.25*H,vP.y-uFade.y))*uFade.x*(1.-smoothstep(3.6*F,6.6*F,z));",
    "  if(a<.004)discard;o=vec4(max(col,0.)*a,a);}"
  ].join("\n");
  var VS2 = "#version 300 es\nin vec2 uv;void main(){gl_Position=vec4(uv*2.-1.,1.,1.);}";
  var FS2 = "#version 300 es\nprecision highp float;\n" + NOISE + "\n" + [
    "out vec4 o;uniform vec4 uR;uniform vec4 uS;uniform vec3 uMist;uniform float uLand;", // px per css px, W, H, horizon y | cx, drop per layer, eye dx, scl
    "void main(){",
    "  vec2 p=vec2(gl_FragCoord.x/uR.x,uR.z-gl_FragCoord.y/uR.x);float H=uR.z,y=(p.y-uR.w)/H;",
    "  float gl=y<0.?exp(-y*y/.035):exp(-y*y/.09);vec4 c=vec4(uMist*1.35,1.)*gl*mix(.3,.8,uLand);",
    "  for(int i=0;i<3;i++){float fi=float(i),k=.045+.05*fi+.02*fi*fi;",
    "    float x=(p.x-uR.y*.5+(uS.x+uS.z)*k)/H+fi*17.3;",
    "    float r=.5+gn(vec2(x*1.25,fi*3.+.5))*.8+gn(vec2(x*2.9,fi+9.5))*.2;",
    "    float yr=.075-(.26-.05*fi)*r+.02*fi+uS.y*k/.22,dd=(y-yr)*H*uR.x;",
    "    float a=clamp(dd+.5,0.,1.);vec3 col=mix(uMist*(.86-.27*fi),uMist*1.12,smoothstep(0.,.17,y-yr)*.75);",
    "    col+=uMist*(.75-.15*fi)*exp(-max(dd,0.)/(2.2*uR.x));",
    "    a*=(1.-smoothstep(.1,.5,y-yr))*uLand;c=vec4(col*a+c.rgb*(1.-a),a+c.a*(1.-a));}",
    "  c.rgb+=(hs(gl_FragCoord.xy)-.5)/255.*c.a;o=max(c,0.);}"
  ].join("\n");

  var gl = null, cv = null, P1 = null, P2 = null, U1 = null, U2 = null, grid = null, quad = null, tex = [], count = 0, HT = [], res = 1, ok = false;
  function prog(vs, fs) {
    var p = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (a) {
      var s = gl.createShader(a[0]); gl.shaderSource(s, a[1]); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    });
    gl.bindAttribLocation(p, 0, "uv"); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }
  function locs(p, names) { var o = {}; names.forEach(function (n) { o[n] = gl.getUniformLocation(p, n); }); return o; }
  function vao(data, idx) {
    var v = gl.createVertexArray(); gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    if (idx) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); }
    gl.bindVertexArray(null); return v;
  }
  function build() {
    P1 = prog(VS, FS); P2 = prog(VS2, FS2);
    U1 = locs(P1, ["uHt", "uHm", "uGeo", "uCam", "uView", "uTilt", "uBall", "uFade", "uMist", "uLay", "uBox"]); U2 = locs(P2, ["uR", "uS", "uMist", "uLand"]);
    var nx = 300, nz = 110, d = new Float32Array((nx + 1) * (nz + 1) * 2), ix = new Uint16Array(nx * nz * 6), i, j, k = 0;
    for (j = 0; j <= nz; j++) for (i = 0; i <= nx; i++) { d[k++] = i / nx; d[k++] = j / nz; }
    for (k = 0, j = 0; j < nz; j++) for (i = 0; i < nx; i++) { var a = j * (nx + 1) + i, b = a + nx + 1; ix[k++] = a; ix[k++] = b; ix[k++] = a + 1; ix[k++] = a + 1; ix[k++] = b; ix[k++] = b + 1; }
    count = k; grid = vao(d, ix); quad = vao(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), null);
    tex = []; HT.forEach(function (h, i) { upload(i); }); ok = true;
  }
  function upload(i) {
    var H0 = HT[i]; if (!tex[i]) tex[i] = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex[i]); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, H0.n, 1, 0, gl.RED, gl.FLOAT, H0.a);
    [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(function (f) { gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST); });
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (f) { gl.texParameteri(gl.TEXTURE_2D, f, gl.CLAMP_TO_EDGE); });
  }
  window.Ground = {
    init: function (canvas) {
      cv = canvas; gl = cv.getContext("webgl2", { alpha: true, antialias: true, depth: true, powerPreference: "high-performance" });
      if (!gl) return false;
      cv.addEventListener("webglcontextlost", function (e) { e.preventDefault(); ok = false; cv.style.visibility = "hidden"; });
      cv.addEventListener("webglcontextrestored", function () { try { build(); cv.style.visibility = ""; } catch (e) { ok = false; } });
      try { build(); } catch (e) { ok = false; if (window.console) console.warn("ground:", e.message); }
      return ok;
    },
    ready: function () { return ok; },
    maxHeights: function () { return gl ? Math.min(8192, gl.getParameter(gl.MAX_TEXTURE_SIZE)) : 4096; },
    heights: function (i, arr, x0, step) { HT[i] = { a: arr, n: arr.length, x0: x0, step: step }; if (ok) upload(i); },
    size: function (W, H, r) { res = r; cv.width = Math.round(W * r); cv.height = Math.round(H * r); },
    draw: function (o) {
      if (!ok || !HT.length) return;
      gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.disable(gl.DEPTH_TEST); gl.useProgram(P2); gl.bindVertexArray(quad);
      gl.uniform4f(U2.uR, res, o.W, o.H, o.hor); gl.uniform4f(U2.uS, o.cx, o.drop, o.ex, o.scl); gl.uniform3fv(U2.uMist, o.mist); gl.uniform1f(U2.uLand, o.land);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!o.lands.length) return;
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.useProgram(P1); gl.bindVertexArray(grid);
      gl.activeTexture(gl.TEXTURE0); gl.uniform1i(U1.uHt, 0);
      gl.uniform4f(U1.uCam, o.cx + o.ex, o.eyeY, o.z, 0); gl.uniform4f(U1.uView, o.W, o.H, o.cx, o.cy);
      gl.uniform3f(U1.uTilt, o.tx, o.ty, o.tilt); gl.uniform4f(U1.uBall, o.bx, o.by, o.br, o.ball ? 1 : 0); gl.uniform3fv(U1.uMist, o.mist);
      o.lands.forEach(function (l) {
        var H0 = HT[l.i], b = l.base;
        gl.bindTexture(gl.TEXTURE_2D, tex[l.i]); gl.uniform4f(U1.uHm, H0.x0, H0.step, H0.n, 0); gl.uniform4f(U1.uGeo, o.F, o.H, o.scl, l.floorY);
        gl.uniform4f(U1.uLay, l.skew, l.relief, l.line, 0); gl.uniform4f(U1.uBox, b ? b.x0 : 0, b ? b.x1 : 0, b ? b.d : 0, b ? 1 : 0); gl.uniform3f(U1.uFade, l.alpha, l.lipY, 0);
        gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
      });
      gl.bindVertexArray(null);
    }
  };
})();
