import * as THREE from "three";

/** Layered currents around an offset, folded nucleus. Each strand is a fixed curve. */
export function createIntentionCore() {
  const positions: number[] = [], colors: number[] = [];
  const point = (strand: number, angle: number) => {
    const radius = .47 + .12 * Math.sin(3 * angle + strand);
    const orbit = new THREE.Vector3(
      radius * Math.cos(angle) * (1.2 + .35 * Math.cos(strand)),
      radius * Math.sin(angle) + .14 * Math.cos(2 * angle + strand),
      .10 * Math.sin(5 * angle + strand),
    );
    return orbit.applyEuler(new THREE.Euler(strand * .43, strand * .57, strand * .48));
  };
  const colorsByStrand = [new THREE.Color("#68bdf5"), new THREE.Color("#e4f8ff"), new THREE.Color("#b8a2f1")];
  for (let strand = 0; strand < 17; strand++) {
    const color = colorsByStrand[strand % 3].clone().multiplyScalar(strand < 8 ? .85 : .46);
    for (let sample = 0; sample < 112; sample++) {
      // Gaps reveal the overlapping orbits and keep the outlines delicate.
      if (strand > 4 && Math.sin(sample * .085 + strand * .92) < -.33) continue;
      for (const distance of [sample, sample + 1]) {
        positions.push(...point(strand, distance * Math.PI / 56).toArray());
        colors.push(color.r, color.g, color.b);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const currents = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const group = new THREE.Group();
  group.add(new THREE.LineSegments(geometry, currents));
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 3.9), new THREE.ShaderMaterial({
    uniforms: { strength: { value: 1 } },
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `varying vec2 p;
      void main() { p = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `varying vec2 p; uniform float strength;
      void main() {
        vec2 warped = vec2(p.x, p.y+.24*abs(p.x));
        float r = length(warped);
        float pair = exp(-95.*length(warped-vec2(.033,.015))) + exp(-95.*length(warped+vec2(.033,-.015)));
        vec3 light = vec3(.15,.37,.78)*exp(-r*10.) + vec3(.36,.66,1.)*exp(-r*32.) + vec3(.84,.95,1.)*pair;
        gl_FragColor = vec4(light, strength * (1.-smoothstep(.64,1.,r)));
      }`,
  }));
  group.add(halo);
  return { group, update(scale: number, turn: number, opacity: number, intensity: number) {
    group.scale.setScalar(scale);
    group.rotation.z = turn;
    currents.opacity = opacity * .66;
    halo.material.uniforms.strength.value = opacity * intensity;
  }, dispose() {
    geometry.dispose();
    currents.dispose();
    halo.geometry.dispose();
    halo.material.dispose();
    group.removeFromParent();
  } };
}
