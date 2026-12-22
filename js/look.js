/* =========================================================================
 * look.js – bildestil for «Filmens virkemidler» (FilmLook), versjon 2: «animasjonsfilm»
 *
 * Fysisk baserte materialer med egne lysmodeller for hud (spredning under overflaten),
 * tøy (lo og strikk), hår (hårstrå-glans), løv (gjennomskinn) og øyne (iris og hornhinne),
 * et nøytralt omgivelseskart for refleksjoner, og etterbehandling med kontaktskygge i
 * kroker (AO), glød, dybdeuskarphet og filmkurve.
 * Kontrakt: ART.md §6.2 og §8. Klassisk skript; Three.js sendes inn i FilmLook.create(T, opts).
 *
 * Ærlig lys (ART §1) gjelder fortsatt: ingenting her legger til lys. Refleksjoner fra
 * omgivelsene følger omgivelseslyset i shoten, og i silhuett/low-key er de borte.
 * ========================================================================= */
(function () {
  'use strict';

  var VERSION = 2;
  var LEVELS = ['low', 'medium', 'high'];
  var LAYERS = { WORLD: 0, HELPERS: 1, HIDDEN_ACTOR: 2, CAMERA_ONLY: 3 };

  /* ---------------------------------------------------------------------
   * Kurver (ett sted – brukes både i JS-tabeller og i GLSL)
   * --------------------------------------------------------------------- */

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
    '  float l0 = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );',
    '  c = max( mix( vec3( l0 ), c, 1.1 ), vec3( 0.0 ) );',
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
    // 1. CustomToneMapping = «Film»
    var tm = S.tonemapping_pars_fragment;
    if (tm.indexOf(MARK) < 0) {
      var re = /vec3 CustomToneMapping\( vec3 color \) \{[^}]*\}/;
      if (re.test(tm)) {
        S.tonemapping_pars_fragment = tm.replace(re, MARK + '\n' + CURVE_GLSL +
          '\nvec3 CustomToneMapping( vec3 color ) { return filmCurve( toneMappingExposure * color ); }');
      } else ok = false;
    }
    // 2. Fysisk lysmodell med egne varianter for hud, tøy, hår og løv
    var ph = S.lights_physical_pars_fragment;
    if (ph.indexOf(MARK) < 0) {
      var a = ph.indexOf('void RE_Direct_Physical('), b = ph.indexOf('void RE_IndirectDiffuse_Physical(');
      if (a > 0 && b > a) {
        S.lights_physical_pars_fragment = ph.slice(0, a) + MARK + '\n' + DIRECT_GLSL + '\n' + ph.slice(b);
      } else ok = false;
      // omgivelseskartet gir bare refleksjoner (det diffuse kommer fra hemisfærelyset), farget av miljøet
      var ev = S.envmap_physical_pars_fragment;
      ev = ev.replace(/vec3 getIBLIrradiance\( const in vec3 normal \) \{[\s\S]*?\n\t\}/, 'uniform vec3 uFilmEnvSky;\nuniform vec3 uFilmEnvGnd;\nvec3 getIBLIrradiance( const in vec3 normal ) { return vec3( 0.0 ); }')
        .replace('return envMapColor.rgb * envMapIntensity;', 'return envMapColor.rgb * mix( uFilmEnvGnd, uFilmEnvSky, smoothstep( -0.35, 0.35, reflectVec.y ) );');
      if (ev.indexOf('uFilmEnvGnd, uFilmEnvSky') < 0) ok = false; else S.envmap_physical_pars_fragment = ev;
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

  /* Direkte lys (erstatter RE_Direct_Physical). FILM_LOW: bare diffust lys. */
  var DIRECT_GLSL = `
vec3 filmHairT = vec3( 0.0, 1.0, 0.0 );
float filmHairShift = 0.0;
float filmHaand = 0.0;   // 1 på hendene (settes i COLOR_SKIN)
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	if ( directLight.color.r + directLight.color.g + directLight.color.b < 1e-6 ) return;   // lys med styrke 0 (se lysoppsettene i stage3d)
	float fNL = dot( geometryNormal, directLight.direction );
	float dotNL = saturate( fNL );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef FILM_LOW
		#ifdef FILM_SKIN
			irradiance = directLight.color * saturate( ( fNL + vec3( 0.28, 0.14, 0.10 ) ) / vec3( 1.28, 1.14, 1.10 ) );
		#endif
		reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	#else
		float fNV = saturate( dot( geometryNormal, geometryViewDir ) );
		float fBk = smoothstep( -0.97, -0.80, dot( directLight.direction, geometryViewDir ) );   // rent motlys: ren silhuett
		#if defined( FILM_SKIN )
			// spredning under huden: rødt lys når lenger rundt formen enn grønt og blått
			vec3 fW = ( vec3( 0.42, 0.17, 0.10 ) + vec3( 0.24, 0.02, - 0.03 ) * filmHaand ) * fBk;
			vec3 fD = pow( saturate( ( fNL + fW ) / ( 1.0 + fW ) ), 1.0 + fW );
			reflectedLight.directDiffuse += directLight.color * fD * BRDF_Lambert( material.diffuseColor );
			reflectedLight.directSpecular += irradiance * fBk * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
			// fjon: svak, bred kant der lyset treffer
			reflectedLight.directDiffuse += directLight.color * saturate( fNL * 0.8 + 0.2 ) * pow( 1.0 - fNV, 4.0 ) * 0.10 * material.diffuseColor;
		#elif defined( FILM_CLOTH )
			float fWr = saturate( ( fNL + 0.12 ) / 1.12 );
			reflectedLight.directDiffuse += directLight.color * fWr * BRDF_Lambert( material.diffuseColor );
			// lo i stoffet lyser opp mot kanten
			reflectedLight.directDiffuse += directLight.color * saturate( fNL * 0.85 + 0.15 ) * pow( 1.0 - fNV, 3.0 ) * 0.16 * sqrt( max( material.diffuseColor, vec3( 0.0 ) ) );   // hjørnefargen kan bli negativ i kanten (MSAA)
		#elif defined( FILM_HAIR )
			float fWh = saturate( ( fNL + 0.25 ) / 1.25 );
			reflectedLight.directDiffuse += directLight.color * fWh * BRDF_Lambert( material.diffuseColor );
			vec3 fH = normalize( directLight.direction + geometryViewDir );
			float fV = saturate( fNL * 2.0 + 0.25 );
			float t1 = dot( normalize( filmHairT + geometryNormal * ( filmHairShift * 0.22 + 0.06 ) ), fH );
			float t2 = dot( normalize( filmHairT + geometryNormal * ( filmHairShift * 0.3 - 0.12 ) ), fH );
			float s1 = pow( max( 0.0, 1.0 - t1 * t1 ), 60.0 ), s2 = pow( max( 0.0, 1.0 - t2 * t2 ), 14.0 );
			reflectedLight.directSpecular += directLight.color * fV * ( s1 * 0.045 + s2 * 0.20 * material.diffuseColor ) * fBk;
		#elif defined( FILM_LEAF )
			float fWl = saturate( ( fNL + 0.25 ) / 1.25 );
			vec3 fT = saturate( - dot( directLight.direction, geometryViewDir ) * 0.6 + 0.4 ) * vec3( 1.1, 1.0, 0.45 ) * 0.30;
			reflectedLight.directDiffuse += directLight.color * ( fWl + fT ) * BRDF_Lambert( material.diffuseColor );
			reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material ) * 0.5;
		#else
			#ifdef FILM_EYE
				irradiance *= fBk;
			#endif
			reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
			reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
		#endif
	#endif
}`;

  /* Detaljer på figurene: attributtet aFilm (vec4).
     Tøy/hår: xy = lengdemål langs flaten i meter (u rundt, v langs), w = slag
       (1 strikk, 2 ribb, 3 denim, 4 vevd jakkestoff, 5 lær/gummi, 6 hårstrå, 7 ull/dusk).
     Hud: xyz = hvilepunkt i hodets rom, w = 10 på hodet (kinn, nese, lepper, fregner males per piksel).
     Øyne: xyz = hvileretning på øyeeplet, w = 1 på eplet. */
  var VERT_DECL = 'attribute vec4 aFilm;\nvarying vec4 vFilm;\n';
  var DETAIL_DECL = `
varying vec4 vFilm;
float filmH1( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float filmN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( filmH1( i ), filmH1( i + vec2( 1.0, 0.0 ) ), f.x ), mix( filmH1( i + vec2( 0.0, 1.0 ) ), filmH1( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
// høyde (0–1) for hvert stoffslag; .y = skala for demping på avstand
float filmKnit( vec2 q ) {
	vec2 c = vec2( q.x / 0.0105, q.y / 0.0088 );
	float fx = fract( c.x ) - 0.5, l = abs( fx ) * 2.0;
	float fy = fract( c.y + l * 0.62 ) - 0.5;
	float leg = sin( 3.14159 * clamp( l * 0.94 + 0.03, 0.0, 1.0 ) ); leg *= 1.75 - 0.75 * leg;   // rund garntråd uten skarp kant
	return leg * ( 0.62 + 0.38 * cos( 6.28318 * fy ) );
}
float filmCloth( vec2 q, float k ) {
	if ( k < 1.5 ) return filmKnit( q );
	if ( k < 2.5 ) { float r = 0.5 + 0.5 * cos( 6.28318 * q.x / 0.0115 ); return r * ( 1.5 - 0.5 * r ) * ( 0.94 + 0.06 * cos( 6.28318 * ( q.y / 0.0050 + abs( fract( q.x / 0.0115 + 0.5 ) - 0.5 ) * 1.3 ) ) ); }
	if ( k < 3.5 ) return 0.5 + 0.35 * sin( 6.28318 * ( q.x + q.y * 0.8 ) / 0.0034 ) + 0.3 * ( filmN( q * vec2( 260.0, 60.0 ) ) - 0.5 );
	if ( k < 4.5 ) return 0.5 + 0.4 * ( filmN( q * 340.0 ) - 0.5 );
	if ( k < 5.5 ) return 0.5 + 0.5 * ( filmN( q * 190.0 ) - 0.5 );
	if ( k < 6.5 ) return filmN( vec2( q.x * 520.0, q.y * 7.0 ) ) * 0.6 + filmN( vec2( q.x * 1500.0, q.y * 11.0 ) ) * 0.4;
	return filmN( q * 420.0 ) * 0.6 + filmN( q * 900.0 ) * 0.4;
}
vec2 filmAmp( float k ) { // x = høyde i meter, y = minste mønstermål i meter
	if ( k < 1.5 ) return vec2( 0.00115, 0.0088 );
	if ( k < 2.5 ) return vec2( 0.0019, 0.0115 );
	if ( k < 3.5 ) return vec2( 0.00022, 0.0040 );
	if ( k < 4.5 ) return vec2( 0.00014, 0.0040 );
	if ( k < 5.5 ) return vec2( 0.00022, 0.0060 );
	if ( k < 6.5 ) return vec2( 0.00060, 0.0036 );
	return vec2( 0.0014, 0.0040 );
}
vec3 filmBump( vec3 sp, vec3 N, vec2 dH ) {
	vec3 sx = dFdx( sp ), sy = dFdy( sp );
	vec3 R1 = cross( sy, N ), R2 = cross( N, sx );
	float det = dot( sx, R1 );
	vec3 g = abs( det ) * N - sign( det ) * ( dH.x * R1 + dH.y * R2 );
	return dot( g, g ) > 0.0 ? normalize( g ) : ( dot( N, N ) > 0.0 ? N : vec3( 0.0, 0.0, 1.0 ) );   // flater sett rett fra kanten: aldri NaN
}
// hender: x = u langs fingeren (0 knoke, 1 PIP, 2 DIP, 3 tupp), y = sidelengs (−1…1), w = 20 + rygg (−1) / underside (+1)
float filmNegl = 0.0;
float filmNailD( vec4 h ) { vec2 q = abs( vec2( ( h.x - 2.60 ) / 0.33, h.y / 0.70 ) ); return pow( pow( q.x, 2.7 ) + pow( q.y, 2.7 ), 1.0 / 2.7 ); }
float filmNail( vec4 h ) { float d = filmNailD( h ), a = max( fwidth( d ), 0.05 ); return ( 1.0 - smoothstep( 1.0 - a, 1.0 + a, d ) ) * smoothstep( 20.05, 19.80, h.w ); }
float filmFold( float x, float b ) { x /= b; return exp( - x * x ); }
float filmHand( vec4 h ) {   // høyde i meter: folder ved leddene, neglevoll
	float pl = smoothstep( 0.05, 0.6, h.w - 20.0 ), bk = smoothstep( 0.35, 0.85, 20.0 - h.w ), y2 = h.y * h.y;
	float s = - 0.00042 * pl * ( filmFold( h.x - 2.0, 0.045 ) + filmFold( h.x - 1.0, 0.04 ) + 0.5 * filmFold( h.x - 1.13, 0.03 ) );
	// oversida: én–to korte, myke buer per ledd som toner ut mot sidene
	s -= 0.00016 * bk * ( 1.0 - smoothstep( 0.15, 0.75, y2 ) ) * ( filmFold( h.x - 0.96 - 0.14 * y2, 0.034 ) + 0.6 * filmFold( h.x - 1.07 - 0.20 * y2, 0.030 ) + 0.8 * filmFold( h.x - 1.98 - 0.16 * y2, 0.034 ) );
	float d = filmNailD( h ), n = smoothstep( 20.05, 19.70, h.w );
	return s + n * ( - 0.00022 * exp( - pow( ( d - 1.02 ) / 0.13, 2.0 ) ) + 0.00010 * ( 1.0 - smoothstep( 0.70, 1.02, d ) ) );
}
float filmHv = 1.0;
float filmFade = 0.0;
`;
  var FIG_DECL = 'uniform vec3 uFilmRimPos;\nuniform vec3 uFilmRimCol;\nuniform float uFilmAmbK;\nuniform float uFilmEyeMin;\n';

  /* Farge per piksel (før lys) */
  var COLOR_CLOTH = `
{
	vec2 fq = vFilm.xy; float fk = vFilm.w;
	if ( fk > 0.5 ) {
		vec2 am = filmAmp( fk );
		vec2 fw = fwidth( fq );
		filmFade = ( 1.0 - smoothstep( 0.30, 0.75, max( fw.x, fw.y ) / am.y ) ) * min( 1.0, fk * 2.0 - 1.0 );
		#ifdef FILM_HAIRMAT
			filmFade = 1.0 - smoothstep( 0.6, 1.8, fw.x / am.y );
		#endif
		if ( filmFade > 0.0 ) filmHv = filmCloth( fq, fk );
		float dk = fk < 2.5 ? 0.42 : ( fk < 3.5 ? 0.30 : ( fk < 5.5 ? 0.16 : ( fk < 6.5 ? 0.55 : 0.4 ) ) );
		float hm = fk < 2.5 ? 0.62 : 0.5;
		diffuseColor.rgb *= 1.0 + dk * ( filmHv - hm ) * filmFade;
		// store, rolige variasjoner så flatene ikke blir plastaktige
		diffuseColor.rgb *= 0.95 + 0.10 * filmN( fq * vec2( 17.0, 13.0 ) );
	}
}`;
  var NORMAL_CLOTH = `
{
	float fk = vFilm.w;
	if ( fk > 0.5 && filmFade > 0.0 ) {
		vec2 fq = vFilm.xy;
		float a = filmAmp( fk ).x * filmFade * smoothstep( 0.0, 0.4, dot( normal, normalize( vViewPosition ) ) );   // roligere der flaten vender seg bort
		vec2 dH = vec2( filmCloth( fq + dFdx( fq ), fk ), filmCloth( fq + dFdy( fq ), fk ) ) - filmHv;
		normal = filmBump( - vViewPosition, normal, dH * a );
	}
	#ifdef FILM_HAIRMAT
	{
		vec3 px = dFdx( - vViewPosition ), py = dFdy( - vViewPosition );
		vec2 qx = dFdx( vFilm.xy ), qy = dFdy( vFilm.xy );
		float dt = qx.x * qy.y - qx.y * qy.x;
		vec3 tg = ( py * qx.x - px * qy.x ) * ( dt < 0.0 ? - 1.0 : 1.0 );
		tg -= normal * dot( tg, normal );
		filmHairT = dot( tg, tg ) > 1e-16 ? normalize( tg ) : vec3( 0.0, 1.0, 0.0 );
		filmHairShift = ( filmHv - 0.5 ) * 1.4 * filmFade + ( filmN( vFilm.xy * vec2( 90.0, 3.0 ) ) - 0.5 ) * 0.7;
	}
	#endif
}`;
  var COLOR_SKIN = `
if ( vFilm.w > 15.0 ) {
	filmNegl = filmNail( vFilm );
	float hh0 = filmHand( vFilm );
	filmHaand = 1.0;
	diffuseColor.rgb = max( diffuseColor.rgb, vec3( 0.0 ) );
	diffuseColor.rgb *= 1.0 + vec3( 0.16, 0.34, 0.38 ) * clamp( hh0 * 1500.0, - 0.55, 0.0 );   // varm skygge i foldene
	diffuseColor.rgb = mix( diffuseColor.rgb, uFilmBlush.rgb * vec3( 1.05, 1.02, 1.04 ) * 0.48 + diffuseColor.rgb * vec3( 0.62, 0.74, 0.80 ) + vec3( 0.08, 0.07, 0.07 ), filmNegl );
	diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 1.0, 0.90, 0.82 ) * max( diffuseColor.r, 0.4 ), filmNegl * 0.40 * smoothstep( 2.82, 2.90, vFilm.x + 0.05 * vFilm.y * vFilm.y ) );
} else if ( vFilm.w > 5.0 ) {
	vec3 hp = vFilm.xyz; float ax = abs( hp.x );
	float fr = smoothstep( 0.02, 0.09, hp.z );
	vec3 bl = uFilmBlush.rgb;
	float ck = exp( - ( ( ax - uFilmFace.x ) * ( ax - uFilmFace.x ) * 1.0 + ( hp.y - uFilmFace.y ) * ( hp.y - uFilmFace.y ) * 1.7 ) / 0.00115 ) * fr;
	float ns = exp( - dot( hp - uFilmNose.xyz, hp - uFilmNose.xyz ) / 0.00055 );
	float er = smoothstep( 0.136, 0.160, ax ) * ( 1.0 - fr );
	diffuseColor.rgb = mix( diffuseColor.rgb, bl, clamp( ck * 0.52 + ns * 0.36 + er * 0.42, 0.0, 0.75 ) );
	// fregner over nese og kinn
	if ( uFilmBlush.a > 0.0 ) {
		vec2 fp = hp.xy * 150.0; vec2 ic = floor( fp ), fc = fract( fp ) - 0.5;
		float hh = filmH1( ic + 3.7 );
		vec2 of = ( vec2( filmH1( ic + 11.0 ), filmH1( ic + 29.0 ) ) - 0.5 ) * 0.55;
		float sp = ( 1.0 - smoothstep( 0.10, 0.30, length( fc - of ) / ( 0.6 + 0.6 * hh ) ) ) * step( 0.52, hh );
		float zn = exp( - ( ( ax - 0.040 ) * ( ax - 0.040 ) * 0.7 + ( hp.y - uFilmFace.y - 0.012 ) * ( hp.y - uFilmFace.y - 0.012 ) * 3.0 ) / 0.0011 ) * fr;
		diffuseColor.rgb *= 1.0 - vec3( 0.16, 0.30, 0.36 ) * sp * zn * uFilmBlush.a * ( 1.0 - smoothstep( 0.4, 1.2, fwidth( fp.x ) ) );
	}
	diffuseColor.rgb *= 0.975 + 0.05 * filmN( hp.xy * 60.0 + hp.z * 40.0 );
}`;
  var NORMAL_SKIN = `
if ( vFilm.w > 15.0 ) {
	float h0 = filmHand( vFilm );
	normal = filmBump( - vViewPosition, normal, vec2( filmHand( vFilm + dFdx( vFilm ) ), filmHand( vFilm + dFdy( vFilm ) ) ) - h0 );
	roughnessFactor = mix( roughnessFactor, 0.26, filmNegl );
}`;
  /* Øyet: iris med stråler, mørk ytterring, lys bue nederst, pupill; hornhinna er selve glansen. */
  var COLOR_EYE = `
if ( vFilm.w > 0.5 ) {
	vec3 ed = normalize( vFilm.xyz );
	float ea = acos( clamp( ed.z, - 1.0, 1.0 ) ); float ph = atan( ed.y, ed.x );
	float rI = 0.66 * uFilmEye.y, rP = 0.29 * uFilmEye.x * uFilmEye.y;
	float aw = max( fwidth( ea ), 0.004 );
	float t = clamp( ( ea - rP ) / ( rI - rP ), 0.0, 1.0 );
	float ray = filmN( vec2( ph * 9.0, t * 1.6 ) ) * 0.6 + filmN( vec2( ph * 23.0, t * 3.0 + 7.0 ) ) * 0.4;
	vec3 ic = mix( uFilmIrisB, uFilmIrisA, smoothstep( 0.0, 0.75, t ) );
	ic *= 0.62 + 0.75 * ray;
	ic *= 1.0 + 0.95 * smoothstep( 0.25, - 0.85, ed.y / max( rI, 0.01 ) ) * smoothstep( 0.05, 0.6, t );
	ic *= mix( 1.0, 0.30, smoothstep( 0.72, 1.0, t ) );
	ic = mix( vec3( 0.004 ), ic, smoothstep( rP - aw, rP + aw + 0.02, ea ) );
	vec3 wh = diffuseColor.rgb * mix( vec3( 1.0 ), vec3( 0.93, 0.84, 0.80 ), smoothstep( 0.75, 1.5, ea ) );
	diffuseColor.rgb = mix( ic, wh, smoothstep( rI - aw, rI + aw + 0.025, ea ) );
}`;
  /* Baklysets kant + demping av omgivelseslys i mørke oppsett */
  var FIG_CODE = `
{
	reflectedLight.indirectDiffuse *= uFilmAmbK;
	reflectedLight.indirectSpecular *= uFilmAmbK;
	#ifdef FILM_SKIN
	{ // spredt lys fra himmelen blir varmt på vei gjennom huden
		float fA = dot( reflectedLight.indirectDiffuse, vec3( 0.2126, 0.7152, 0.0722 ) );
		reflectedLight.indirectDiffuse = mix( reflectedLight.indirectDiffuse, fA * vec3( 1.16, 0.95, 0.84 ), 0.6 );
		#ifdef FILM_DETAIL
		reflectedLight.indirectDiffuse = mix( reflectedLight.indirectDiffuse, fA * vec3( 1.70, 0.94, 0.70 ), 0.85 * filmHaand );   // tynne fingre: rødere skygge
		#endif
	}
	#endif
	#ifndef FILM_LOW
	vec3 rL = normalize( ( viewMatrix * vec4( uFilmRimPos, 1.0 ) ).xyz + vViewPosition );
	float rNV = clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
	float fRim = pow( smoothstep( 0.45, 1.0, 1.0 - rNV ), 2.0 ) * smoothstep( 0.0, 0.35, dot( normal, rL ) );
	reflectedLight.directDiffuse += uFilmRimCol * fRim * mix( diffuseColor.rgb, vec3( 0.75 ), FILM_RIM_MIX );
	#endif
}`;

  /* Glasur (koppen og kaffen): et stort vindu med sprosse speiler seg mykt i den blanke flata og bøyer seg med
     formen, et svakt himmelskjær på skyggesida, og varmt gjenskinn fra bord og hånd i skyggen. */
  var GLASUR_CODE = `
#ifndef FILM_LOW
{
	vec3 gV = normalize( vViewPosition ), gR = inverseTransformDirection( reflect( - gV, normal ), viewMatrix );
	float gA = atan( gR.x, gR.z ), gE = asin( clamp( gR.y, - 1.0, 1.0 ) ), gF = 0.05 + 0.95 * pow( 1.0 - saturate( dot( normal, gV ) ), 5.0 );
	vec2 gq = vec2( abs( gA + 0.16 ), gE );
	float gw = ( 1.0 - smoothstep( 0.27, 0.40, gq.x ) ) * smoothstep( 0.012, 0.055, gq.x ) * smoothstep( - 0.325, - 0.265, gE ) * ( 1.0 - smoothstep( 0.9, 1.2, gE ) );
	gw *= 1.0 - 0.75 * ( 1.0 - smoothstep( 0.004, 0.012, abs( gE + 0.232 ) ) );
	float gk = smoothstep( 0.75, 0.15, abs( abs( gA ) - 2.75 ) );
	vec3 gL = uFilmEnvSky + vec3( 0.02 );
	float gM = smoothstep( 0.15, 0.6, diffuseColor.r );
	reflectedLight.indirectSpecular *= mix( 0.38, 1.0, gM ); reflectedLight.directSpecular *= mix( 0.22, 1.0, gM );   // kaffen forblir dyp og mørk
	reflectedLight.indirectSpecular += ( gw * vec3( 1.10, 1.0, 0.88 ) * 9.0 + gk * vec3( 0.85, 0.95, 1.10 ) * 1.3 * ( 1.0 - gw ) * smoothstep( 0.15, 0.6, diffuseColor.r ) ) * gF * dot( gL, vec3( 0.333 ) );
	reflectedLight.indirectDiffuse *= vec3( 1.10, 1.0, 0.88 );
}
#endif`;

  /* Felles onBeforeCompile for alle fysiske materialer */
  function filmCompile(shader) {
    var ud = this.userData, u = ud.filmU, d = this.defines || {}, k;
    for (k in u) shader.uniforms[k] = u[k];
    var fs = shader.fragmentShader, vs = shader.vertexShader;
    var fig = d.FILM_FIG !== undefined, det = d.FILM_DETAIL !== undefined;
    var decl = '';
    if (fig) decl += FIG_DECL;
    if (det) {
      decl += DETAIL_DECL;
      if (d.FILM_SKIN !== undefined) decl += 'uniform vec4 uFilmBlush;\nuniform vec4 uFilmFace;\nuniform vec4 uFilmNose;\n';
      if (d.FILM_EYE !== undefined) decl += 'uniform vec4 uFilmEye;\nuniform vec3 uFilmIrisA;\nuniform vec3 uFilmIrisB;\n';
      vs = VERT_DECL + vs.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFilm = aFilm;');
      var col = d.FILM_EYE !== undefined ? COLOR_EYE : (d.FILM_SKIN !== undefined ? COLOR_SKIN : COLOR_CLOTH);
      fs = fs.replace('#include <color_fragment>', '#include <color_fragment>\n' + col);
      if (d.FILM_SKIN !== undefined) fs = fs.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#ifndef FILM_LOW\n' + NORMAL_SKIN + '\n#endif');
      if (d.FILM_EYE === undefined && d.FILM_SKIN === undefined) {
        fs = fs.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#ifndef FILM_LOW\n' + NORMAL_CLOTH + '\n#endif');
      }
    }
    if (fig) fs = fs.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + FIG_CODE);
    if (d.FILM_GLASUR !== undefined) fs = fs.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + GLASUR_CODE);
    // øyehviten holdes lesbar i opplyste oppsett, 0 i silhuett/low-key
    if (d.FILM_EYE !== undefined) fs = fs.replace('#include <opaque_fragment>', 'outgoingLight = max( outgoingLight, diffuseColor.rgb * uFilmEyeMin );\n#include <opaque_fragment>');
    // filmHairT m.m. deklareres i lyschunken; stoffdetaljene må komme etter den
    if (decl) fs = fs.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + decl);
    shader.fragmentShader = fs; shader.vertexShader = vs;
  }
  function filmKey() { var d = this.defines || {}, a = []; for (var k in d) if (k.indexOf('FILM') === 0) a.push(k + d[k]); return 'film3|' + a.sort().join('|'); }

  /* ---------------------------------------------------------------------
   * Kvalitetstabell (ART §5.6)
   * --------------------------------------------------------------------- */
  var QUAL = {
    high:   { pr: 1.25, msaa: 4, shadows: true,  soft: true,  sun: 2048, key: 2048, post: true, vignette: 0.16, rich: true,  detail: 1, ao: 1, bloom: 1 },
    medium: { pr: 1.15, msaa: 2, shadows: true,  soft: true,  sun: 1024, key: 1024, post: true, vignette: 0.12, rich: true,  detail: 1, ao: 1, bloom: 1 },
    // lav: ingen solskygge (kontaktskygger ute), men skyggekart for studioets key-lys når det trengs
    low:    { pr: 1,    msaa: 0, shadows: true,  keyOnly: true, soft: false, sun: 0, key: 512, post: false, vignette: 0, rich: false, detail: 0.6, ao: 0, bloom: 0 }
  };
  function normLevel(q) {
    if (q === 'hoy' || q === 'høy') return 'high';
    if (q === 'middels') return 'medium';
    if (q === 'lav') return 'low';
    return QUAL[q] ? q : 'high';
  }

  var ROLES = { clay: 1, skin: 1, cloth: 1, hair: 1, foliage: 1, ground: 1, glossy: 1, emissive: 1, unlit: 1, helper: 1 };
  var ROUGH = { clay: 0.82, skin: 0.52, cloth: 0.95, hair: 0.6, foliage: 0.7, ground: 0.9, glossy: 0.16, emissive: 0.6 };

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
    this._phys = [];           // fysiske materialer (FILM_LOW av/på ved nivåbytte)
    this._env = null;          // omgivelseskart (PMREM), lages i setupRenderer
    this._posts = [];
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
    var C = T.Color;
    this._figU = { pos: { value: new T.Vector3(0, 10, -10) }, col: { value: new C(0, 0, 0) }, amb: { value: 1 }, eyeMin: { value: 0.3 } };
    this._envU = { sky: { value: new C(0.5, 0.5, 0.5) }, gnd: { value: new C(0.2, 0.2, 0.2) } };
    this._keyActive = true;
    this._depthMats = {};
    this._blobGeo = null;
    this._blobTex = null;
    this._glowTex = null;
  }
  var LP = Look.prototype;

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
        transparent ? 1 : 0, op, depthWrite ? 1 : 0, side, fog ? 1 : 0, blending, opts.eye ? 1 : 0, opts.rough == null ? '-' : opts.rough, opts.metal || 0, opts.normalMap ? opts.normalMap.uuid : '-', opts.normalScale || 1].join('|');
      if (this._cache[key]) return this._cache[key];
    }
    var m;
    try {
      m = this._newMat(role, col, vc, opts.map || null, emi, emiI, opts);
    } catch (e) {
      try { console.warn('[FilmLook] materialet kunne ikke lages (' + (e && e.message) + ') – bruker clay'); } catch (e2) { /* */ }
      m = this._newMat('clay', '#ffffff', vc, null, null, 0, {});
    }
    m.opacity = op;
    m.transparent = transparent;
    m.depthWrite = depthWrite;
    m.side = sideOf(T, side);
    m.fog = fog;
    if (blending === 'additive') m.blending = T.AdditiveBlending;
    m.userData.filmRole = role;
    this._mats.push(m);
    if (key) this._cache[key] = m;
    return m;
  };

  /* opts utover ART §6.2: rough, metal, normalMap, normalScale, detail (geometrien har aFilm),
     eye (øyemateriale; material.userData.filmEye = { x: pupillfaktor, y: irisfaktor }), fig (figurlys uten aFilm) */
  LP._newMat = function (role, col, vc, map, emi, emiI, opts) {
    var T = this.T, m;
    if (role === 'unlit' || role === 'helper') {
      m = new T.MeshBasicMaterial({ color: col, vertexColors: vc, map: map });
      if (role === 'helper') m.toneMapped = false;
      return m;
    }
    m = new T.MeshStandardMaterial({ color: col, vertexColors: vc, map: map, roughness: opts.rough == null ? ROUGH[role] : +opts.rough, metalness: opts.metal || 0 });
    if (opts.normalMap) { m.normalMap = opts.normalMap; var ns = opts.normalScale == null ? 1 : opts.normalScale; m.normalScale.set(ns, ns); }
    var d = m.defines, fu = this._figU, u = { uFilmEnvSky: this._envU.sky, uFilmEnvGnd: this._envU.gnd };
    var fig = role === 'skin' || role === 'cloth' || role === 'hair' || opts.eye || opts.fig;
    if (role === 'skin') d.FILM_SKIN = '';
    else if (role === 'cloth') d.FILM_CLOTH = '';
    else if (role === 'hair') { d.FILM_HAIR = ''; if (opts.detail) d.FILM_HAIRMAT = ''; }
    else if (role === 'foliage') d.FILM_LEAF = '';
    if (opts.detail || opts.eye) d.FILM_DETAIL = '';
    if (opts.eye) {
      d.FILM_EYE = '';
      m.userData.filmEye = new T.Vector4(1, 1, 0, 0);
      u.uFilmEye = { value: m.userData.filmEye };
      u.uFilmIrisA = { value: new T.Color(opts.irisA || '#6b4226') }; u.uFilmIrisB = { value: new T.Color(opts.irisB || '#c98a4a') };
    }
    if (role === 'skin' && opts.detail) {
      var bl = new T.Color(opts.blush || '#ee8f74');
      u.uFilmBlush = { value: new T.Vector4(bl.r, bl.g, bl.b, opts.freckles || 0) };
      u.uFilmFace = { value: new T.Vector4(0.075, -0.05, 0, 0) }; u.uFilmNose = { value: new T.Vector4(0, -0.035, 0.14, 0) };
      m.userData.filmFace = u.uFilmFace.value; m.userData.filmNose = u.uFilmNose.value;
    }
    if (fig) {
      d.FILM_FIG = ''; d.FILM_RIM_MIX = role === 'hair' ? '0.55' : '0.25';
      u.uFilmRimPos = fu.pos; u.uFilmRimCol = fu.col; u.uFilmAmbK = fu.amb; u.uFilmEyeMin = fu.eyeMin;
    }
    if (opts.glasur) d.FILM_GLASUR = '';
    if (!this._q.rich) d.FILM_LOW = '';
    else if (this._env) m.envMap = this._env;
    m.userData.filmU = u;
    m.onBeforeCompile = filmCompile; m.customProgramCacheKey = filmKey;
    this._phys.push(m);
    if (emi != null) m.emissive.set(emi);
    else if (role === 'emissive') m.emissive.set(col);
    m.emissiveIntensity = emiI;
    return m;
  };

  /* Nøytralt omgivelseskart: lys himmel, mørkere bakke og to store «vinduer» som gir øyne,
     keramikk og glass noe å speile. Fargen og styrken kommer fra miljøet (setEnvLight). */
  LP._makeEnv = function (renderer) {
    var T = this.T;
    if (this._env || !T.PMREMGenerator) return;
    try {
      var sc = new T.Scene();
      var mat = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false,
        vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
        fragmentShader: `varying vec3 vD;
          float box( vec2 p, vec2 b, float s ) { vec2 q = abs( p ) - b; return 1.0 - smoothstep( - s, s, max( q.x, q.y ) ); }
          void main(){ vec3 d = normalize( vD );
            float l = mix( 0.30, 0.55, smoothstep( -0.25, 0.15, d.y ) ); l = mix( l, 1.0, smoothstep( 0.1, 0.9, d.y ) );
            float az = atan( d.x, d.z ), el = asin( clamp( d.y, -1.0, 1.0 ) );
            float w = box( vec2( az + 0.75, el - 0.72 ), vec2( 0.34, 0.27 ), 0.02 ) * ( 1.0 - 0.8 * box( vec2( az + 0.75, el - 0.72 ), vec2( 0.018, 0.4 ), 0.008 ) ) * ( 1.0 - 0.8 * box( vec2( az + 0.75, el - 0.72 ), vec2( 0.5, 0.015 ), 0.008 ) );
            w += 0.35 * box( vec2( az - 1.25, el - 0.45 ), vec2( 0.25, 0.4 ), 0.12 );
            gl_FragColor = vec4( vec3( l + 7.0 * w ), 1.0 ); }` });
      var g = new T.SphereGeometry(10, 48, 24);
      sc.add(new T.Mesh(g, mat));
      var pm = new T.PMREMGenerator(renderer), tm = renderer.toneMapping;
      renderer.toneMapping = T.NoToneMapping;
      this._envRT = pm.fromScene(sc, 0, 0.1, 50);
      renderer.toneMapping = tm;
      this._env = this._envRT.texture;
      pm.dispose(); g.dispose(); mat.dispose();
    } catch (e) { try { console.warn('[FilmLook] omgivelseskart hoppes over: ' + e.message); } catch (e2) { /* */ } this._env = null; }
  };
  /* Omgivelseslyset fra motoren: himmel- og bakkefarge (lineære [r, g, b]) × styrke 0–1. */
  LP.setEnvLight = function (sky, gnd, amb) {
    var k = Math.max(0, amb) * 1.15;
    this._envU.sky.value.setRGB(sky[0] * k, sky[1] * k, sky[2] * k);
    this._envU.gnd.value.setRGB(gnd[0] * k, gnd[1] * k, gnd[2] * k);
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
  /* Animasjonsfilm-stilen har ingen konturer. Funksjonen beholdes i API-et og gir alltid null. */
  LP.outline = function () { return null; };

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
    if (this._q.rich) this._makeEnv(renderer);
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
    // oyehvit-gulv: fullt i vanlige oppsett, 0 i silhuett og low-key (oyet folger da hudens lys)
    var te = Math.max(0, Math.min(1, (a - 0.035) / 0.12)); te = te * te * (3 - 2 * te);
    var ke = Math.max(0, Math.min(1, +arguments[4] || 0));
    this._figU.eyeMin.value = 0.16 * Math.max(te, ke);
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
    if (q.rich && !this._env && this._renderer) this._makeEnv(this._renderer);
    for (i = 0; i < this._phys.length; i++) {
      var pm = this._phys[i], low = pm.defines.FILM_LOW !== undefined;
      if (low === !q.rich) continue;
      if (q.rich) delete pm.defines.FILM_LOW; else pm.defines.FILM_LOW = '';
      pm.envMap = q.rich ? this._env : null;
      pm.needsUpdate = true;
    }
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
    if (this._envRT) { try { this._envRT.dispose(); } catch (e) { /* */ } this._envRT = null; this._env = null; }
    for (i = 0; i < this._posts.length; i++) this._posts[i].dispose();
    this._posts = [];
    this._geos = []; this._mats = []; this._texs = []; this._cache = {}; this._outCache = {};
    this._phys = []; this._blobs = []; this._blobMats = {}; this._lights = []; this._gradeU = [];
    this._renderer = null;
  };

  /* =====================================================================
   * Etterbehandling: AO (halv oppløsning) → glød (kvart) → sammensetning med
   * dybdeuskarphet, tonekurve, vignett og sRGB. Brukes av levende bilde og snapshot.
   * ===================================================================== */
  var PVS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
  var DEPTH_FN = `
uniform sampler2D tDepth; uniform float cNear; uniform float cFar;
varying vec2 vUv;
float viewDist( float d ) { return ( cNear * cFar ) / ( cFar - d * ( cFar - cNear ) ); }
float distAt( vec2 uv ) { return viewDist( textureLod( tDepth, uv, 0.0 ).x ); }
`;
  var AO_FS = DEPTH_FN + `
uniform vec2 uTan; uniform vec2 uTexel;
vec3 posAt( vec2 uv ) { float z = distAt( uv ); return vec3( ( uv * 2.0 - 1.0 ) * uTan * z, - z ); }
void main() {
	vec3 P = posAt( vUv );
	if ( - P.z > 60.0 ) { gl_FragColor = vec4( 1.0, 1.0, 0.0, 1.0 ); return; }
	vec3 l = P - posAt( vUv - vec2( uTexel.x, 0.0 ) ), r = posAt( vUv + vec2( uTexel.x, 0.0 ) ) - P;
	vec3 d = P - posAt( vUv - vec2( 0.0, uTexel.y ) ), u = posAt( vUv + vec2( 0.0, uTexel.y ) ) - P;
	vec3 N = normalize( cross( abs( l.z ) < abs( r.z ) ? l : r, abs( d.z ) < abs( u.z ) ? d : u ) );
	float R = clamp( - P.z * 0.10, 0.035, 0.75 );
	float pr = R / ( - P.z * uTan.y ) * 0.5;
	float ang = 6.28318 * fract( 52.9829189 * fract( dot( floor( gl_FragCoord.xy ), vec2( 0.06711056, 0.00583715 ) ) ) );
	float occ = 0.0;
	for ( int i = 0; i < 12; i ++ ) {
		float fi = ( float( i ) + 0.5 ) / 12.0;
		float a = ang + float( i ) * 2.39996;
		vec2 o = vec2( cos( a ) * uTan.y / uTan.x, sin( a ) ) * pr * fi;
		vec3 S = posAt( vUv + o ) - P;
		float dd = dot( S, S );
		float h = max( 0.0, dot( S, N ) - 0.012 * - P.z * 0.35 ) / sqrt( dd + 1e-6 );
		occ += h * smoothstep( 0.0, 1.0, 1.0 - dd / ( R * R * 1.4 ) );
	}
	float ao = clamp( 1.0 - occ / 12.0 * 2.3, 0.0, 1.0 );
	float z = clamp( - P.z / 64.0, 0.0, 0.9999 );
	gl_FragColor = vec4( ao, floor( z * 255.0 ) / 255.0, fract( z * 255.0 ), 1.0 );
}`;
  var AOB_FS = `
uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
float zz( vec4 c ) { return ( c.y + c.z / 255.0 ) * 64.0; }
void main() {
	vec4 c = textureLod( tSrc, vUv, 0.0 ); float z0 = zz( c ), s = c.x * 0.28, w = 0.28;
	for ( int i = 1; i < 5; i ++ ) {
		float f = float( i ), g = 0.24 * exp( - f * f * 0.12 );
		for ( int k = 0; k < 2; k ++ ) {
			vec4 t = textureLod( tSrc, vUv + uDir * ( k == 0 ? f : - f ), 0.0 );
			float ww = g * max( 0.0, 1.0 - abs( zz( t ) - z0 ) / ( 0.03 + 0.03 * z0 ) );
			s += t.x * ww; w += ww;
		}
	}
	gl_FragColor = vec4( s / w, c.yzw );
}`;
  var BRIGHT_FS = `
uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
vec3 b( vec2 o ) { vec3 c = min( textureLod( tSrc, vUv + o * uTexel, 0.0 ).rgb, vec3( 6.0 ) ); float l = max( c.r, max( c.g, c.b ) ); return c * smoothstep( 1.0, 2.6, l ); }
void main() { gl_FragColor = vec4( ( b( vec2( -1.0, -1.0 ) ) + b( vec2( 1.0, -1.0 ) ) + b( vec2( -1.0, 1.0 ) ) + b( vec2( 1.0, 1.0 ) ) ) * 0.25, 1.0 ); }`;
  var GAUSS_FS = `
uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
void main() { vec3 c = textureLod( tSrc, vUv, 0.0 ).rgb * 0.2270270;
	c += ( textureLod( tSrc, vUv + uDir * 1.3846154, 0.0 ).rgb + textureLod( tSrc, vUv - uDir * 1.3846154, 0.0 ).rgb ) * 0.3162162;
	c += ( textureLod( tSrc, vUv + uDir * 3.2307692, 0.0 ).rgb + textureLod( tSrc, vUv - uDir * 3.2307692, 0.0 ).rgb ) * 0.0702703;
	gl_FragColor = vec4( c, 1.0 ); }`;
  var COMP_FS = GRADE_GLSL + DEPTH_FN + `
uniform sampler2D tColor; uniform sampler2D tAO; uniform sampler2D tB1; uniform sampler2D tB2;
uniform float uFocus; uniform float uBlur; uniform float uMaxR; uniform vec2 uTexel; uniform float uAO; uniform float uBloom;
float coc( vec2 uv ) { float z = distAt( uv ); return clamp( abs( 1.0 - uFocus / max( z, 0.01 ) ) * uBlur * 1.25, 0.0, 1.0 ); }
vec3 colAt( vec2 uv ) {
	vec3 c = textureLod( tColor, uv, 0.0 ).rgb;
	if ( uAO > 0.0 ) { float a = mix( 1.0, textureLod( tAO, uv, 0.0 ).x, uAO ); c *= pow( vec3( a ), vec3( 0.86, 1.0, 1.08 ) ); }
	return c;
}
void main() {
	vec3 col = colAt( vUv );
	if ( uBlur > 0.001 ) {
		float c0 = coc( vUv ), r0 = c0 * uMaxR;
		if ( r0 > 0.5 ) {
			vec3 acc = col; float wsum = 1.0, rot = 6.28318 * fract( 52.9829189 * fract( dot( floor( gl_FragCoord.xy ), vec2( 0.06711056, 0.00583715 ) ) ) );   // dreid mønster per piksel: ingen ekko av kantene
			for ( int i = 0; i < 40; i ++ ) {
				float fi = float( i ) + 0.5, rr = sqrt( fi / 40.0 ) * r0, a = fi * 2.39996 + rot;
				vec2 uv = vUv + vec2( cos( a ), sin( a ) ) * rr * uTexel;
				float cs = min( coc( uv ), coc( uv + vec2( cos( a ), sin( a ) ) * 1.5 * uTexel ) ) * uMaxR, w = clamp( cs - rr + 1.0, 0.0, 1.0 ) * smoothstep( 0.2, 0.6, cs / r0 );   // skarpe naboer smitter ikke ut i det uskarpe
				vec3 t = colAt( uv );
				w *= 1.0 + 1.5 * smoothstep( 0.8, 2.0, max( t.r, max( t.g, t.b ) ) );   // lyspunkter holder seg som bokeh
				acc += t * w; wsum += w;
			}
			col = acc / wsum;
		}
	}
	if ( uBloom > 0.0 ) col += ( textureLod( tB1, vUv, 0.0 ).rgb * 0.45 + textureLod( tB2, vUv, 0.0 ).rgb * 0.55 ) * uBloom;
	gl_FragColor = vec4( filmGrade( col, vUv ), 1.0 );
	gl_FragColor.rgb += ( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5 ) / 255.0;   // mot striper i himmel og vegg
}`;

  function Post(look, renderer) {
    var T = look.T, self = this;
    this.look = look; this.r = renderer; this.T = T;
    this.scene = new T.Scene(); this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    this.rts = {}; this.mats = [];
    var one = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); one.needsUpdate = true; this.one = one;
    function M(fs, u) { var m = new T.ShaderMaterial({ uniforms: u, vertexShader: PVS, fragmentShader: fs, depthTest: false, depthWrite: false, toneMapped: false }); self.mats.push(m); return m; }
    var dep = this.dep = { tDepth: { value: null }, cNear: { value: 0.04 }, cFar: { value: 400 } };
    function mk(o) { for (var k in dep) o[k] = dep[k]; return o; }
    this.ao = M(AO_FS, mk({ uTan: { value: new T.Vector2(1, 1) }, uTexel: { value: new T.Vector2() } }));
    this.aob = M(AOB_FS, { tSrc: { value: null }, uDir: { value: new T.Vector2() } });
    this.bright = M(BRIGHT_FS, { tSrc: { value: null }, uTexel: { value: new T.Vector2() } });
    this.gauss = M(GAUSS_FS, { tSrc: { value: null }, uDir: { value: new T.Vector2() } });
    this.gu = look.gradeUniforms();
    this.comp = M(COMP_FS, mk({ uVignette: this.gu.uVignette, tColor: { value: null }, tAO: { value: one }, tB1: { value: one }, tB2: { value: one }, uFocus: { value: 2 }, uBlur: { value: 0 },
      uMaxR: { value: 10 }, uTexel: { value: new T.Vector2() }, uAO: { value: 0 }, uBloom: { value: 0 } }));
  }
  Post.prototype._rt = function (n, w, h, hdr) {
    var T = this.T, t = this.rts[n]; w = Math.max(2, w | 0); h = Math.max(2, h | 0);
    if (t && t.width === w && t.height === h) return t;
    if (t) t.dispose();
    t = this.rts[n] = new T.WebGLRenderTarget(w, h, { type: hdr ? T.HalfFloatType : T.UnsignedByteType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
    return t;
  };
  Post.prototype._pass = function (mat, target) {
    this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam);
  };
  /* o: { rt (med depthTexture), cam, focus, blur, maxR, ao 0–1, bloom 0–1, out: function () { setter målet } } */
  Post.prototype.render = function (o) {
    var q = this.look._q, w = o.rt.width, h = o.rt.height, c = this.comp.uniforms, cam = o.cam;
    this.dep.tDepth.value = o.rt.depthTexture; this.dep.cNear.value = cam.near; this.dep.cFar.value = cam.far;
    this.r.setScissorTest(false);
    var ao = q.ao * (o.ao == null ? 1 : o.ao), bl = q.bloom * (o.bloom == null ? 1 : o.bloom), g = this.gauss.uniforms;
    if (ao > 0.01) {
      var A = this._rt('a', w / 2, h / 2), B = this._rt('b', w / 2, h / 2), ta = Math.tan(cam.fov * Math.PI / 360);
      this.ao.uniforms.uTan.value.set(ta * cam.aspect, ta); this.ao.uniforms.uTexel.value.set(1 / w, 1 / h);
      this._pass(this.ao, A);
      this.aob.uniforms.tSrc.value = A.texture; this.aob.uniforms.uDir.value.set(1 / A.width, 0); this._pass(this.aob, B);
      this.aob.uniforms.tSrc.value = B.texture; this.aob.uniforms.uDir.value.set(0, 1 / A.height); this._pass(this.aob, A);
      c.tAO.value = A.texture;
    } else c.tAO.value = this.one;
    if (bl > 0.01) {
      var p = this._rt('p', w / 4, h / 4, true), p2 = this._rt('p2', w / 4, h / 4, true), m = this._rt('m', w / 8, h / 8, true), s = this._rt('s', w / 16, h / 16, true), s2 = this._rt('s2', w / 16, h / 16, true);
      this.bright.uniforms.tSrc.value = o.rt.texture; this.bright.uniforms.uTexel.value.set(1 / w, 1 / h); this._pass(this.bright, p);
      g.tSrc.value = p.texture; g.uDir.value.set(1 / p.width, 0); this._pass(this.gauss, p2);
      g.tSrc.value = p2.texture; g.uDir.value.set(0, 1 / p.height); this._pass(this.gauss, p);
      g.tSrc.value = p.texture; g.uDir.value.set(0.7 / m.width, 0.7 / m.height); this._pass(this.gauss, m);
      g.tSrc.value = m.texture; g.uDir.value.set(0.7 / s.width, -0.7 / s.height); this._pass(this.gauss, s);
      g.tSrc.value = s.texture; g.uDir.value.set(1 / s.width, 0); this._pass(this.gauss, s2);
      g.tSrc.value = s2.texture; g.uDir.value.set(0, 1 / s.height); this._pass(this.gauss, s);
      g.tSrc.value = s.texture; g.uDir.value.set(2 / s.width, 0); this._pass(this.gauss, s2);
      g.tSrc.value = s2.texture; g.uDir.value.set(0, 2 / s.height); this._pass(this.gauss, s);
      c.tB1.value = p.texture; c.tB2.value = s.texture;
    }
    c.uAO.value = ao > 0.01 ? ao : 0; c.uBloom.value = bl > 0.01 ? bl * 0.28 : 0;
    c.tColor.value = o.rt.texture; c.uFocus.value = Math.max(0.05, o.focus); c.uBlur.value = o.blur; c.uMaxR.value = o.maxR; c.uTexel.value.set(1 / w, 1 / h);
    this.quad.material = this.comp;
    o.out();
    this.r.render(this.scene, this.cam);
  };
  Post.prototype.dispose = function () {
    for (var k in this.rts) this.rts[k].dispose();
    this.rts = {};
    for (var i = 0; i < this.mats.length; i++) this.mats[i].dispose();
    this.quad.geometry.dispose(); this.one.dispose();
  };
  LP.createPost = function (renderer) { var p = new Post(this, renderer); this._posts.push(p); return p; };

  /* =====================================================================
   * Global
   * ===================================================================== */
  var FilmLook = {
    VERSION: VERSION,
    LEVELS: LEVELS,
    LAYERS: LAYERS,
    create: function (T, opts) {
      if (!T || !T.MeshStandardMaterial) throw new Error('FilmLook.create: mangler Three.js');
      return new Look(T, opts);
    },
    curves: { tone: function (x) { return toneShoulder(x); } }
  };

  window.FilmLook = FilmLook;
  window.Film = window.Film || {};
  window.Film.look = FilmLook;
})();
