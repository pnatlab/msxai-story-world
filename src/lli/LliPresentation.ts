import * as THREE from "three";
import { createGalaxy } from "./galaxy";
import { restingMap, STARS, type MapBounds } from "./constellation";
import type { Star } from "./content";

const DISTANCE = 15;
const SPAN = 10;

/** The map's resting pose is also the accessible fallback. Only a selection moves the camera. */
export class LliPresentation {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(2 * Math.atan(SPAN / (2 * DISTANCE)) * 180 / Math.PI, 1, .1, 80);
  readonly projection = restingMap();
  private readonly layers = createGalaxy();
  private readonly previous = new THREE.Vector3();
  private readonly offset = new THREE.Vector3();
  private readonly goal = new THREE.Vector3();
  private readonly point = new THREE.Vector3();
  private started?: number;
  private selected?: Star;

  constructor() {
    this.scene.background = new THREE.Color("#030817");
    this.scene.add(this.layers.field, this.layers.galaxy);
  }

  update(now: number, width: number, height: number, ratio: number, map: MapBounds, selected: Star | undefined, reduced: boolean) {
    if (selected !== this.selected) {
      this.selected = selected;
      this.previous.copy(this.offset);
      const [x, y] = selected ? STARS[selected] : [.5, .5];
      this.goal.set((x-.5)*3.2, (.5-y)*2.4, selected ? .74 : 0);
      this.started = now;
    }
    const t = reduced || this.started === undefined ? 1 : THREE.MathUtils.clamp((now-this.started)/780, 0, 1);
    if (reduced) this.offset.set(0, 0, 0);
    else this.offset.lerpVectors(this.previous, this.goal, t*t*(3-2*t));
    const side = Math.max(map.width, map.height);
    const { x, y, z } = this.offset;
    this.layers.pixelRatio.value = ratio * Math.min(1, .52 + side/1550);
    this.camera.position.set(x, y, DISTANCE-z);
    // Pivot close to the stars on small screens to keep opposite labels in reach.
    const shift = map.width < 550 ? .025 : .17;
    this.camera.lookAt(x*shift, y*shift, 0);
    this.camera.setViewOffset(side, side, (side-map.width)/2-map.x, (side-map.height)/2-map.y, width, height);
    this.camera.updateMatrixWorld();
    // Unproject the authored layout to separate depth planes, then reproject the
    // DOM hit targets and their links through the very same camera as the dust.
    for (const id of Object.keys(STARS) as Star[]) {
      const [u,v,depth] = STARS[id];
      const unit = SPAN / side * (1-depth/DISTANCE);
      this.point.set((u-.5)*map.width*unit, (.5-v)*map.height*unit, depth).project(this.camera);
      this.projection[id].x = ((1+this.point.x)*width/2-map.x)/map.width;
      this.projection[id].y = ((1-this.point.y)*height/2-map.y)/map.height;
    }
    return t < 1;
  }

  get inspection() {
    return { selected: this.selected, camera: this.camera.position.toArray(),
      particles: this.layers.particles };
  }

  dispose() {
    this.layers.dispose();
    this.scene.clear();
  }
}
