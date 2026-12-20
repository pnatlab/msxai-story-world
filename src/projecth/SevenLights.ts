import * as THREE from "three";

export const SEVEN_LIGHTS = [
  { name: "Viewer", color: "#57e6ba", angle: 145, depth: -.35 },
  { name: "Plan", color: "#69aaff", angle: 90, depth: -1.05 },
  { name: "Wave", color: "#ac8bff", angle: 35, depth: -.55 },
  { name: "IU", color: "#ed9bc8", angle: -35, depth: .45 },
  { name: "Entry", color: "#efb65d", angle: -90, depth: .85 },
  { name: "Kernel", color: "#83dfff", angle: -145, depth: .15 },
] as const;

const clamp = THREE.MathUtils.clamp;
const ease = (x: number) => THREE.MathUtils.smoothstep(clamp(x, 0, 1), 0, 1);
const GOLD = new THREE.Color("#ffe1a3").convertLinearToSRGB();
const IVORY = new THREE.Color("#fff7dd").convertLinearToSRGB();
const STEPS = 48;

// One instanced camera-facing shell batch. The analytic sphere normal gives each
// orb a glass edge, curved highlight and transparent interior without textures.
const shellVertex = `
attribute vec3 center, tint;
attribute float radius, visibility;
varying vec2 vUv; varying vec3 vTint; varying float vVisibility;
void main() {
  vUv=uv*2.-1.; vTint=tint; vVisibility=visibility;
  vec4 view=modelViewMatrix*vec4(center,1.);
  view.xy+=position.xy*radius*2.9;
  gl_Position=projectionMatrix*view;
}`;
const shellFragment = `
varying vec2 vUv; varying vec3 vTint; varying float vVisibility;
void main(){
  vec2 p=vUv*1.45; float r=length(p);
  float halo=exp(-r*r*2.8)*.14*(1.-smoothstep(1.05,1.44,r));
  float disk=1.-smoothstep(.97,1.015,r);
  float z=sqrt(max(0.,1.-dot(p,p)));
  float rim=pow(1.-z,2.4)*disk;
  float shine=exp(-dot(p-vec2(-.34,.43),p-vec2(-.34,.43))*16.)*disk;
  float reflected=exp(-pow((r-.85)*13.,2.))*smoothstep(-.05,.85,p.y-p.x*.28)*disk;
  vec3 tint=mix(vTint,vec3(.93,.98,1.),rim*.42+shine*.58);
  float alpha=halo+disk*(.045+.14*z)+rim*.29+shine*.45+reflected*.12;
  gl_FragColor=vec4(tint,alpha*vVisibility);
}`;
const lineVertex = `attribute vec3 tint; attribute float visibility; varying vec3 vTint; varying float vVisibility;
void main(){vTint=tint;vVisibility=visibility;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const lineFragment = `varying vec3 vTint;varying float vVisibility;void main(){gl_FragColor=vec4(vTint,vVisibility);}`;
const pointVertex = `attribute vec3 tint; attribute float visibility, radius; uniform float dpr;
varying vec3 vTint;varying float vVisibility;
void main(){vTint=tint;vVisibility=visibility;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=radius*dpr;}`;
const pointFragment = `varying vec3 vTint;varying float vVisibility;
void main(){float r=length(gl_PointCoord-.5)*2.;float a=exp(-r*r*5.)*.25+(1.-smoothstep(.03,.30,r))*.75;
gl_FragColor=vec4(mix(vTint,vec3(1.),.18),a*vVisibility*(1.-smoothstep(.75,1.,r)));}`;

type Stroke = { points: THREE.Vector3[]; strength: number };
const curve = (sample: (t: number) => THREE.Vector3, strength = 1): Stroke => ({
  points: Array.from({ length: STEPS + 1 }, (_, i) => sample(i / STEPS * Math.PI * 2)), strength,
});
function ellipse(rx: number, ry: number, y = 0, tilt = 0, strength = 1): Stroke {
  return curve(t => new THREE.Vector3(rx * Math.cos(t), y + ry * Math.sin(t), .28 * Math.sin(t))
    .applyAxisAngle(new THREE.Vector3(0, 0, 1), tilt), strength);
}

// Shapes match the visual language of the six observation orbs: lens, stacked
// planes, wave, petals, intersecting diamond loops and open contextual arcs.
function signature(index: number): Stroke[] {
  const ring = (r: number, y: number, strength: number) => curve(t =>
    new THREE.Vector3(r * Math.cos(t), y + .20 * Math.sin(t), r * Math.sin(t)), strength);
  const paths = [ring(1.04, 0, .57), ring(1.10, -.70, .73)];
  switch (index) {
    case 0:
      paths.push(ellipse(.68, .28, 0, .13), { points: [new THREE.Vector3(-.47, -.04, .15), new THREE.Vector3(.47, .04, .15)], strength: 1 });
      break;
    case 1:
      for (const y of [-.31, 0, .31]) paths.push(ellipse(.52, .10, y, .02));
      break;
    case 2:
      for (const y of [-.19, .03, .25]) paths.push(curve(t => {
        const u = t / (Math.PI * 2);
        return new THREE.Vector3(-.62 + 1.24 * u, y + .17 * Math.sin(u * Math.PI * 2), .12);
      }));
      break;
    case 3:
      paths.push(curve(t => {
        const r = .66 * Math.cos(2.5 * t);
        return new THREE.Vector3(r * Math.cos(t), r * Math.sin(t), .14 * Math.sin(t));
      }));
      break;
    case 4:
      paths.push(ellipse(.36, .77, 0, -.48), ellipse(.72, .43, 0, .62));
      break;
    case 5:
      for (const rotation of [-.5, .9]) paths.push(curve(t => {
        const a = t * .84 + .28;
        return new THREE.Vector3(.45 * Math.cos(a), .72 * Math.sin(a), .2 * Math.cos(a))
          .applyAxisAngle(new THREE.Vector3(0, 0, 1), rotation);
      }));
      break;
  }
  return paths;
}

const MOTES_PER_LIGHT = 24;
const STREAM_STEPS = 56;
export class SevenLights {
  readonly group = new THREE.Group();
  private readonly curves = SEVEN_LIGHTS.map((_, index) => signature(index));
  private readonly colors = SEVEN_LIGHTS.map(light => new THREE.Color(light.color).convertLinearToSRGB());
  private readonly shells = new THREE.InstancedBufferGeometry();
  private readonly shellMaterial = new THREE.ShaderMaterial({vertexShader:shellVertex, fragmentShader:shellFragment, transparent:true, depthWrite:false});
  private readonly lineGeometry = new THREE.BufferGeometry();
  private readonly lineMaterial = new THREE.ShaderMaterial({vertexShader:lineVertex, fragmentShader:lineFragment, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending});
  private readonly pointsGeometry = new THREE.BufferGeometry();
  private readonly pointsMaterial = new THREE.ShaderMaterial({vertexShader:pointVertex, fragmentShader:pointFragment, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, uniforms:{dpr:{value:1}}});
  private readonly shellMesh = new THREE.Mesh(this.shells, this.shellMaterial);
  private readonly lines = new THREE.LineSegments(this.lineGeometry, this.lineMaterial);
  private readonly motes = new THREE.Points(this.pointsGeometry, this.pointsMaterial);
  private readonly temporary = new THREE.Vector3();
  private readonly tint = new THREE.Color();
  private lineIndex = 0;
  private pointIndex = 0;

  constructor() {
    const plane = new THREE.PlaneGeometry(1, 1);
    this.shells.setIndex(plane.index);
    this.shells.setAttribute("position", plane.getAttribute("position"));
    this.shells.setAttribute("uv", plane.getAttribute("uv"));
    plane.dispose();
    this.shells.instanceCount = SEVEN_LIGHTS.length;
    this.shells.setAttribute("center", new THREE.InstancedBufferAttribute(new Float32Array(18), 3));
    this.shells.setAttribute("tint", new THREE.InstancedBufferAttribute(new Float32Array(18), 3));
    this.shells.setAttribute("radius", new THREE.InstancedBufferAttribute(new Float32Array(6), 1));
    this.shells.setAttribute("visibility", new THREE.InstancedBufferAttribute(new Float32Array(6), 1));
    const lineCount = 2 * (this.curves.flat().reduce((n, path) => n + path.points.length - 1, 0) + SEVEN_LIGHTS.length * STREAM_STEPS * 2);
    this.allocate(this.lineGeometry, lineCount);
    this.allocate(this.pointsGeometry, SEVEN_LIGHTS.length * MOTES_PER_LIGHT);
    this.pointsGeometry.setAttribute("radius", new THREE.BufferAttribute(new Float32Array(SEVEN_LIGHTS.length * MOTES_PER_LIGHT), 1));
    for (const [order, object] of [this.shellMesh, this.lines, this.motes].entries()) {
      object.frustumCulled = false;
      object.renderOrder = 4 + order;
      this.group.add(object);
    }
    this.group.name = "project-h-seven-lights";
    this.group.visible = false;
  }

  private allocate(geometry: THREE.BufferGeometry, count: number) {
    for (const name of ["position", "tint"]) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute("visibility", new THREE.BufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage));
  }

  private line(a: THREE.Vector3, b: THREE.Vector3, tint: THREE.Color, alpha: number) {
    const position = this.lineGeometry.getAttribute("position"), color = this.lineGeometry.getAttribute("tint"), visibility = this.lineGeometry.getAttribute("visibility");
    for (const p of [a, b]) {
      position.setXYZ(this.lineIndex, p.x, p.y, p.z);
      color.setXYZ(this.lineIndex, tint.r, tint.g, tint.b);
      visibility.setX(this.lineIndex++, alpha);
    }
  }

  private mote(p: THREE.Vector3, tint: THREE.Color, alpha: number, size: number) {
    this.pointsGeometry.getAttribute("position").setXYZ(this.pointIndex, p.x, p.y, p.z);
    this.pointsGeometry.getAttribute("tint").setXYZ(this.pointIndex, tint.r, tint.g, tint.b);
    this.pointsGeometry.getAttribute("visibility").setX(this.pointIndex, alpha);
    this.pointsGeometry.getAttribute("radius").setX(this.pointIndex++, size);
  }

  /** All geometry is evaluated from the shared cinematic clock; no private loop. */
  update(awakening: number, transmission: number, convergence: number, aspect: number, dpr: number, elapsed: number) {
    this.group.visible = awakening > 0 && convergence < 1;
    if (!this.group.visible) return;
    this.lineIndex = this.pointIndex = 0;
    this.pointsMaterial.uniforms.dpr.value = dpr;
    const portrait = aspect < .85;
    const extentX = portrait ? 5.0 * aspect : Math.min(5.8, 4.8 * aspect);
    const extentY = portrait ? 3.8 : 3.25;
    const baseRadius = portrait ? Math.min(.78, 1.31 * aspect) : .92;
    const contraction = ease(convergence);
    const unity = ease((convergence - .25) / .75);
    const streamEnergy = ease(transmission * 2) * (1 - ease((convergence - .68) / .32));
    for (const [index, light] of SEVEN_LIGHTS.entries()) {
      const emerge = ease((awakening - index * .055) / .65);
      const angle = THREE.MathUtils.degToRad(light.angle) + .12 * Math.sin(elapsed / 2500) + contraction * .52;
      const spread = (.78 + .22 * emerge) * (1 - contraction * .92);
      const center = new THREE.Vector3(Math.cos(angle) * extentX * spread, Math.sin(angle) * extentY * spread, light.depth * spread);
      const radius = baseRadius * (.72 + .28 * emerge) * (1 - contraction * .59);
      const alpha = emerge * (1 - ease((convergence - .56) / .44));
      this.tint.copy(this.colors[index]).lerp(GOLD, unity * .82);
      this.shells.getAttribute("center").setXYZ(index, center.x, center.y, center.z);
      this.shells.getAttribute("tint").setXYZ(index, this.tint.r, this.tint.g, this.tint.b);
      this.shells.getAttribute("radius").setX(index, radius);
      this.shells.getAttribute("visibility").setX(index, alpha);
      const rotation = new THREE.Euler(.06 * Math.sin(index + elapsed / 2200), .13 * Math.sin(index + elapsed / 2800), .08 * Math.cos(index));
      for (const path of this.curves[index]) {
        let previous = path.points[0].clone().applyEuler(rotation).multiplyScalar(radius).add(center);
        for (const source of path.points.slice(1)) {
          const next = source.clone().applyEuler(rotation).multiplyScalar(radius).add(center);
          this.line(previous, next, this.tint, alpha * path.strength * .85);
          previous = next;
        }
      }
      if (streamEnergy <= 0) continue;
      // Curved trajectories share an inward sweeping direction. They maintain
      // their own tint, slowly turning ivory where the streams touch Monday.
      const origin = center.clone().multiplyScalar(.87);
      const bend = origin.clone().multiplyScalar(.48).add(new THREE.Vector3(-Math.sin(angle) * 1.25 * spread, Math.cos(angle) * 1.25 * spread, -.85 * spread));
      const destination = new THREE.Vector3(0, 0, .12);
      const stream = new THREE.QuadraticBezierCurve3(origin, bend, destination);
      const reach = ease(transmission * 1.65);
      const echo = new THREE.QuadraticBezierCurve3(origin, bend.clone().add(new THREE.Vector3(Math.sin(angle) * .40 * spread, -Math.cos(angle) * .40 * spread, .18)), destination);
      let previous = stream.getPoint(0), previousEcho = echo.getPoint(0);
      for (let j = 1; j <= STREAM_STEPS; j++) {
        const t = j / STREAM_STEPS * reach;
        const next = stream.getPoint(t);
        this.tint.copy(this.colors[index]).lerp(IVORY, ease(t * .88 + unity * .7));
        this.line(previous, next, this.tint, streamEnergy * alpha * (.32 + .48 * Math.sin(Math.PI * t)));
        const nextEcho = echo.getPoint(t);
        this.line(previousEcho, nextEcho, this.tint, streamEnergy * alpha * .19 * Math.sin(Math.PI * t));
        previous = next;
        previousEcho = nextEcho;
      }
      for (let j = 0; j < MOTES_PER_LIGHT; j++) {
        const interval = (j + .32 * Math.sin(j * 2.31 + index)) / MOTES_PER_LIGHT;
        const t = (interval + transmission * 1.13 + index * .023 + convergence * .6 + 1) % 1;
        if (t > reach) continue;
        stream.getPoint(t, this.temporary);
        this.tint.copy(this.colors[index]).lerp(IVORY, ease(t * .85 + unity * .72));
        const pulse = Math.sin(Math.PI * t);
        const packet = .25 + .75 * Math.pow(.5 + .5 * Math.cos(t * Math.PI * 4 - elapsed / 240 + index * .8), 2);
        this.mote(this.temporary, this.tint, streamEnergy * alpha * (.12 + .68 * pulse * packet), (portrait ? 5 : 7) + 12 * pulse * packet);
      }
    }
    this.lineGeometry.setDrawRange(0, this.lineIndex);
    this.pointsGeometry.setDrawRange(0, this.pointIndex);
    for (const geometry of [this.shells, this.lineGeometry, this.pointsGeometry]) {
      for (const attribute of Object.values(geometry.attributes)) attribute.needsUpdate = true;
    }
  }

  get inspection() { return { visible: this.group.visible, orbs: SEVEN_LIGHTS.map(light => light.name), maxMotes: SEVEN_LIGHTS.length * MOTES_PER_LIGHT }; }

  dispose() {
    this.group.removeFromParent();
    for (const geometry of [this.shells, this.lineGeometry, this.pointsGeometry]) geometry.dispose();
    for (const material of [this.shellMaterial, this.lineMaterial, this.pointsMaterial]) material.dispose();
  }
}
