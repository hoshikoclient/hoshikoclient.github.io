(() => {
  const canvas = document.getElementById("hero-shader");
  if (!canvas) return;

  const BASE_TIME = 18.4; // expressive starting phase for nebula folds

  function clamp01(value) {
    return Math.min(1, Math.max(0, value));
  }

  function computeScrollProgress() {
    const maxScroll = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight
    );
    return clamp01(window.scrollY / maxScroll);
  }

  function computeScrollUnits() {
    const vh = Math.max(window.innerHeight || 1, 600);
    return window.scrollY / vh;
  }

  const gl =
    canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "default",
      preserveDrawingBuffer: false,
    }) || canvas.getContext("experimental-webgl", { alpha: false });

  if (!gl) {
    canvas.classList.add("is-fallback");
    return;
  }

  const highpInfo = gl.getShaderPrecisionFormat
    ? gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)
    : null;
  const fragPrecision = highpInfo && highpInfo.precision > 0 ? "highp" : "mediump";

  const VERTEX_SOURCE = `
    attribute vec2 a_position;
    void main() {
      gl_Position = vec4(a_position, 0.0, 1.0);
    }
  `;

  // Full-viewport 2D Simplex Noise + multi-octave domain-warped FBM mist
  // Palette: luminous porcelain white (#f8fbf9–#ffffff) with delicate mint,
  // sage, soft jade, and airy seafoam volumetric wisps.
  const FRAGMENT_SOURCE = `
    precision ${fragPrecision} float;

    uniform vec2 u_resolution;
    uniform float u_time;
    uniform float u_scroll;
    uniform float u_scrollY;

    // Ashima 2D Simplex Noise
    vec3 permute(vec3 x) {
      return mod(((x * 34.0) + 1.0) * x, 289.0);
    }

    float snoise(vec2 v) {
      const vec4 C = vec4(
        0.211324865405187,
        0.366025403784439,
       -0.577350269189626,
        0.024390243902439
      );
      vec2 i  = floor(v + dot(v, C.yy));
      vec2 x0 = v - i + dot(i, C.xx);

      vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
      vec4 x12 = x0.xyxy + C.xxzz;
      x12.xy -= i1;

      i = mod(i, 289.0);
      vec3 p = permute(
        permute(i.y + vec3(0.0, i1.y, 1.0))
        + i.x + vec3(0.0, i1.x, 1.0)
      );

      vec3 m = max(
        0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)),
        0.0
      );
      m = m * m;
      m = m * m;

      vec3 x = 2.0 * fract(p * C.www) - 1.0;
      vec3 h = abs(x) - 0.5;
      vec3 ox = floor(x + 0.5);
      vec3 a0 = x - ox;

      m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);

      vec3 g;
      g.x  = a0.x  * x0.x  + h.x  * x0.y;
      g.yz = a0.yz * x12.xz + h.yz * x12.yw;
      return 130.0 * dot(m, g);
    }

    const mat2 OCT_ROT = mat2(0.80, -0.60, 0.60, 0.80);

    float hash(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    // Smooth 4-octave FBM for soft volumetric gas clouds
    float fbm4(vec2 p) {
      float sum = 0.0;
      float amp = 0.5;
      for (int i = 0; i < 4; i++) {
        sum += amp * (snoise(p) * 0.5 + 0.5);
        p = OCT_ROT * p * 2.03 + vec2(11.3, 27.1);
        amp *= 0.5;
      }
      return sum;
    }

    // 5-octave FBM for delicate nebula wisps and dust pockets
    float fbm5(vec2 p) {
      float sum = 0.0;
      float amp = 0.5;
      float norm = 0.0;
      for (int i = 0; i < 5; i++) {
        sum += amp * (snoise(p) * 0.5 + 0.5);
        norm += amp;
        p = OCT_ROT * p * 2.05 + vec2(17.9, 9.4);
        amp *= 0.48;
      }
      return sum / norm;
    }

    // Ridged multifractal for luminous jade filaments inside the cloud body
    float ridgedFbm(vec2 p) {
      float sum = 0.0;
      float amp = 0.52;
      float weight = 1.0;
      float norm = 0.0;
      for (int i = 0; i < 4; i++) {
        float n = 1.0 - abs(snoise(p));
        n = n * n * weight;
        weight = clamp(n * 1.45, 0.25, 1.0);
        sum += n * amp;
        norm += amp;
        p = OCT_ROT * p * 2.12 + vec2(3.7, 15.2);
        amp *= 0.46;
      }
      return sum / norm;
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / u_resolution.xy;
      float aspect = u_resolution.x / max(u_resolution.y, 1.0);

      // Gentle time scale for calm, cinematic volumetric breathing
      float t = u_time * 0.032;

      // Soft aspect-balanced domain for nebula wisps (scaled gently for wide monitors)
      vec2 nebSt = (uv - 0.5) * vec2(mix(1.0, aspect, 0.78), 1.0);

      // Vertical scroll-linked depth drift
      vec2 parallaxFar = vec2(0.0, -u_scrollY * 0.055);
      vec2 parallaxMid = vec2(-u_scroll * 0.05, -u_scrollY * 0.135);

      // Diagonal cosmic shear so nebula flows organically across the viewport
      float shearAng = -0.32;
      float ca = cos(shearAng);
      float sa = sin(shearAng);
      mat2 shear = mat2(ca, -sa, sa, ca);

      // ---- Layer 1: Far deep nebula body ----
      vec2 pFar = shear * (nebSt * 0.95 + parallaxFar);
      vec2 qFar = vec2(
        fbm4(pFar + vec2(t * 0.65, -t * 0.28)),
        fbm4(pFar + vec2(5.2, 1.3) + vec2(-t * 0.36, t * 0.52))
      );

      // ---- Layer 2: Domain-warped mid nebula wisps ----
      vec2 pMid = shear * (nebSt * 1.24 + parallaxMid);
      vec2 rMid = vec2(
        fbm4(pMid + 1.55 * qFar + vec2(1.7, 9.2) + vec2(t * 0.48, -t * 0.34)),
        fbm4(pMid + 1.55 * qFar + vec2(8.3, 2.8) + vec2(-t * 0.32, t * 0.46))
      );

      float cloud = fbm5(pMid + 1.22 * rMid + vec2(t * 0.20, -t * 0.14));

      // ---- Sculpted dust lanes & diagonal sweep ----
      float band = sin(pFar.y * 1.65 + cloud * 2.4 + qFar.x * 1.15 - t * 0.55) * 0.5 + 0.5;
      float density = smoothstep(0.24, 0.88, mix(cloud, band * 0.78 + rMid.y * 0.22, 0.30));

      // Dark wispy cavities create real volumetric depth against the bright folds
      float dustLane = smoothstep(0.46, 0.86, fbm4(pMid * 1.45 - rMid * 0.85 + vec2(3.1, -6.4) + t * 0.12));

      // Subtle bright jade ridges & filaments threaded through the wisps
      vec2 pRidge = shear * (nebSt * 1.62 + parallaxMid * 1.15);
      float ridgeRaw = ridgedFbm(pRidge + 1.08 * rMid + vec2(-t * 0.22, t * 0.18));
      float filaments = pow(max(smoothstep(0.42, 0.94, ridgeRaw), 0.0001), 2.15) * smoothstep(0.22, 0.78, cloud);

      // Balanced porcelain-white palette with gentle, clearly visible mint, jade, and seafoam mist
      vec3 cPaper    = vec3(0.972, 0.988, 0.978); // #f8fcf9 crisp white base
      vec3 cAlabaster= vec3(0.918, 0.968, 0.940); // #eaf7f0 soft botanical wash
      vec3 cMintWash = vec3(0.816, 0.941, 0.867); // #d0f0dd airy mint body
      vec3 cEmerald  = vec3(0.600, 0.875, 0.722); // #99dfb8 soft emerald mist
      vec3 cJade     = vec3(0.502, 0.812, 0.651); // #80cfa6 gentle jade fold
      vec3 cTeal     = vec3(0.643, 0.871, 0.855); // #a4deda calm seafoam accent
      vec3 cPure     = vec3(0.996, 1.000, 0.998); // #fefffe sunlit highlight

      // Compose base & volumetric atmospheric washes
      vec3 col = mix(cPaper, cAlabaster, smoothstep(0.12, 0.74, cloud));
      col = mix(col, cMintWash, smoothstep(0.20, 0.86, density) * 0.70);

      // Emerald & seafoam cross-blending driven by orthogonal warp components
      float tealMask = smoothstep(0.26, 0.80, qFar.y * 0.62 + rMid.x * 0.46);
      vec3 gasTone = mix(cEmerald, cTeal, tealMask * 0.64);
      col = mix(col, gasTone, smoothstep(0.30, 0.90, density * (0.66 + 0.34 * qFar.x)) * 0.50);

      // Carve luminous white currents for soft depth
      col = mix(col, cPure, dustLane * 0.54 * (1.0 - filaments * 0.48));

      // Subtle jade crests inside denser folds
      float crestBase = smoothstep(0.48, 0.95, cloud * 0.58 + rMid.y * 0.46);
      float crest = crestBase * crestBase;
      col = mix(col, cJade, crest * 0.30);

      // Soft emerald/teal filaments threaded through the cloud body
      vec3 ridgeCol = mix(cJade, cTeal, smoothstep(0.34, 0.82, rMid.x));
      col = mix(col, ridgeCol, clamp(filaments * 0.36, 0.0, 0.46));

      // Crisp sunlit highlights at filament intersections
      float microPeak = pow(max(smoothstep(0.66, 0.99, filaments * 0.75 + crest * 0.42), 0.0001), 2.3);
      col = mix(col, cPure, microPeak * 0.48);

      // Calm breathing pocket behind centered hero copy while keeping wisps visible around it
      float heroPresence = 1.0 - smoothstep(0.12, 0.95, u_scroll);
      float centerDist = length((uv - vec2(0.50, 0.52)) * vec2(0.90, 1.18));
      float heroPocket = mix(0.38, 0.96, smoothstep(0.10, 0.86, centerDist));

      // Below hero: softly recede so white glass cards stay airy & crisp
      float scrollKeep = mix(0.60, 1.0, heroPresence);
      col = mix(cPure, col, scrollKeep * heroPocket);

      // Gentle cool-mint outer frame
      float edgeDist = length((uv - 0.5) * vec2(1.16, 1.22));
      float outerVig = smoothstep(0.56, 1.22, edgeDist) * 0.12;
      col = mix(col, cMintWash, outerVig);

      // Triangular dithering prevents subtle 8-bit banding across bright gradients
      float d1 = hash(gl_FragCoord.xy + fract(u_time * 0.37) * 19.3);
      float d2 = hash(gl_FragCoord.xy * 1.19 + vec2(37.1, 19.7));
      col += (d1 + d2 - 1.0) / 255.0;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `;

  function compileShader(type, source) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error("Nebula shader compile error:", gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  let program = null;
  let vertShader = null;
  let fragShader = null;
  let buffer = null;
  let uniforms = null;

  function initGL() {
    vertShader = compileShader(gl.VERTEX_SHADER, VERTEX_SOURCE);
    fragShader = compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SOURCE);
    if (!vertShader || !fragShader) return false;

    program = gl.createProgram();
    gl.attachShader(program, vertShader);
    gl.attachShader(program, fragShader);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error("Nebula shader link error:", gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      gl.deleteShader(vertShader);
      gl.deleteShader(fragShader);
      program = null;
      vertShader = null;
      fragShader = null;
      return false;
    }

    gl.useProgram(program);

    const vertices = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
    buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    uniforms = {
      resolution: gl.getUniformLocation(program, "u_resolution"),
      time: gl.getUniformLocation(program, "u_time"),
      scroll: gl.getUniformLocation(program, "u_scroll"),
      scrollY: gl.getUniformLocation(program, "u_scrollY"),
    };

    return true;
  }

  if (!initGL()) {
    canvas.classList.add("is-fallback");
    return;
  }

  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  // Smoothly interpolated interaction state
  let scrollTarget = computeScrollProgress();
  let scrollCurrent = scrollTarget;
  let scrollYTarget = computeScrollUnits();
  let scrollYCurrent = scrollYTarget;

  // Sizing & adaptive DPR scaling for smooth framerate on low-power GPUs
  const MIN_QUALITY = 0.62;
  const MAX_QUALITY = 1.0;
  let qualityScale = MAX_QUALITY;
  let frameTimeAvg = 16.6;
  let framesSinceScaleChange = 0;
  let width = 0;
  let height = 0;

  let rafId = 0;
  let lastTimestamp = 0;
  let elapsed = BASE_TIME;
  let contextLost = false;

  function resize() {
    const baseDpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const effectiveDpr = Math.max(0.6, baseDpr * qualityScale);
    const nextW = Math.max(1, Math.round(window.innerWidth * effectiveDpr));
    const nextH = Math.max(1, Math.round(window.innerHeight * effectiveDpr));
    if (nextW === width && nextH === height) return;
    width = nextW;
    height = nextH;
    canvas.width = width;
    canvas.height = height;
    gl.viewport(0, 0, width, height);
  }

  function renderFrame() {
    if (contextLost || !program || !uniforms) return;
    gl.uniform2f(uniforms.resolution, width, height);
    gl.uniform1f(uniforms.time, elapsed);
    gl.uniform1f(uniforms.scroll, scrollCurrent);
    gl.uniform1f(uniforms.scrollY, scrollYCurrent);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function adaptQuality(rawMs) {
    // Ignore huge pauses/tab switches or devtools breaks
    if (rawMs <= 0 || rawMs > 250) return;
    frameTimeAvg = frameTimeAvg * 0.92 + rawMs * 0.08;
    framesSinceScaleChange += 1;

    if (framesSinceScaleChange < 45) return;

    if (frameTimeAvg > 30 && qualityScale > MIN_QUALITY) {
      qualityScale = Math.max(MIN_QUALITY, +(qualityScale - 0.12).toFixed(2));
      framesSinceScaleChange = 0;
      resize();
    } else if (frameTimeAvg < 15.5 && qualityScale < MAX_QUALITY && framesSinceScaleChange > 180) {
      qualityScale = Math.min(MAX_QUALITY, +(qualityScale + 0.08).toFixed(2));
      framesSinceScaleChange = 0;
      resize();
    }
  }

  function onScroll() {
    scrollTarget = computeScrollProgress();
    scrollYTarget = computeScrollUnits();
    if (reducedMotionQuery.matches) {
      scrollCurrent = scrollTarget;
      scrollYCurrent = scrollYTarget;
      renderFrame();
    }
  }

  function onResize() {
    scrollTarget = computeScrollProgress();
    scrollYTarget = computeScrollUnits();
    if (!contextLost) {
      resize();
      renderFrame();
    }
  }

  function tick(timestamp) {
    rafId = 0;
    if (document.hidden || contextLost || reducedMotionQuery.matches) return;

    let dt = 0.016;
    if (lastTimestamp) {
      const rawMs = timestamp - lastTimestamp;
      adaptQuality(rawMs);
      dt = Math.min(rawMs / 1000, 0.05);
      elapsed += dt;
    }
    lastTimestamp = timestamp;

    // Frame-rate independent smooth damping for scroll parallax
    const scrollEase = 1 - Math.exp(-dt * 7.5);

    scrollCurrent += (scrollTarget - scrollCurrent) * scrollEase;
    scrollYCurrent += (scrollYTarget - scrollYCurrent) * scrollEase;

    renderFrame();
    rafId = requestAnimationFrame(tick);
  }

  function start() {
    if (rafId || document.hidden || contextLost || reducedMotionQuery.matches) return;
    lastTimestamp = 0;
    rafId = requestAnimationFrame(tick);
  }

  function stop() {
    if (!rafId) return;
    cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function onVisibilityChange() {
    if (document.hidden) {
      stop();
    } else {
      start();
    }
  }

  function onReducedMotionChange() {
    if (reducedMotionQuery.matches) {
      stop();
      scrollCurrent = scrollTarget;
      scrollYCurrent = scrollYTarget;
      renderFrame();
    } else {
      start();
    }
  }

  function onContextLost(event) {
    event.preventDefault();
    contextLost = true;
    stop();
    canvas.classList.add("is-fallback");
  }

  function onContextRestored() {
    contextLost = false;
    if (initGL()) {
      canvas.classList.remove("is-fallback");
      width = 0;
      height = 0;
      resize();
      renderFrame();
      if (!reducedMotionQuery.matches) start();
    }
  }

  function disposeGL() {
    if (buffer) {
      gl.deleteBuffer(buffer);
      buffer = null;
    }
    if (program) {
      gl.deleteProgram(program);
      program = null;
    }
    if (vertShader) {
      gl.deleteShader(vertShader);
      vertShader = null;
    }
    if (fragShader) {
      gl.deleteShader(fragShader);
      fragShader = null;
    }
    uniforms = null;
  }

  function cleanup() {
    stop();
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("resize", onResize);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    canvas.removeEventListener("webglcontextlost", onContextLost);
    canvas.removeEventListener("webglcontextrestored", onContextRestored);
    if (typeof reducedMotionQuery.removeEventListener === "function") {
      reducedMotionQuery.removeEventListener("change", onReducedMotionChange);
    }
    disposeGL();
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onResize, { passive: true });
  document.addEventListener("visibilitychange", onVisibilityChange);
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);
  window.addEventListener("pagehide", cleanup, { once: true });

  if (typeof reducedMotionQuery.addEventListener === "function") {
    reducedMotionQuery.addEventListener("change", onReducedMotionChange);
  }

  resize();
  renderFrame();
  if (!reducedMotionQuery.matches) {
    start();
  }
})();
