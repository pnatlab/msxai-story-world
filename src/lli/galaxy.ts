import * as THREE from "three";

// The same winding law places clusters above the dust lanes and shapes the illuminated gas.
const WIND = 4.8;
const PITCH = 3.6;
const RADIUS = 6.7;

function seededRandom() {
  let state = 0x14c05;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function dust(random: () => number) {
  const bytes = new Uint8Array(256 * 256);
  for (let i = 0; i < bytes.length; i++) bytes[i] = random() * 256;
  const noise = new THREE.DataTexture(bytes, 256, 256, THREE.RedFormat);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.magFilter = noise.minFilter = THREE.LinearFilter;
  noise.needsUpdate = true;
  const material = new THREE.ShaderMaterial({
    uniforms: { grain: { value: noise }, emergence: { value: 1 } },
    side: THREE.DoubleSide,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: `
      varying vec2 p;
      void main() {
        p = uv * 2. - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      uniform sampler2D grain;
      uniform float emergence;
      float n(vec2 v) { return texture2D(grain, v / 256.).r - .5; }
      float clouds(vec2 v) {
        mat2 turn = mat2(1.62,1.31,-1.31,1.62);
        float f = 0., weight = .52;
        for (int i=0; i<6; i++) {
          f += weight*n(v);
          v = turn*v;
          weight *= .58;
        }
        return f;
      }
      void main() {
        float r = length(p);
        if (r >= 1.) discard;
        float winding = ${WIND} * log(1. + r * ${PITCH});
        float a = atan(p.y,p.x) - winding;
        vec2 q = vec2(cos(a),sin(a))*r;
        float turbulence = clouds(p*13.);
        float wisps = clouds(q*14. + turbulence*1.6);
        float knots = clouds(p*62.);
        float lanes = a + .8*turbulence + .23*wisps;
        float spiral = pow(.5+.5*cos(3.*lanes),5.);
        float filaments = pow(.5+.5*cos(9.*lanes + 8.*wisps),3.);
        float fracture = smoothstep(-.14,.27, wisps + .42*knots);
        float light = (.16 + spiral*.78 + filaments*.17)*(.16 + fracture*1.54);
        float outer = 1.-smoothstep(.22,.98,r + .13*turbulence);
        vec3 gas = mix(vec3(.10,.29,.61),vec3(.51,.32,.64),smoothstep(-.15,.42,turbulence-wisps));
        vec3 color = gas*outer*light*.78;
        color += vec3(.29,.59,.91)*outer*spiral*pow(max(0., knots+.42),3.);
        color += vec3(.26,.38,.64)*exp(-r*3.6);
        color += vec3(.06,.13,.28)*smoothstep(-.27,.46,turbulence+.4*knots)*outer;
        color += vec3(.96,.67,.51)*exp(-r*8.)*(.76 + .65*wisps);
        color *= 1. - .74*smoothstep(.13,.39,-wisps-.45*knots)*smoothstep(.03,.2,r);
        color += vec3(1.,.93,.78)*exp(-r*35.);
        gl_FragColor = vec4(color, emergence * (1.-smoothstep(.84,1.,r)));
      }`,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(RADIUS * 2, RADIUS * 2), material);
}

function stars(random: () => number, count: number, disk: boolean, pixelRatio: THREE.IUniform<number>) {
  const positions = new Float32Array(count * 3);
  const traits = new Float32Array(count * 3);
  const scatter = () => random() + random() + random() - 1.5;
  for (let i = 0; i < count; i++) {
    if (disk) {
      const r = .035 + .85 * random() ** 1.36;
      const angle = i % 3 * 2 * Math.PI / 3 + WIND * Math.log(1 + r * PITCH) + scatter() * (i % 4 ? .34 : 2.5);
      positions.set([RADIUS * r * Math.cos(angle), RADIUS * r * Math.sin(angle), scatter() * .34], i * 3);
    } else {
      positions.set([scatter()*29, scatter()*18, random()*27-21], i * 3);
    }
    const rare = random() ** (disk ? 24 : 8);
    traits.set([random(), rare, random()], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("traits", new THREE.BufferAttribute(traits, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { pixelRatio, disk: { value: disk ? 1 : 0 }, emergence: { value: 1 } },
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: `
      uniform float pixelRatio, disk, emergence;
      attribute vec3 traits;
      varying vec3 tint;
      varying float intensity, flare;
      void main(){
        vec3 point = position;
        if (disk > .5) {
          float spread = smoothstep(traits.z*.25, .92, emergence);
          float angle = (1.-spread)*2.7;
          point.xy = mat2(cos(angle),sin(angle),-sin(angle),cos(angle)) * point.xy;
          point *= .035+.965*spread;
        }
        vec4 view = modelViewMatrix*vec4(point,1.);
        gl_Position = projectionMatrix*view;
        flare = smoothstep(.92,1.,traits.y);
        float scale = clamp(12./-view.z,.6,1.5);
        gl_PointSize = pixelRatio * max(1.,scale * (.9 + traits.x*1.5 + traits.y*3.2 + flare*25.) * mix(1.,.63,disk));
        tint = mix(vec3(.35,.61,1.), vec3(.9,.85,1.),traits.z);
        if (traits.z > .935) tint = vec3(1.,.78,.55);
        intensity = emergence * mix(1., .07+.93*smoothstep(.30, .72, emergence), disk) * (.15+.27*traits.x+traits.y*.68)*mix(1.22,.64,disk);
      }`,
    fragmentShader: `
      varying vec3 tint;
      varying float intensity, flare;
      void main(){
        vec2 p = gl_PointCoord*2.-1.;
        float d = length(p);
        float rays = exp(-min(abs(p.x),abs(p.y))*48.)*max(0.,1.-d);
        float light = mix(exp(-d*d*4.), exp(-d*d*155.)+.28*exp(-d*4.)+.3*rays, flare);
        gl_FragColor = vec4(tint,light*intensity);
      }`,
  });
  return new THREE.Points(geometry, material);
}

export function createGalaxy() {
  const random = seededRandom();
  const pixelRatio = { value: 1 };
  const mist = dust(random);
  const swarm = stars(random, 34000, true, pixelRatio);
  const field = stars(random, 11500, false, pixelRatio);
  const galaxy = new THREE.Group();
  galaxy.rotation.set(-1.09, 0, .38, "ZXY");
  galaxy.add(mist, swarm);
  return {
    galaxy, field, pixelRatio,
    particles: field.geometry.attributes.position.count + swarm.geometry.attributes.position.count,
    reveal(progress: number) {
      swarm.material.uniforms.emergence.value = progress;
      mist.material.uniforms.emergence.value = THREE.MathUtils.smoothstep(progress, .20, 1);
      field.material.uniforms.emergence.value = .25 + progress*.75;
      galaxy.visible = progress > 0;
    },
    dispose() {
      mist.material.uniforms.grain.value.dispose();
      for (const object of [mist, swarm, field]) {
        object.geometry.dispose();
        object.material.dispose();
      }
    },
  };
}
