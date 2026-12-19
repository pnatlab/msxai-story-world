import * as THREE from "three";

/** A finite light pulse sampled on the canonical ecosystem curve, including its existing gaps. */
export class JourneyPulse {
  private readonly count = 18;
  private readonly positions = new Float32Array(this.count * 3);
  private readonly colors = new Float32Array(this.count * 3);
  private readonly sizes = new Float32Array(this.count);
  private readonly geometry = new THREE.BufferGeometry();
  private readonly material = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { dpr: { value: 1 } },
    vertexShader: `attribute vec3 tint; attribute float size; varying vec3 vTint;
      uniform float dpr; void main(){vTint=tint;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=size*dpr;}`,
    fragmentShader: `varying vec3 vTint; void main(){float r=length(gl_PointCoord-.5)*2.;
      float glow=exp(-r*r*7.)*.38; float core=1.-smoothstep(.04,.30,r);
      gl_FragColor=vec4(vTint,(glow+core*.7)*(1.-smoothstep(.75,1.,r)));}`,
  });
  readonly object = new THREE.Points(this.geometry, this.material);
  private readonly ice = new THREE.Color("#b8edff");
  private readonly gold = new THREE.Color("#ffc04a");
  private readonly color = new THREE.Color();
  private readonly point = new THREE.Vector3();

  constructor() {
    this.geometry.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute("tint", new THREE.BufferAttribute(this.colors, 3));
    this.geometry.setAttribute("size", new THREE.BufferAttribute(this.sizes, 1));
    this.object.name = "project-h-journey-pulse";
    this.object.frustumCulled = false;
    this.object.renderOrder = 99;
  }

  update(curve: THREE.QuadraticBezierCurve3, progress: number, dpr: number) {
    this.material.uniforms.dpr.value = dpr;
    for (let i = 0; i < this.count; i++) {
      const trail = i / (this.count - 1);
      const distance = progress - trail * .23;
      const t = THREE.MathUtils.clamp(distance, 0, 1);
      curve.getPoint(t, this.point);
      this.point.toArray(this.positions, i * 3);
      this.color.copy(this.ice).lerp(this.gold, THREE.MathUtils.smoothstep(t, .15, .9));
      this.color.toArray(this.colors, i * 3);
      const visible = distance >= 0 && distance <= 1;
      this.sizes[i] = visible ? 24 * (1 - trail) ** 1.7 + 3 : 0;
    }
    for (const name of ["position", "tint", "size"]) this.geometry.getAttribute(name).needsUpdate = true;
  }

  dispose() {
    this.object.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}
