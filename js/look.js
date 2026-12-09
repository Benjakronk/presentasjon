/* =========================================================================
 * look.js – bildestil for «Filmens virkemidler» (FilmLook)
 *
 * Eier materialmodellen (mykt toon-gradientkart), tonekurven «Film»,
 * kontur (invertert skall), kontaktskygger, skyggeoppsett og kvalitetsnivåer.
 * Kontrakt: ART.md §6.2. Klassisk skript, ingen avhengigheter ved lasting –
 * Three.js sendes inn som T i FilmLook.create(T, opts).
 *
 * Ærlig lys (ART §1): ingenting her legger til lys. Gradientkartet er 0 der
 * lyset ikke treffer (dotNL ≤ 0), konturen er nesten svart og uopplyst, og
 * det finnes ingen selvlysende hud-triks. Eneste kantlys er et smalt, fresnel-
 * vektet bidrag fra lyset motoren merker som baklys (setFigureLight) – det
 * finnes bare når baklyset er på (AD runde 1 pkt. 3). Figurenes ambientlys
 * dempes i svært mørke oppsett, og konturen blir svart, så silhuetter blir
 * helt mørke (pkt. 7).
 * ========================================================================= */
(function () {
  'use strict';

  var VERSION = 1;
  var LEVELS = ['low', 'medium', 'high'];
  var LAYERS = { WORLD: 0, HELPERS: 1, HIDDEN_ACTOR: 2, CAMERA_ONLY: 3 };

  /* ---------------------------------------------------------------------
   * Kurver (ett sted – brukes både i JS-tabeller og i GLSL)
   * --------------------------------------------------------------------- */

  /* Gradientkartet: lysmengde som funksjon av dotNL (0 = streiflys, 1 = rett på).
     Kontrollpunkter etter ART §5.1, justert mot testkula: slak skyggesone,
     myk terminator, slak lyssone. Monoton kubisk Hermite gir runde overganger. */
  var GRAD_PTS = [[0.0, 0.0], [0.30, 0.10], [0.52, 0.62], [1.0, 1.0]];
  var GRAD_N = 64;

  function monoHermite(pts) {
    // Fritsch–Carlson: monoton, ingen oversving
    var n = pts.length, d = [], m = [], i;
    for (i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
    m.push(d[0]);
    for (i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
    m.push(d[n - 2]);
    for (i = 0; i < n - 1; i++) {
      if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
      var a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
      if (s > 9) { var t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
    }
    return function (x) {
      if (x <= pts[0][0]) return pts[0][1];
      if (x >= pts[n - 1][0]) return pts[n - 1][1];
      var k = 0;
      while (k < n - 2 && x > pts[k + 1][0]) k++;
      var h = pts[k + 1][0] - pts[k][0], u = (x - pts[k][0]) / h, u2 = u * u, u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * pts[k][1] + (u3 - 2 * u2 + u) * h * m[k] +
             (-2 * u3 + 3 * u2) * pts[k + 1][1] + (u3 - u2) * h * m[k + 1];
    };
  }
  var gradCurve = monoHermite(GRAD_PTS);
  /* Hud (AD r2 pkt. 4): ren rampe med tre trinn (skygge / halvtone / lys) og myke overganger, slik at
     sma ujevnheter i normalene ikke blir flekker. */
  var SKIN_PTS = [[0.0, 0.0], [0.12, 0.1], [0.28, 0.2], [0.5, 0.62], [0.72, 0.88], [1.0, 1.0]];
  var skinCurve = monoHermite(SKIN_PTS);

  /* Tonekurven «Film»: lineær til 0,55, eksponentiell skulder mot 1,0
     (C1-kontinuerlig i 0,55; 0,9998 ved 4,0). Ingen tå. */
  var TONE_KNEE = 0.55;
  function toneShoulder(x) {
    if (x <= TONE_KNEE) return x;
    var w = 1 - TONE_KNEE;
    return TONE_KNEE + w * (1 - Math.exp(-(x - TONE_KNEE) / w));
  }

  /* Felles GLSL for kurven. Prefiks film* for å unngå navnekollisjoner. */
  /* Vaktet med #ifndef: three legger tonemapping-chunken inn i ALLE shadere (også
     ShaderMaterial) når renderer.toneMapping er satt, så filmGrade og
     CustomToneMapping kan havne i samme program. */
  var CURVE_GLSL = [
    '#ifndef FILM_CURVE',
    '#define FILM_CURVE',
    'float filmShoulder( float x ) {',
    '  return x <= 0.55 ? x : 0.55 + 0.45 * ( 1.0 - exp( - ( x - 0.55 ) / 0.45 ) );',
    '}',
    'vec3 filmCurve( vec3 c ) {',
    '  c = max( c, vec3( 0.0 ) );',
    '  vec3 p = vec3( filmShoulder( c.r ), filmShoulder( c.g ), filmShoulder( c.b ) );',
    '  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );',
    '  vec3 q = c * ( filmShoulder( l ) / max( l, 1e-5 ) );',
    '  return clamp( mix( p, q, 0.3 ), 0.0, 1.0 );',
    '}',
    '#endif'
  ].join('\n');

  /* Etterbehandlingsbiten (integratoren setter den inn i DOF-shaderen). */
  var GRADE_GLSL = [
    '/* FilmLook: tonekurve «Film» + vignett + sRGB */',
    'uniform float uVignette;',
    CURVE_GLSL,
    'vec3 filmSRGB( vec3 c ) {',
    '  return mix( pow( c, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), c * 12.92, vec3( lessThanEqual( c, vec3( 0.0031308 ) ) ) );',
    '}',
    'vec3 filmGrade( vec3 lineaer, vec2 uv ) {',
    '  vec3 c = filmCurve( lineaer );',
    '  float d = length( ( uv - 0.5 ) * vec2( 1.0, 0.8 ) ) * 1.5617;',
    '  c *= 1.0 - uVignette * smoothstep( 0.35, 1.0, d );',
    '  return filmSRGB( c );',
    '}'
  ].join('\n');

  /* ---------------------------------------------------------------------
   * Globale shader-tilpasninger (én gang, idempotent)
   * --------------------------------------------------------------------- */
  var MARK = '/*FilmLook*/';
  function patchChunks(T) {
    var S = T.ShaderChunk, ok = true;
    S_CHUNK = S;
    // 1. CustomToneMapping = «Film»
    var tm = S.tonemapping_pars_fragment;
    if (tm.indexOf(MARK) < 0) {
      var re = /vec3 CustomToneMapping\( vec3 color \) \{[^}]*\}/;
      if (re.test(tm)) {
        S.tonemapping_pars_fragment = tm.replace(re, MARK + '\n' + CURVE_GLSL +
          '\nvec3 CustomToneMapping( vec3 color ) { return filmCurve( toneMappingExposure * color ); }');
      } else ok = false;
    }
    // 2. Gradientkart som funksjon av dotNL (0–1) i stedet for halv-Lambert.
    //    Baksiden (dotNL ≤ 0) får alltid 0 – ellers ville baklys lyse opp fronten.
    if (S.gradientmap_pars_fragment.indexOf(MARK) < 0) {
      S.gradientmap_pars_fragment = [
        MARK,
        '#ifdef USE_GRADIENTMAP',
        '  uniform sampler2D gradientMap;',
        '#endif',
        'vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {',
        '  float dotNL = clamp( dot( normal, lightDirection ), 0.0, 1.0 );',
        '  #ifdef USE_GRADIENTMAP',
        '    float g = texture2D( gradientMap, vec2( ' + (0.5 / GRAD_N).toFixed(8) + ' + dotNL * ' + ((GRAD_N - 1) / GRAD_N).toFixed(8) + ', 0.5 ) ).r;',
        '  #else',
        '    float g = dotNL;',
        '  #endif',
        '  #ifdef FILM_SKIN',
        '    return vec3( g ) * mix( vec3( 1.0, 0.88, 0.80 ), vec3( 1.0 ), smoothstep( 0.04, 0.65, g ) );',
        '  #else',
        '    return vec3( g );',
        '  #endif',
        '}'
      ].join('\n');
    }
    // 3. PCFSoft: shadowRadius skalerer filterrutenettet (1 = vanlig PCFSoft).
    //    Gir lesbar forskjell mellom hardt og mykt lys også i «høy».
    var sm = S.shadowmap_pars_fragment;
    if (sm.indexOf(MARK) < 0) {
      var key = '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )';
      var at = sm.indexOf(key);
      if (at >= 0) {
        var head = sm.slice(0, at), tail = sm.slice(at);
        var a1 = 'vec2 texelSize = vec2( 1.0 ) / shadowMapSize;';
        var a2 = 'vec2 f = fract( uv * shadowMapSize + 0.5 );';
        if (tail.indexOf(a1) >= 0 && tail.indexOf(a2) >= 0) {
          tail = tail.replace(a1, 'vec2 filmVS = shadowMapSize / max( shadowRadius, 1.0 ); vec2 texelSize = vec2( 1.0 ) / filmVS;')
                     .replace(a2, 'vec2 f = fract( uv * filmVS + 0.5 );');
          S.shadowmap_pars_fragment = MARK + '\n' + head + tail;
        } else ok = false;
      } else ok = false;
    }
    // 4. PCF (middels/lav): 5 oppslag i stedet for 17 – med maskinvaresammenligning (bilineær) er kanten
    //    fortsatt jevn, og skyggeoppslaget koster en tredjedel i programvare-WebGL (AD r1 pkt. 9).
    var sm2 = S.shadowmap_pars_fragment;
    if (sm2.indexOf('/*FilmPCF5*/') < 0) {
      var k2 = '#if defined( SHADOWMAP_TYPE_PCF )', p0 = sm2.indexOf(k2);
      var b0 = p0 >= 0 ? sm2.indexOf('shadow = (', p0) : -1, e0 = b0 >= 0 ? sm2.indexOf('* ( 1.0 / 17.0 );', b0) : -1;
      if (e0 > b0 && b0 > p0) {
        // oppslagene roteres per piksel (fast mønster fra gl_FragCoord – deterministisk), så en myk kant
        // blir en jevn, fin gradient i stedet for trapper når maskinvaren ikke filtrerer sammenligningen
        S.shadowmap_pars_fragment = sm2.slice(0, b0) +
          '/*FilmPCF5*/ float fA = 6.2831853 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );\n' +
          '  vec2 fR = vec2( cos( fA ), sin( fA ) ) * texelSize * shadowRadius; vec2 fQ = vec2( - fR.y, fR.x );\n' +
          '  shadow = ( texture2DCompare( shadowMap, shadowCoord.xy + fR * 0.3, shadowCoord.z ) +\n' +
          '  texture2DCompare( shadowMap, shadowCoord.xy + fR, shadowCoord.z ) +\n' +
          '  texture2DCompare( shadowMap, shadowCoord.xy - fR, shadowCoord.z ) +\n' +
          '  texture2DCompare( shadowMap, shadowCoord.xy + fQ * 0.7, shadowCoord.z ) +\n' +
          '  texture2DCompare( shadowMap, shadowCoord.xy - fQ * 0.7, shadowCoord.z ) ) * 0.2;' +
          sm2.slice(e0 + '* ( 1.0 / 17.0 );'.length);
      } else ok = false;
    }
    if (!ok) { try { console.warn('[FilmLook] ukjent Three-versjon: noen shader-tilpasninger ble hoppet over'); } catch (e) { /* */ } }
  }

  /* Figurmaterialer (hud, tøy, hår): baklysets kant + demping av ambientlys i mørke oppsett.
     uFilmRimPos = baklysets posisjon (verden), uFilmRimCol = farge × styrke (0 når baklyset er av).
     Kanten: fresnel (1 − N·V) × N·L mot baklyset → smal, lys kant på hårets og skuldrenes kontur. */
  var FIG_DECL = [
    'uniform vec3 uFilmRimPos;',
    'uniform vec3 uFilmRimCol;',
    'uniform float uFilmAmbK;',
    'uniform float uFilmEyeMin;'
  ].join('\n');
  var FIG_CODE = [
    '#ifdef FILM_FIG',
    '{',
    '  reflectedLight.indirectDiffuse *= uFilmAmbK;',
    '  #ifdef FILM_SKIN',
    // kald himmel dempes pa hud: skyggesiden blir varm, ikke gra (AD r2 pkt. 4)
    '  { float fA = dot( reflectedLight.indirectDiffuse, vec3( 0.2126, 0.7152, 0.0722 ) );',
    '    reflectedLight.indirectDiffuse = mix( reflectedLight.indirectDiffuse, fA * vec3( 1.12, 0.96, 0.84 ), 0.75 ) * 0.85; }',
    '  #endif',
    '  vec3 fL = ( viewMatrix * vec4( uFilmRimPos, 1.0 ) ).xyz + vViewPosition;',
    '  fL = normalize( fL );',
    '  vec3 fV = normalize( vViewPosition );',
    '  float fNV = clamp( dot( normal, fV ), 0.0, 1.0 );',
    '  float fNL = dot( normal, fL );',
    // smal kant (AD r2 pkt. 15): hoy eksponent, lampens farge blandet med materialfargen
    '  float fRim = pow( smoothstep( 0.55, 1.0, 1.0 - fNV ), 2.2 ) * smoothstep( 0.0, 0.35, fNL );',
    '  reflectedLight.directDiffuse += uFilmRimCol * fRim * mix( diffuseColor.rgb, vec3( 0.75 ), FILM_RIM_MIX );',
    '}',
    '#endif'
  ].join('\n');
  function figCompile(shader) {
    var u = this.userData.filmFigU;
    shader.uniforms.uFilmRimPos = u.pos; shader.uniforms.uFilmRimCol = u.col; shader.uniforms.uFilmAmbK = u.amb; shader.uniforms.uFilmEyeMin = u.eyeMin;
    if (u.grad) shader.uniforms.uFilmGrad = u.grad;
    var fs = shader.fragmentShader;
    fs = FIG_DECL + '\n' + (u.grad ? 'uniform sampler2D uFilmGrad;\n' : '') + fs;
    if (u.grad) {
      // øyne (Phong): samme lysfall som huden (gradientkartet), så øyehvitene ikke lyser på skyggesiden
      var ch = S_CHUNK.lights_phong_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;',
        'vec3 irradiance = texture2D( uFilmGrad, vec2( ' + (0.5 / GRAD_N).toFixed(8) + ' + dotNL * ' + ((GRAD_N - 1) / GRAD_N).toFixed(8) + ', 0.5 ) ).r * directLight.color;');
      fs = fs.replace('#include <lights_phong_pars_fragment>', ch);
      // øyet ligger i en hule: litt mindre himmellys enn huden rundt
      fs = fs.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= uFilmAmbK * 0.7;');
      // oyehviten holdes lys i alle opplyste oppsett (AD r2 pkt. 5): minst uFilmEyeMin x albedo, 0 i silhuett/low-key
      fs = fs.replace('#include <opaque_fragment>', 'outgoingLight = max( outgoingLight, diffuseColor.rgb * uFilmEyeMin );\n#include <opaque_fragment>');
    } else {
      fs = fs.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + FIG_CODE);
    }
    shader.fragmentShader = fs;
  }
  function figKey() { return this.userData.filmFigU.grad ? 'filmEye1' : 'filmFig1'; }
  var S_CHUNK = null;

  /* ---------------------------------------------------------------------
   * Kvalitetstabell (ART §5.6)
   * --------------------------------------------------------------------- */
  var QUAL = {
    high:   { pr: 2,    msaa: 4, shadows: true,  soft: true,  sun: 2048, key: 2048, post: true, vignette: 0.12, toon: true,  outlineK: 1.0,  detail: 1 },
    medium: { pr: 1.25, msaa: 2, shadows: true,  soft: false, sun: 1024, key: 1024, post: true, vignette: 0,    toon: true,  outlineK: 1.0,  detail: 1 },
    // lav: ingen solskygge (kontaktskygger ute), men skyggekart for studioets key-lys (512 px, hard PCF)
    // når motoren melder at studioskygge trengs (setKeyShadowActive) – ellers viser «Hardt lys» ingenting
    low:    { pr: 1,    msaa: 0, shadows: true,  keyOnly: true, soft: false, sun: 0, key: 512, post: false, vignette: 0, toon: false, outlineK: 1.15, detail: 0.5 }
  };
  function normLevel(q) {
    if (q === 'hoy' || q === 'høy') return 'high';
    if (q === 'middels') return 'medium';
    if (q === 'lav') return 'low';
    return QUAL[q] ? q : 'high';
  }

  var ROLES = { clay: 1, skin: 1, cloth: 1, hair: 1, ground: 1, glossy: 1, emissive: 1, unlit: 1, helper: 1 };
  var OUTLINE_K = 0.28;                       // eierfarge × 0,28 (i sRGB)
  var OUTLINE_K_LIN = Math.pow(OUTLINE_K, 2.2); // samme mørkning for lineære vertexfarger

  /* =====================================================================
   * Look-instansen
   * ===================================================================== */
  function Look(T, opts) {
    opts = opts || {};
    patchChunks(T);
    this.T = T;
    this.quality = normLevel(opts.quality);
    this.detail = QUAL[this.quality].detail;
    this._q = QUAL[this.quality];
    this._geos = [];
    this._mats = [];
    this._texs = [];
    this._cache = {};
    this._toon = [];           // materialer med gradientkart (byttes toon ↔ lambert)
    this._outCache = {};
    this._blobs = [];          // { mesh, mat, base, fade }
    this._blobMats = {};
    this._blobK = 1;
    this._lights = [];         // { light, kind }
    this._gradeU = [];
    this._renderer = null;
    this._disposed = false;
    // delte biter
    this._vp = new T.Vector4();
    this._uVpH = { value: 900 };
    this._uOutK = { value: this._q.outlineK };
    this._uOutL = { value: 1 };              // konturens lyshet: 0 (svart) i mørke oppsett
    this._figU = { pos: { value: new T.Vector3(0, 10, -10) }, col: { value: new T.Color(0, 0, 0) }, amb: { value: 1 }, eyeMin: { value: 0.6 }, grad: null };
    this._eyeU = null;
    this._keyActive = true;
    this._toonMap = this._makeGrad(function (x) { return gradCurve(x); });
    this._lamMap = this._makeGrad(function (x) { return x; });
    this._skinMap = this._makeGrad(function (x) { return skinCurve(x); });
    this._depthMats = {};
    this._eyeU = { pos: this._figU.pos, col: this._figU.col, amb: this._figU.amb, eyeMin: this._figU.eyeMin, grad: { value: this._q.toon ? this._toonMap : this._lamMap } };
    this._blobGeo = null;
    this._blobTex = null;
    this._glowTex = null;
    var self = this;
    // én delt funksjon (ingen closure per mesh eller per bilde)
    this._outlineBefore = function (renderer) {
      renderer.getCurrentViewport(self._vp);
      if (self._vp.w > 0) self._uVpH.value = self._vp.w;
    };
  }
  var LP = Look.prototype;

  LP._makeGrad = function (fn) {
    var T = this.T, data = new Uint8Array(GRAD_N);
    for (var i = 0; i < GRAD_N; i++) data[i] = Math.round(Math.max(0, Math.min(1, fn(i / (GRAD_N - 1)))) * 255);
    var tex = new T.DataTexture(data, GRAD_N, 1, T.RedFormat, T.UnsignedByteType);
    tex.magFilter = T.LinearFilter; tex.minFilter = T.LinearFilter;
    tex.wrapS = T.ClampToEdgeWrapping; tex.wrapT = T.ClampToEdgeWrapping;
    tex.generateMipmaps = false;
    tex.colorSpace = T.NoColorSpace;
    tex.needsUpdate = true;
    this._texs.push(tex);
    return tex;
  };

  /* ---------------- Materialer ---------------- */
  function hexOf(T, c) {
    if (c == null) return 'ffffff';
    if (typeof c === 'number') return ('000000' + (c >>> 0).toString(16)).slice(-6);
    if (c && c.isColor) return c.getHexString();
    return String(c).toLowerCase();
  }
  function sideOf(T, s) { return s === 'back' ? T.BackSide : (s === 'double' ? T.DoubleSide : T.FrontSide); }

  LP.mat = function (role, color, opts) {
    var T = this.T;
    opts = opts || {};
    if (!ROLES[role]) {
      try { console.warn('[FilmLook] ukjent materialrolle «' + role + '» – bruker clay'); } catch (e) { /* */ }
      role = 'clay';
    }
    var vc = !!opts.vertexColors;
    var col = vc ? '#ffffff' : (color == null ? '#ffffff' : color);
    var op = opts.opacity == null ? 1 : +opts.opacity;
    var transparent = !!opts.transparent || op < 1;
    var depthWrite = opts.depthWrite == null ? true : !!opts.depthWrite;
    var side = opts.side || 'front';
    var fog = opts.fog == null ? (role !== 'helper') : !!opts.fog;
    var blending = opts.blending === 'additive' ? 'additive' : 'normal';
    var emi = opts.emissive == null ? null : opts.emissive;
    // Uten oppgitt styrke brukes 1 (som i Three): emissive-fargen er svart som standard,
    // så det lyser ikke – men motoren kan sette .emissive senere (studioveggen) og få effekt.
    var emiI = opts.emissiveIntensity == null ? 1 : +opts.emissiveIntensity;
    var key = null;
    if (!opts.own) {
      key = [role, hexOf(T, col), vc ? 1 : 0, opts.map ? opts.map.uuid : '-', emi == null ? '-' : hexOf(T, emi), emiI,
        transparent ? 1 : 0, op, depthWrite ? 1 : 0, side, fog ? 1 : 0, blending, opts.eye ? 1 : 0].join('|');
      if (this._cache[key]) return this._cache[key];
    }
    var m;
    try {
      m = this._newMat(role, col, vc, opts.map || null, emi, emiI);
    } catch (e) {
      try { console.warn('[FilmLook] materialet kunne ikke lages (' + (e && e.message) + ') – bruker clay'); } catch (e2) { /* */ }
      m = this._newMat('clay', '#ffffff', vc, null, null, 0);
    }
    m.opacity = op;
    m.transparent = transparent;
    m.depthWrite = depthWrite;
    m.side = sideOf(T, side);
    m.fog = fog;
    if (blending === 'additive') m.blending = T.AdditiveBlending;
    m.userData.filmRole = role;
    // figurroller (hud, tøy, hår): baklysets kant og ambientdemping; øyne: hudens lysfall
    if (opts.eye && m.isMeshPhongMaterial) {
      m.userData.filmFigU = this._eyeU;
      m.onBeforeCompile = figCompile; m.customProgramCacheKey = figKey;
    } else if ((role === 'skin' || role === 'cloth' || role === 'hair') && m.isMeshToonMaterial) {
      m.userData.filmFigU = this._figU;
      m.defines = m.defines || {};
      m.defines.FILM_FIG = '';
      m.defines.FILM_RIM_MIX = role === 'hair' ? '0.62' : '0.22';
      m.onBeforeCompile = figCompile; m.customProgramCacheKey = figKey;
    }
    this._mats.push(m);
    if (key) this._cache[key] = m;
    return m;
  };

  LP._newMat = function (role, col, vc, map, emi, emiI) {
    var T = this.T, m;
    if (role === 'unlit' || role === 'helper') {
      m = new T.MeshBasicMaterial({ color: col, vertexColors: vc, map: map });
      if (role === 'helper') m.toneMapped = false;
      return m;
    }
    if (role === 'glossy') {
      // Phong i alle nivåer: ekte glanslys i øyne og keramikk er billig og ærlig
      m = new T.MeshPhongMaterial({ color: col, vertexColors: vc, map: map, shininess: 60, specular: 0x444444 });
    } else {
      m = new T.MeshToonMaterial({ color: col, vertexColors: vc, map: map,
        gradientMap: this._q.toon ? (role === 'skin' ? this._skinMap : this._toonMap) : null });   // lav: ren Lambert-kurve uten teksturoppslag per lys
      if (role === 'skin') { m.defines = { FILM_SKIN: '' }; m.userData.filmSkinMap = true; }
      this._toon.push(m);
    }
    if (emi != null) m.emissive.set(emi);
    else if (role === 'emissive') m.emissive.set(col);
    m.emissiveIntensity = emiI;
    return m;
  };

  /* Toner materialer og konturene/kontaktskyggene som følger dem. */
  LP.setOpacity = function (mats, op) {
    if (!mats) return;
    if (!Array.isArray(mats)) mats = [mats];
    op = Math.max(0, Math.min(1, +op || 0));
    for (var i = 0; i < mats.length; i++) {
      var m = mats[i];
      if (!m) continue;
      setOp(m, op);
      var ud = m.userData;
      if (ud.filmOutlines) {
        // konturen forsvinner raskere enn eieren, ellers ses skallet gjennom en halvgjennomsiktig figur
        var oo = op * op * op;
        for (var k = 0; k < ud.filmOutlines.length; k++) setOp(ud.filmOutlines[k], oo);
      }
      if (ud.filmBlobs) {
        for (var b = 0; b < ud.filmBlobs.length; b++) { ud.filmBlobs[b].fade = op; this._applyBlob(ud.filmBlobs[b]); }
      }
    }
  };
  function setOp(m, op) {
    var tr = op < 0.995;
    m.opacity = op;
    // Three r170 bygger OPAQUE (alfa = 1) inn i programmet ut fra .transparent, og
    // oppdager ikke at flagget endres. needsUpdate bare når flagget faktisk snur
    // (programmet for begge varianter caches, så det kompileres bare første gang).
    if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; }
    m.depthWrite = op > 0.5;
  }

  /* ---------------- Geometri og mesh ---------------- */
  LP.geo = function (g) {
    if (g && this._geos.indexOf(g) < 0) this._geos.push(g);
    return g;
  };
  LP._forget = function (g) {
    var i = this._geos.indexOf(g);
    if (i >= 0) this._geos.splice(i, 1);
  };

  LP.mesh = function (geo, mat, parent, x, y, z, opts) {
    var m = new this.T.Mesh(geo, mat);
    opts = opts || {};
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = opts.cast !== false;
    m.receiveShadow = opts.receive !== false;
    if (opts.layer != null) m.layers.set(opts.layer);
    if (parent) parent.add(m);
    return m;
  };

  /* Slår sammen deler til én BufferGeometry med vertexfarger (lineære).
     parts: [{ geo, color, matrix, shade }]. Inn-geometriene kastes. */
  LP.merge = function (parts) {
    var T = this.T;
    var nv = 0, ni = 0, allUv = true, i, p, g;
    var list = [];
    for (i = 0; i < parts.length; i++) {
      p = parts[i];
      if (!p || !p.geo || !p.geo.attributes || !p.geo.attributes.position) continue;
      g = p.geo;
      if (!g.attributes.normal) g.computeVertexNormals();
      var cnt = g.attributes.position.count;
      list.push(p);
      nv += cnt;
      ni += g.index ? g.index.count : cnt;
      if (!g.attributes.uv) allUv = false;
    }
    var pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3);
    var uv = allUv ? new Float32Array(nv * 2) : null;
    var idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    var v = new T.Vector3(), n = new T.Vector3(), c = new T.Color(), nm = new T.Matrix3();
    var vo = 0, io = 0;
    for (i = 0; i < list.length; i++) {
      p = list[i]; g = p.geo;
      var P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color;
      var M = p.matrix || null, flip = false;
      if (M) { nm.getNormalMatrix(M); flip = M.determinant() < 0; }
      c.set(p.color == null ? '#ffffff' : p.color);
      var sh = p.shade == null ? 1 : +p.shade;
      var cr = c.r * sh, cg = c.g * sh, cb = c.b * sh;
      for (var j = 0; j < P.count; j++) {
        v.fromBufferAttribute(P, j); n.fromBufferAttribute(N, j);
        if (M) { v.applyMatrix4(M); n.applyMatrix3(nm).normalize(); }
        var o = (vo + j) * 3;
        pos[o] = v.x; pos[o + 1] = v.y; pos[o + 2] = v.z;
        nor[o] = n.x; nor[o + 1] = n.y; nor[o + 2] = n.z;
        if (C) { col[o] = cr * C.getX(j); col[o + 1] = cg * C.getY(j); col[o + 2] = cb * C.getZ(j); }
        else { col[o] = cr; col[o + 1] = cg; col[o + 2] = cb; }
        if (uv) { uv[(vo + j) * 2] = U.getX(j); uv[(vo + j) * 2 + 1] = U.getY(j); }
      }
      var I = g.index, tc = I ? I.count : P.count;
      for (var t = 0; t < tc; t += 3) {
        var a = I ? I.getX(t) : t, b = I ? I.getX(t + 1) : t + 1, d = I ? I.getX(t + 2) : t + 2;
        idx[io++] = vo + a;
        if (flip) { idx[io++] = vo + d; idx[io++] = vo + b; }
        else { idx[io++] = vo + b; idx[io++] = vo + d; }
      }
      vo += P.count;
    }
    var out = new T.BufferGeometry();
    out.setAttribute('position', new T.BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.BufferAttribute(nor, 3));
    out.setAttribute('color', new T.BufferAttribute(col, 3));
    if (uv) out.setAttribute('uv', new T.BufferAttribute(uv, 2));
    out.setIndex(new T.BufferAttribute(idx, 1));
    out.computeBoundingSphere();
    for (i = 0; i < list.length; i++) { this._forget(list[i].geo); list[i].geo.dispose(); }
    return this.geo(out);
  };

  /* Avrundet boks med glatte normaler: punkter på et rutenett skyves ut fra
     en indre boks med radius r. seg = segmenter per kvart avrunding. */
  LP.rounded = function (w, h, d, r, seg) {
    var T = this.T;
    var hx = w / 2, hy = h / 2, hz = d / 2;
    r = Math.max(0, Math.min(r == null ? 0.05 : r, hx, hy, hz));
    seg = Math.max(1, Math.round(seg == null ? 4 : seg));
    var ix = hx - r, iy = hy - r, iz = hz - r;
    function axis(hh, ii) {
      var a = [], k;
      for (k = 0; k <= seg; k++) a.push(-ii - r * Math.cos(k * Math.PI / 2 / seg));
      for (k = 0; k <= seg; k++) a.push(ii + r * Math.sin(k * Math.PI / 2 / seg));
      // fjern doble verdier (når den flate delen er 0)
      var o = [a[0]];
      for (k = 1; k < a.length; k++) if (a[k] - o[o.length - 1] > 1e-7) o.push(a[k]);
      o[0] = -hh; o[o.length - 1] = hh;
      return o;
    }
    var ax = [axis(hx, ix), axis(hy, iy), axis(hz, iz)];
    var inner = [ix, iy, iz], half = [hx, hy, hz];
    var pos = [], nor = [], uvs = [], idx = [];
    var p = [0, 0, 0], q = [0, 0, 0];
    // flate: w = akse vinkelrett, s = fortegn, u/v = de to andre aksene
    var faces = [[0, 1, 2, 1], [0, 1, 2, -1], [1, 2, 0, 1], [1, 2, 0, -1], [2, 0, 1, 1], [2, 0, 1, -1]];
    for (var f = 0; f < 6; f++) {
      var ua = faces[f][0], va = faces[f][1], wa = faces[f][2], sg = faces[f][3];
      var U = ax[ua], V = ax[va], base = pos.length / 3;
      for (var j = 0; j < V.length; j++) {
        for (var i = 0; i < U.length; i++) {
          p[ua] = U[i]; p[va] = V[j]; p[wa] = sg * half[wa];
          var nx = 0, ny = 0, nz = 0;
          for (var k = 0; k < 3; k++) q[k] = Math.max(-inner[k], Math.min(inner[k], p[k]));
          nx = p[0] - q[0]; ny = p[1] - q[1]; nz = p[2] - q[2];
          var l = Math.sqrt(nx * nx + ny * ny + nz * nz);
          if (l < 1e-9) { nx = 0; ny = 0; nz = 0; if (wa === 0) nx = sg; else if (wa === 1) ny = sg; else nz = sg; l = 1; r = r || 0; }
          nx /= l; ny /= l; nz /= l;
          pos.push(q[0] + nx * r, q[1] + ny * r, q[2] + nz * r);
          nor.push(nx, ny, nz);
          uvs.push((U[i] + half[ua]) / (2 * half[ua]), (V[j] + half[va]) / (2 * half[va]));
        }
      }
      // vinding: (u × v) skal peke langs flatenormalen
      var cross = ((ua + 1) % 3 === va) ? 1 : -1;
      var ccw = cross * sg > 0;
      var nu = U.length;
      for (var jj = 0; jj < V.length - 1; jj++) {
        for (var ii = 0; ii < nu - 1; ii++) {
          var a = base + jj * nu + ii, b = a + 1, c = a + nu, e = c + 1;
          if (ccw) idx.push(a, b, e, a, e, c);
          else idx.push(a, e, b, a, c, e);
        }
      }
    }
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return this.geo(g);
  };

  /* Kapsel langs Y, sentrert. Samme betydning som THREE.CapsuleGeometry:
     len = lengden på den rette midtdelen; total høyde = len + 2r. */
  LP.capsule = function (r, len, radial, cap) {
    var T = this.T;
    var g = new T.CapsuleGeometry(r, Math.max(0, len || 0), Math.max(1, Math.round(cap == null ? 4 : cap)),
      Math.max(3, Math.round(radial == null ? 12 : radial)));
    return this.geo(g);
  };

  /* ---------------- Kontur ---------------- */
  function outlineCompile(shader) {
    var ud = this.userData;
    shader.uniforms.uFilmPx = ud.uPx;
    shader.uniforms.uFilmMax = ud.uMax;
    shader.uniforms.uFilmK = ud.uK;
    shader.uniforms.uFilmVpH = ud.uVpH;
    shader.uniforms.uFilmOutL = ud.uOutL;
    // kontur (AD r2 pkt. 11): morkere og mindre mettet enn grunnfargen, ganget med scenens lysniva (0 = svart)
    shader.fragmentShader = 'uniform float uFilmOutL;\n' + shader.fragmentShader
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( diffuse * uFilmOutL, opacity );')
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix( vec3( dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) ), diffuseColor.rgb, 0.5 ) * 0.8;');
    shader.vertexShader = 'uniform float uFilmPx;\nuniform float uFilmMax;\nuniform float uFilmK;\nuniform float uFilmVpH;\n' +
      shader.vertexShader.replace('#include <project_vertex>', [
        'vec4 mvPosition = vec4( transformed, 1.0 );',
        '#ifdef USE_INSTANCING',
        '  mvPosition = instanceMatrix * mvPosition;',
        '#endif',
        'mvPosition = modelViewMatrix * mvPosition;',
        '{',
        '  vec3 filmN = normalize( normalMatrix * normal );',
        '  float filmW = projectionMatrix[ 2 ][ 3 ] != 0.0 ? max( - mvPosition.z, 1e-4 ) : 1.0;',
        '  float filmPerH = 2.0 * filmW / projectionMatrix[ 1 ][ 1 ];', // verdensmål per bildehøyde
        '  float filmD = min( uFilmPx * uFilmK / 1080.0 * filmPerH, uFilmMax );',
        '  filmD = max( filmD, 0.6 * filmPerH / max( uFilmVpH, 1.0 ) );',
        '  mvPosition.xyz += filmN * filmD;',
        '}',
        'gl_Position = projectionMatrix * mvPosition;'
      ].join('\n'));
  }
  function outlineKey() { return 'filmOutline3'; }

  LP.outline = function (mesh, opts) {
    var T = this.T;
    if (!mesh || !mesh.isMesh || !mesh.geometry) return null;
    opts = opts || {};
    var g = mesh.geometry;
    if (!g.attributes.normal) g.computeVertexNormals();
    var owner = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    var fade = opts.fadeWith || owner || null;
    var px = opts.px == null ? 1.6 : +opts.px;
    var mx = opts.maxWorld == null ? 0.005 : +opts.maxWorld;
    var vc = false, c = new T.Color(1, 1, 1), useVc = !!(owner && owner.vertexColors && g.attributes.color);
    if (opts.color != null) c.set(opts.color);
    else if (useVc) { vc = true; c.setRGB(OUTLINE_K_LIN, OUTLINE_K_LIN, OUTLINE_K_LIN); if (owner.color) c.multiply(owner.color); }
    else if (owner && owner.color) {
      // mørk, mettet variant: × 0,28 i sRGB-rom
      var s = owner.color.clone().convertLinearToSRGB();
      c.setRGB(s.r * OUTLINE_K, s.g * OUTLINE_K, s.b * OUTLINE_K).convertSRGBToLinear();
    } else c.setRGB(0.02, 0.02, 0.02);
    if (opts.color != null && useVc) vc = false;
    var key = (fade ? fade.id : 'x') + '|' + c.getHexString() + '|' + (vc ? 1 : 0) + '|' + px + '|' + mx;
    var om = this._outCache[key];
    if (!om) {
      om = new T.MeshBasicMaterial({ color: c, vertexColors: vc, side: T.BackSide });
      om.toneMapped = false;
      om.fog = true;
      om.userData.uPx = { value: px };
      om.userData.uMax = { value: mx };
      om.userData.uK = this._uOutK;
      om.userData.uVpH = this._uVpH;
      om.userData.uOutL = this._uOutL;
      om.userData.filmRole = 'outline';
      om.onBeforeCompile = outlineCompile;
      om.customProgramCacheKey = outlineKey;
      if (fade) {
        var ud = fade.userData;
        (ud.filmOutlines || (ud.filmOutlines = [])).push(om);
        var fo = fade.opacity == null ? 1 : fade.opacity;
        setOp(om, fo * fo * fo);
      }
      this._outCache[key] = om;
      this._mats.push(om);
    }
    var o = new T.Mesh(g, om);
    o.castShadow = false;
    o.receiveShadow = false;
    o.userData.outline = true;
    o.layers.mask = mesh.layers.mask;
    o.onBeforeRender = this._outlineBefore;
    o.raycast = function () { /* konturen skal ikke treffes */ };
    mesh.add(o);
    return o;
  };

  /* Skyggekaster med innfelling (AD r2 pkt. 4/8): skyggekartet tegnes med hjornene trukket inn langs normalen,
     sa sma selvskygger (ansikt, oyehuler, ermer) forsvinner, mens figuren fortsatt kaster full skygge pa andre. */
  LP.shadowInset = function (mesh, amount) {
    var T = this.T, k = (+amount || 0).toFixed(4);
    var m = this._depthMats[k];
    if (!m) {
      m = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
      var u = { value: +amount || 0 };
      m.onBeforeCompile = function (sh) {
        sh.uniforms.uFilmInset = u;
        sh.vertexShader = 'uniform float uFilmInset;\n' + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = vec3( position ) - normalize( normal ) * uFilmInset;');
      };
      m.customProgramCacheKey = function () { return 'filmInset1'; };
      this._depthMats[k] = m;
      this._mats.push(m);
    }
    mesh.customDepthMaterial = m;
    return m;
  };

  /* ---------------- Kontaktskygge ---------------- */
  LP._blobTexture = function () {
    if (this._blobTex) return this._blobTex;
    this._blobTex = this.canvasTex(128, 128, function (g, w, h) {
      var gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(0,0,0,1)');
      gr.addColorStop(0.35, 'rgba(0,0,0,0.78)');
      gr.addColorStop(0.7, 'rgba(0,0,0,0.25)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }, { srgb: false });
    return this._blobTex;
  };

  LP.blob = function (parent, radius, opts) {
    var T = this.T;
    opts = opts || {};
    var strength = Math.min(0.45, opts.strength == null ? 0.4 : +opts.strength);
    var stretch = opts.stretch == null ? 1 : +opts.stretch;
    var fade = opts.fadeWith || null;
    if (!this._blobGeo) {
      this._blobGeo = new T.PlaneGeometry(2, 2);
      this._blobGeo.rotateX(-Math.PI / 2);
      this.geo(this._blobGeo);
    }
    var key = (fade ? fade.id : 'x') + '|' + strength;
    var m = this._blobMats[key];
    if (!m) {
      m = new T.MeshBasicMaterial({ color: 0x000000, map: this._blobTexture(), transparent: true, depthWrite: false });
      m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2;
      m.userData.filmRole = 'blob';
      this._blobMats[key] = m;
      this._mats.push(m);
    }
    var mesh = new T.Mesh(this._blobGeo, m);
    mesh.position.y = 0.012;
    mesh.scale.set(radius, 1, radius * stretch);
    mesh.castShadow = false; mesh.receiveShadow = false;
    mesh.renderOrder = -1;
    mesh.userData.blob = true;
    mesh.raycast = function () { /* */ };
    if (parent) { mesh.layers.mask = parent.layers.mask; parent.add(mesh); }
    var rec = { mesh: mesh, mat: m, base: strength, fade: fade ? (fade.opacity == null ? 1 : fade.opacity) : 1 };
    this._blobs.push(rec);
    if (fade) { var ud = fade.userData; (ud.filmBlobs || (ud.filmBlobs = [])).push(rec); }
    this._applyBlob(rec);
    return mesh;
  };
  LP._applyBlob = function (rec) {
    var real = this._q.shadows && (!this._q.keyOnly || this._keyActive);
    var op = real ? 0 : rec.base * this._blobK * rec.fade;
    rec.mat.opacity = op;
    rec.mesh.visible = op > 0.004;
  };
  LP.setBlobStrength = function (k) {
    k = Math.max(0, Math.min(1, +k || 0));
    if (k === this._blobK) return;
    this._blobK = k;
    for (var i = 0; i < this._blobs.length; i++) this._applyBlob(this._blobs[i]);
  };

  /* ---------------- Teksturer ---------------- */
  LP.canvasTex = function (w, h, drawFn, opts) {
    var T = this.T;
    opts = opts || {};
    var cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    var g = cv.getContext('2d');
    if (drawFn) drawFn(g, w, h);
    var tex = new T.CanvasTexture(cv);
    if (opts.srgb !== false) tex.colorSpace = T.SRGBColorSpace;
    if (opts.repeat) {
      tex.wrapS = T.RepeatWrapping; tex.wrapT = T.RepeatWrapping;
      tex.repeat.set(opts.repeat[0], opts.repeat[1]);
    }
    if (opts.filter === 'nearest') {
      tex.magFilter = T.NearestFilter; tex.minFilter = T.NearestFilter; tex.generateMipmaps = false;
    } else {
      tex.magFilter = T.LinearFilter; tex.minFilter = T.LinearMipmapLinearFilter;
      tex.userData.filmAniso = true;
      if (this._renderer) tex.anisotropy = Math.min(4, this._renderer.capabilities.getMaxAnisotropy());
    }
    tex.needsUpdate = true;
    this._texs.push(tex);
    return tex;
  };
  LP.glowTex = function () {
    if (this._glowTex) return this._glowTex;
    this._glowTex = this.canvasTex(128, 128, function (g, w) {
      var gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)');
      gr.addColorStop(0.6, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, w);
    });
    return this._glowTex;
  };

  /* ---------------- Renderer, skygger, tone ---------------- */
  LP.setupRenderer = function (renderer) {
    var T = this.T;
    this._renderer = renderer;
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.CustomToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.shadowMap.enabled = this._q.shadows;
    renderer.shadowMap.type = this._q.soft ? T.PCFSoftShadowMap : T.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    var an = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    for (var i = 0; i < this._texs.length; i++) if (this._texs[i].userData.filmAniso) this._texs[i].anisotropy = an;
  };

  LP.setupShadowLight = function (light, kind) {
    if (!light || !light.shadow) return;
    kind = kind === 'sun' ? 'sun' : 'key';
    var rec = null;
    for (var i = 0; i < this._lights.length; i++) if (this._lights[i].light === light) rec = this._lights[i];
    if (!rec) { rec = { light: light, kind: kind, soft: kind === 'sun' ? 0.15 : 0.3 }; this._lights.push(rec); }
    rec.kind = kind;
    this._applyLight(rec);
  };
  LP._rec = function (light) {
    for (var i = 0; i < this._lights.length; i++) if (this._lights[i].light === light) return this._lights[i];
    var rec = { light: light, kind: 'key', soft: 0.3 };
    this._lights.push(rec);
    return rec;
  };
  LP._setMapSize = function (light, s) {
    var sh = light.shadow;
    if (sh.mapSize.x === s && sh.mapSize.y === s) return;
    sh.mapSize.set(s, s);
    if (sh.map) { sh.map.dispose(); sh.map = null; }
    if (this._renderer) this._renderer.shadowMap.needsUpdate = true;
  };
  /* Regner ut mapSize, radius og bias for nivå + mykhet. */
  LP._applyLight = function (rec) {
    var q = this._q, L = rec.light, sh = L.shadow;
    var on = q.shadows && !(q.keyOnly && (rec.kind === 'sun' || !this._keyActive));
    L.castShadow = on;
    if (!on) return;
    var soft = Math.max(0, Math.min(1, rec.soft));
    var base = rec.kind === 'sun' ? q.sun : q.key;
    var size = base, radius;
    if (q.keyOnly) {
      // lav (hard PCF): mykt lys = mindre kart + litt større filter → bred, jevn kant; hardt = 512, radius 1
      var B2 = 1 + 6 * soft * soft + 1.5 * soft, n2 = 0;
      while (B2 / Math.pow(2, n2 + 1) >= 1 && base / Math.pow(2, n2 + 1) >= 256) n2++;
      size = base / Math.pow(2, n2);
      radius = Math.min(2.6, B2 / Math.pow(2, n2) * 1.2);
    } else if (q.soft) {
      // PCFSoft (tilpasset): radius skalerer filterrutenettet. Utvisking B i grunn-texler,
      // fordelt på mindre kart (2^n) og en rest-radius i [1, 2) så rutenettet aldri blir grovt.
      var B = 1 + 6 * soft * soft + 1.5 * soft;
      var n = 0;
      // key-lyset beholder fullt kart (2048 i høy): glatt, skarp kant i hardt lys, bredt filter i mykt (AD r2 pkt. 8)
      while (rec.kind === 'sun' && B / Math.pow(2, n + 1) >= 1 && base / Math.pow(2, n + 1) >= 128) n++;
      size = base / Math.pow(2, n);
      radius = B / Math.pow(2, n);
    } else {
      // PCF: som i dag (1 + 7·soft)
      radius = 1 + 7 * soft;
    }
    this._setMapSize(L, size);
    sh.radius = radius;
    var texRel = base / size; // texelstørrelse relativt til grunnkartet
    if (rec.kind === 'sun') {
      sh.bias = -0.0004;
      sh.normalBias = Math.min(0.06, 0.03 * texRel * (q.sun === 2048 ? 1 : 1.3));
    } else {
      sh.bias = -0.0005;
      sh.normalBias = Math.min(0.045, 0.018 * Math.sqrt(texRel) * Math.sqrt(radius));
    }
  };

  LP.shadowSoftness = function (light, soft) {
    if (!light || !light.shadow) return;
    var rec = this._rec(light);
    soft = Math.max(0, Math.min(1, +soft || 0));
    var want = this._q.shadows && !(this._q.keyOnly && (rec.kind === 'sun' || !this._keyActive));
    if (Math.abs(rec.soft - soft) < 1e-4 && light.castShadow === want) return;
    rec.soft = soft;
    this._applyLight(rec);
  };

  /* Motoren melder om studioets key-skygge trengs (studio-/lysshot, vegg synlig). Virker bare i «lav»:
     da kaster key-lyset skygge bare når det trengs (ellers ingen skyggeoppslag i pikslene – det er dyrt i
     programvare-WebGL), og kontaktskyggene skjules mens skyggen virker. */
  LP.setKeyShadowActive = function (on) {
    on = !!on;
    var changed = on !== this._keyActive;
    this._keyActive = on;
    if (!this._q.keyOnly) return;
    for (var i = 0; i < this._lights.length; i++) {
      var rec = this._lights[i];
      if (rec.kind !== 'key' || !rec.light.shadow) continue;
      // av ute: ingen skyggeoppslag i pikslene (programvariantene caches, så byttet koster bare første gang)
      rec.light.castShadow = on;
      if (changed && on) rec.light.shadow.needsUpdate = true;
    }
    if (changed) for (var b = 0; b < this._blobs.length; b++) this._applyBlob(this._blobs[b]);
  };
  /* Lys på figurene fra motoren hvert bilde: amb = ambientnivå (0–1, som shot-dataene),
     rimPos/rimCol = baklysets posisjon og farge × styrke (null/0 = ingen kant). */
  LP.setFigureLight = function (amb, rimPos, rimCol, rimI) {
    var a = Math.max(0, +amb || 0);
    var t = Math.max(0, Math.min(1, (a - 0.012) / 0.033)); t = t * t * (3 - 2 * t);
    this._figU.amb.value = 0.15 + 0.85 * t;          // silhuett/low-key: figuren nesten svart, ikke mørkerød
    var to = Math.max(0, Math.min(1, (a - 0.02) / 0.08)); to = to * to * (3 - 2 * to);
    this._uOutL.value = to;                            // konturen svart i mørke oppsett (ingen falsk kant)
    // oyehvit-gulv: fullt i vanlige oppsett, 0 i silhuett og low-key (oyet folger da hudens lys)
    var te = Math.max(0, Math.min(1, (a - 0.035) / 0.12)); te = te * te * (3 - 2 * te);
    var ke = Math.max(0, Math.min(1, +arguments[4] || 0));
    this._figU.eyeMin.value = 0.62 * Math.max(te, ke);
    var I = Math.max(0, +rimI || 0);
    if (rimPos && I > 0) {
      this._figU.pos.value.set(rimPos[0], rimPos[1], rimPos[2]);
      this._figU.col.value.setRGB(rimCol[0] * I, rimCol[1] * I, rimCol[2] * I);
    } else this._figU.col.value.setRGB(0, 0, 0);
  };

  LP.pixelRatio = function () {
    var dpr = 1;
    try { dpr = window.devicePixelRatio || 1; } catch (e) { /* */ }
    return Math.min(dpr, this._q.pr);
  };
  LP.msaaSamples = function () { return this._q.msaa; };
  LP.usesShadowMaps = function () { return this._q.shadows; };
  LP.usesPost = function () { return this._q.post; };
  LP.gradeGLSL = GRADE_GLSL;
  LP.gradeUniforms = function () {
    var u = { uVignette: { value: this._q.vignette } };
    this._gradeU.push(u);
    return u;
  };

  LP.setQuality = function (level) {
    var T = this.T;
    level = normLevel(level);
    if (level === this.quality) return;
    var old = this._q, q = QUAL[level];
    this.quality = level; this._q = q; this.detail = q.detail;
    var i;
    // toon ↔ lambert: samme program, bare gradientkartet byttes
    var gm = q.toon ? this._toonMap : null;
    for (i = 0; i < this._toon.length; i++) {
      var gmi = gm && this._toon[i].userData.filmSkinMap ? this._skinMap : gm;
      if (!!this._toon[i].gradientMap !== !!gmi) this._toon[i].needsUpdate = true; this._toon[i].gradientMap = gmi;
    }
    if (this._eyeU) this._eyeU.grad.value = gm || this._lamMap;
    this._uOutK.value = q.outlineK;
    for (i = 0; i < this._gradeU.length; i++) this._gradeU[i].uVignette.value = q.vignette;
    var r = this._renderer;
    if (r) {
      r.shadowMap.enabled = q.shadows;
      r.shadowMap.type = q.soft ? T.PCFSoftShadowMap : T.PCFShadowMap;
      r.shadowMap.needsUpdate = true;
    }
    for (i = 0; i < this._lights.length; i++) {
      var L = this._lights[i].light;
      if (old.soft !== q.soft && L.shadow.map) { L.shadow.map.dispose(); L.shadow.map = null; }
      this._applyLight(this._lights[i]);
    }
    if (old.shadows !== q.shadows || old.soft !== q.soft || !!old.keyOnly !== !!q.keyOnly) {
      for (i = 0; i < this._mats.length; i++) this._mats[i].needsUpdate = true;
    }
    for (i = 0; i < this._blobs.length; i++) this._applyBlob(this._blobs[i]);
    if (q.keyOnly) { var ka = this._keyActive; this._keyActive = !ka; this.setKeyShadowActive(ka); }
  };

  LP.dispose = function () {
    if (this._disposed) return;
    this._disposed = true;
    var i;
    for (i = 0; i < this._geos.length; i++) { try { this._geos[i].dispose(); } catch (e) { /* */ } }
    for (i = 0; i < this._mats.length; i++) { try { this._mats[i].dispose(); } catch (e) { /* */ } }
    for (i = 0; i < this._texs.length; i++) { try { this._texs[i].dispose(); } catch (e) { /* */ } }
    for (i = 0; i < this._lights.length; i++) {
      var sh = this._lights[i].light.shadow;
      if (sh && sh.map) { try { sh.map.dispose(); sh.map = null; } catch (e) { /* */ } }
    }
    this._geos = []; this._mats = []; this._texs = []; this._cache = {}; this._outCache = {};
    this._toon = []; this._blobs = []; this._blobMats = {}; this._lights = []; this._gradeU = [];
    this._renderer = null;
  };

  /* =====================================================================
   * Global
   * ===================================================================== */
  var FilmLook = {
    VERSION: VERSION,
    LEVELS: LEVELS,
    LAYERS: LAYERS,
    create: function (T, opts) {
      if (!T || !T.MeshToonMaterial) throw new Error('FilmLook.create: mangler Three.js');
      return new Look(T, opts);
    },
    // for test og dokumentasjon
    curves: { gradient: gradCurve, gradientPoints: GRAD_PTS, tone: function (x) { return toneShoulder(x); } }
  };

  window.FilmLook = FilmLook;
  window.Film = window.Film || {};
  window.Film.look = FilmLook;
})();
