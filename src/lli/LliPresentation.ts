import * as THREE from "three";
import { createIntentionCore } from "./energy";
import { createGalaxy } from "./galaxy";
import { restingMap, STARS, type MapBounds } from "./constellation";
import { ELEVATION_LIMIT, MIN_DISTANCE, MAX_DISTANCE, type OrbitInput } from "./orbit";
import type { Star } from "./content";

const DISTANCE = 15;
const SPAN = 10;
const EXPANSION_MS = 3600;
const smooth = THREE.MathUtils.smoothstep;
export type LliPhase = "gateway" | "expanding" | "galaxy";

export class LliPresentation {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(2 * Math.atan(SPAN / (2 * DISTANCE)) * 180 / Math.PI, 1, .1, 80);
  readonly projection = restingMap();
  private readonly layers = createGalaxy();
  private core?: ReturnType<typeof createIntentionCore>;
  private readonly pose = new THREE.Vector3(0, 0, DISTANCE);
  private readonly from = this.pose.clone();
  private readonly target = this.pose.clone();
  private readonly point = new THREE.Vector3();
  private travelStarted?: number;
  private expandedAt?: number;
  private manual = false;
  private selected?: Star;
  private phase: LliPhase = "gateway";
  private assembled = 0;

  constructor() {
    this.scene.background = new THREE.Color("#030817");
    this.core = createIntentionCore();
    this.scene.add(this.layers.field, this.layers.galaxy, this.core.group);
    this.layers.reveal(0);
  }

  orbit(input: OrbitInput) {
    this.manual = true;
    this.travelStarted = undefined;
    const [azimuth, elevation, distance] = this.pose.toArray();
    this.pose.set(azimuth + (input.azimuth ?? 0),
      THREE.MathUtils.clamp(elevation + (input.elevation ?? 0), -ELEVATION_LIMIT, ELEVATION_LIMIT),
      THREE.MathUtils.clamp(distance * Math.exp(input.zoom ?? 0), MIN_DISTANCE, MAX_DISTANCE));
  }

  overview() {
    this.manual = false;
    this.selected = undefined;
    this.beginTravel(0, 0, DISTANCE, performance.now());
  }

  private beginTravel(azimuth: number, elevation: number, distance: number, now: number) {
    // Reset by the shorter arc even after several complete revolutions.
    if (Math.abs(this.pose.x - azimuth) > Math.PI) {
      this.pose.x = azimuth + THREE.MathUtils.euclideanModulo(this.pose.x - azimuth + Math.PI, 2*Math.PI) - Math.PI;
    }
    this.from.copy(this.pose);
    this.target.set(azimuth, elevation, distance);
    this.travelStarted = now;
  }

  update(now: number, width: number, height: number, ratio: number, map: MapBounds, selected: Star | undefined, reduced: boolean,
    phase: LliPhase = "galaxy", source: MapBounds = map) {
    this.phase = phase;
    this.assembled = 0;
    let framing = source;
    this.layers.galaxy.position.set(0, 0, 0);
    if (phase === "expanding") {
      this.expandedAt ??= now;
      const elapsed = reduced ? EXPANSION_MS : now-this.expandedAt;
      const gather = smooth(elapsed, 0, 700);
      const expand = smooth(elapsed, 700, 2870);
      this.assembled = expand;
      const travel = smooth(elapsed, 425, EXPANSION_MS);
      const lerp = THREE.MathUtils.lerp;
      framing = { x: lerp(source.x, map.x, travel), y: lerp(source.y, map.y, travel),
        width: lerp(source.width, map.width, travel), height: lerp(source.height, map.height, travel) };
      this.core?.update(2.1 - .43*gather + 4*expand, .22 + .5*gather + 1.1*expand, 1-expand, 1+.62*gather);
    } else if (phase === "gateway") {
      this.core?.update(2.1, .22, 1, 1);
    } else {
      this.assembled = 1;
      this.core?.dispose();
      this.core = undefined;
      framing = map;
    }
    this.layers.reveal(this.assembled);

    if (selected !== this.selected) {
      this.selected = selected;
      if (!this.manual && !reduced) {
        const [x, y] = selected ? STARS[selected] : [.5, .5];
        this.beginTravel((x-.5)*.20, (.5-y)*.15, selected ? 14.48 : DISTANCE, now);
      }
    }

    const t = reduced || this.travelStarted === undefined ? 1 : smooth(now, this.travelStarted, this.travelStarted + 690);
    if (this.travelStarted !== undefined) {
      this.pose.lerpVectors(this.from, this.target, t);
      if (t === 1) this.travelStarted = undefined;
    }
    const [azimuth, elevation, radius] = this.pose.toArray();
    const inclination = phase === "expanding" ? .16 * Math.sin(Math.PI * this.assembled) : 0;
    const distance = phase === "expanding" ? radius + 2.8 * Math.sin(Math.PI * this.assembled) : radius;
    this.camera.position.set(distance*Math.sin(azimuth+inclination)*Math.cos(elevation),
      distance*Math.sin(elevation), distance*Math.cos(azimuth+inclination)*Math.cos(elevation));
    this.camera.lookAt(0, 0, 0);
    const side = Math.max(framing.width, framing.height);
    this.layers.pixelRatio.value = ratio * Math.min(1, .52 + side/1550);
    this.camera.setViewOffset(side, side, (side-framing.width)/2-framing.x, (side-framing.height)/2-framing.y, width, height);
    this.camera.updateMatrixWorld();
    for (const id of Object.keys(STARS) as Star[]) {
      const [u,v,depth] = STARS[id];
      const unit = SPAN / Math.max(map.width, map.height) * (1-depth/DISTANCE);
      this.point.set((u-.5)*map.width*unit, (.5-v)*map.height*unit, depth).project(this.camera);
      this.projection[id].x = ((1+this.point.x)*width/2-map.x)/map.width;
      this.projection[id].y = ((1-this.point.y)*height/2-map.y)/map.height;
    }
    return phase === "expanding" ? !this.expansionComplete(now, reduced) : t < 1;
  }

  expansionComplete(now: number, reduced: boolean) {
    return reduced || now - (this.expandedAt ?? now) >= EXPANSION_MS;
  }

  get manuallyPositioned() { return this.manual; }

  get inspection() {
    return { phase: this.phase, selected: this.selected, camera: this.camera.position.toArray(),
      orbit: this.pose.toArray(), manual: this.manual, particles: this.layers.particles, core: Boolean(this.core) };
  }

  dispose() {
    this.core?.dispose();
    this.layers.dispose();
    this.scene.clear();
  }
}
