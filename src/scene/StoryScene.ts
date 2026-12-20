import * as THREE from "three";
import { CameraDirector } from "./CameraDirector";
import { ecosystemCamera, LivingEcosystemPresentation } from "./LivingEcosystemPresentation";
import { AMBIENT_FIELD_V0_1 } from "./ambientField";
import { frameForAspect, intentionCoherence } from "./cameraFraming";
import { createUranianEnvironment } from "./uranianEnvironment";
import type { StoryState } from "../story/storyState";
import type { CameraState, Relationship, StoryWorldDefinition, WorldNode } from "../world/world.schema";
import type { NtsPresentation } from "../nts/NtsPresentation";
import type { NtsState } from "../nts/visitState";
import type { MemoryId } from "../nts/content";
import type { MindHomePresentation } from "../mindhome/MindHomePresentation";
import type { ImageRect, MindHomeCondition } from "../mindhome/registration";
import { JourneyPulse } from "../projecth/JourneyPulse";
import type { ProjectHPresentation } from "../projecth/ProjectHPresentation";
import type { ProjectHPhase } from "../projecth/content";
import type { LliPresentation, LliPhase } from "../lli/LliPresentation";
import type { OrbitInput } from "../lli/orbit";
import type { Star } from "../lli/content";
import type { MapBounds, Projection } from "../lli/constellation";
import type { MssPresentation } from "../mss/MssPresentation";
import { workspaceMotion } from "../mss/workspaceMotion";

export interface SceneInspection {
  readonly rendererType: "WebGLRenderer";
  readonly cameraType: "PerspectiveCamera";
  readonly cameraPosition: readonly [number, number, number];
  readonly cameraTarget: readonly [number, number, number];
  readonly sceneObjectPositions: Readonly<Record<string, readonly [number, number, number]>>;
  readonly semanticNodeCount: number;
  readonly ambientNodeCount: number;
  readonly semanticConnectionCount: number;
  readonly ambientConnectionCount: number;
  readonly activeStoryBeat: string;
  readonly selectedNode?: string;
  readonly renderLoopActive: boolean;
  readonly usesRaycasting: true;
  readonly disposed: boolean;
  readonly renderCount: number;
  readonly drawCalls: number;
  readonly triangles: number;
  readonly geometryCount: number;
  readonly materialCount: number;
  readonly transportObjectCount: number;
  readonly intentionCoherence: number;
  readonly livingEcosystem: LivingEcosystemPresentation["inspection"];
  readonly nts?: NtsPresentation["inspection"];
  readonly mindhome?: MindHomePresentation["inspection"] & { imageBounds?: ImageRect };
  readonly lli?: LliPresentation["inspection"];
  readonly projectH?: ProjectHPresentation["inspection"];
  readonly projectHJourney?: { phase: "overview" | "travel"; progress: number };
  readonly mss?: MssPresentation["inspection"] & { drawCalls: number };
  readonly gpu: { geometries: number; textures: number };
}

export interface StorySceneOptions {
  readonly world: StoryWorldDefinition;
  readonly reducedMotion: boolean;
  readonly onSelectNode: (nodeId: string) => void;
  readonly onRender: () => void;
  readonly onClearSelection?: () => void;
  readonly onNtsPresence?: () => void;
  readonly onNtsMemory?: (id: MemoryId) => void;
  readonly onNtsImageFailure?: (id: MemoryId) => void;
  readonly onNtsPresenceFailure?: () => void;
  readonly lliFrame: () => { map: MapBounds; source: MapBounds; selected?: Star; phase: LliPhase };
  readonly onLliProjection: (points?: Projection, manual?: boolean) => void;
  readonly onLliExpanded: () => void;
  readonly onProjectHJourneyArrived?: () => void;
  readonly onProjectHJourneyLight?: (gold: boolean) => void;
  readonly onProjectHVisual?: (ready: boolean) => void;
  readonly onProjectHPhase?: (phase: ProjectHPhase) => void;
  readonly onMssVisual?: (ready: boolean) => void;
  readonly onMssOrbPosition?: (x: number, y: number) => void;
  readonly onMssWorkspaceRevealed?: () => void;
}

type NodeVisual = {
  readonly group: THREE.Group;
  readonly ornament: THREE.Group;
  readonly hitTarget: THREE.Object3D;
  readonly focusShell: THREE.Mesh;
};

type ConnectionVisual = {
  readonly group: THREE.Group;
  readonly relationship: Relationship;
};

type AmbientVisual = {
  readonly object: THREE.Object3D;
  readonly revealAtBeat: number;
};

const BACKGROUND = new THREE.Color("#030b1c");
const WARM = new THREE.Color("#f2d6a0");
const ICE = new THREE.Color("#bff5ff");

export class StoryScene {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.PerspectiveCamera;
  public readonly director: CameraDirector;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly nodeVisuals = new Map<string, NodeVisual>();
  private readonly nodeTargets: THREE.Object3D[] = [];
  private readonly relationshipVisuals = new Map<string, ConnectionVisual>();
  private readonly ambientVisuals: AmbientVisual[] = [];
  private readonly ocean: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly resizeObserver: ResizeObserver;
  private pointerStart?: THREE.Vector2;
  private animationFrame?: number;
  private active = true;
  private reducedMotion: boolean;
  private currentState?: StoryState;
  private disposed = false;
  private fieldMotionUntil = 0;
  private manualInteractionUntil = 0;
  private renderCount = 0;
  private hoverNodeId?: string;
  private aurora?: THREE.ShaderMaterial;
  private coherenceStartedAt = -Infinity;
  private coherence = 1;
  private readonly projectionVector = new THREE.Vector3();
  private lastPortrait = false;
  private allowManualControl = false;
  private nutuensaiJourneyActive = false;
  private nutuensaiJourneyFocused = false;
  private readonly ecosystem: LivingEcosystemPresentation;
  private savedCamera?: CameraState;
  private savedPortrait = false;
  private readonly overviewBackground = new THREE.Color("#102c41");
  private readonly frameBackground = new THREE.Color();
  private readonly ntsBackground = new THREE.Color("#557780");
  private nts?: NtsPresentation;
  private ntsState?: NtsState;
  private ntsGeneration = 0;
  private ntsLoadFailed = false;
  private mindhome?: MindHomePresentation;
  private mindhomeActive = false;
  private mindhomeGeneration = 0;
  private mindhomeBounds?: () => ImageRect;
  private mindhomeReturnCamera?: CameraState;
  private mindhomeReturnPortrait = false;
  private projectHJourney?: { pulse: JourneyPulse; travelAt?: number; progress: number; gold?: boolean };
  private projectH?: ProjectHPresentation;
  private projectHVisit?: { portrait: boolean; camera: CameraState; activated: boolean; phase: ProjectHPhase };
  private lli?: LliPresentation;
  private lliVisit?: { portrait: boolean; camera: CameraState; approachUntil: number };
  private mss?: MssPresentation;
  private mssVisit?: {
    progress: number;
    portrait: boolean;
    camera: CameraState;
    visual: boolean;
    arrivedAt?: number;
    revealAt?: number;
    revealDone?: boolean;
  };
  private contextLost = false;

  public constructor(private readonly container: HTMLElement, private readonly options: StorySceneOptions) {
    this.reducedMotion = options.reducedMotion;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "low-power" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setClearColor(BACKGROUND, 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.className = "story-canvas";
    this.renderer.domElement.setAttribute("aria-hidden", "true");
    this.container.append(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 220);
    this.camera.position.set(7.2, 6.2, 20);
    this.director = new CameraDirector(this.camera, this.renderer.domElement, this.reducedMotion);
    this.scene.fog = new THREE.FogExp2("#06132b", 0.021);

    this.scene.add(new THREE.HemisphereLight("#bcefff", "#020817", 1.2));
    const humanLight = new THREE.PointLight("#f6d9a3", 18, 23, 2);
    humanLight.position.set(-1, 5, 5);
    this.scene.add(humanLight);
    const fieldLight = new THREE.PointLight("#7addf3", 24, 42, 2);
    fieldLight.position.set(1, 8, -7);
    this.scene.add(fieldLight);

    this.createCosmicEnvironment();
    this.ocean = this.createOcean();
    this.scene.add(this.ocean);
    this.createOceanTraces();
    this.createAmbientField();
    this.createSemanticNodes();
    this.createSemanticRelationships();
    this.ecosystem = new LivingEcosystemPresentation(this.options.world, this.nodeVisuals);
    this.scene.add(this.ecosystem.group);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    this.renderer.domElement.addEventListener("pointerdown", this.onPointerDown);
    this.renderer.domElement.addEventListener("pointermove", this.onPointerMove);
    this.renderer.domElement.addEventListener("pointerup", this.onPointerUp);
    this.renderer.domElement.addEventListener("webglcontextlost", this.onContextLost);
    this.renderer.domElement.addEventListener("webglcontextrestored", this.onContextRestored);
    this.resize();
  }

  public present(state: StoryState, moveCamera = true, immediate = false): void {
    const previousBeat = this.currentState?.beatIndex;
    this.currentState = state;
    if (this.ecosystem.isOpen) return;
    const beat = this.options.world.beats[state.beatIndex];
    this.allowManualControl = this.getCameraState(beat.cameraStateId).allowManualControl;
    const visibleNodeIds = state.mode === "free" ? this.options.world.nodes.map((node) => node.id) : beat.revealNodeIds;
    const visibleRelationshipIds = state.mode === "free"
      ? this.options.world.relationships.map((relationship) => relationship.id)
      : beat.revealRelationshipIds;

    this.nodeVisuals.forEach((visual, id) => {
      visual.group.visible = visibleNodeIds.includes(id);
      const focused = state.selectedNodeId === id;
      visual.focusShell.visible = focused;
      visual.focusShell.scale.setScalar(focused ? 1.12 : 1);
      visual.group.scale.setScalar(this.hoverNodeId === id ? 1.055 : 1);
    });
    this.relationshipVisuals.forEach((visual, id) => {
      visual.group.visible = visibleRelationshipIds.includes(id);
      const focused = state.selectedNodeId === visual.relationship.from || state.selectedNodeId === visual.relationship.to;
      this.setConnectionEmphasis(visual.group, focused);
    });
    this.ambientVisuals.forEach((visual) => {
      visual.object.visible = state.mode === "free" || state.beatIndex >= visual.revealAtBeat;
    });

    if (moveCamera) {
      const cameraState = this.getCameraState(beat.cameraStateId);
      this.director.moveTo(cameraState, immediate || state.mode === "free");
      this.fieldMotionUntil = performance.now() + (this.reducedMotion ? 0 : cameraState.durationMs + 1050);
    }
    if (previousBeat !== state.beatIndex && beat.id === "intention") {
      this.coherenceStartedAt = immediate || this.reducedMotion ? -Infinity : performance.now();
    } else if (beat.id !== "intention") this.coherenceStartedAt = -Infinity;
    this.requestRender();
  }

  public resetCamera(): void {
    if (!this.currentState) return;
    const beat = this.options.world.beats[this.currentState.beatIndex];
    this.director.moveTo(this.getCameraState(beat.cameraStateId), true);
    this.requestRender();
  }

  public setEcosystemOpen(open: boolean): void {
    const now = performance.now();
    if (open === this.ecosystem.isOpen) return;
    if (open) {
      this.savedCamera = { id: "return-from-overview", position: this.camera.position.toArray() as [number, number, number],
        target: this.director.target.toArray() as [number, number, number], fov: this.camera.fov, durationMs: 650, allowManualControl: this.allowManualControl };
      this.savedPortrait = this.lastPortrait;
      this.ecosystem.enter(this.lastPortrait, this.reducedMotion, now);
      this.relationshipVisuals.forEach(({ group }) => { group.visible = false; });
      this.ambientVisuals.forEach(({ object }) => { object.visible = (object as THREE.InstancedMesh).isInstancedMesh === true; });
      this.allowManualControl = !this.nutuensaiJourneyActive;
      this.applyViewOffset();
      this.director.moveTo(ecosystemCamera(this.lastPortrait), this.reducedMotion);
    } else {
      this.nutuensaiJourneyFocused = false;
      this.ecosystem.leave(this.reducedMotion, now);
      if (this.currentState) this.present(this.currentState, false);
      this.applyViewOffset();
      const target = this.savedPortrait === this.lastPortrait && this.savedCamera ? this.savedCamera : this.getCameraStateForCurrentBeat();
      this.director.moveTo({ ...target, durationMs: 650 }, this.reducedMotion);
    }
    this.fieldMotionUntil = now + (this.reducedMotion ? 0 : 1400);
    this.requestRender();
  }

  public resetEcosystemOverview(): void {
    if (!this.ecosystem.isOpen) return;
    this.nutuensaiJourneyFocused = false;
    this.allowManualControl = true;
    this.director.moveTo(ecosystemCamera(this.lastPortrait), true);
    this.pointerStart = undefined;
    this.requestRender();
  }

  public selectEcosystemNode(id?: string): void { this.ecosystem.select(id); this.requestRender(); }

  /** Reuse this renderer, while the photograph keeps its own fixed image-space camera. */
  public async enterMindHome(bounds: () => ImageRect): Promise<boolean> {
    if (!this.ecosystem.isOpen || this.nts || this.mindhomeActive || this.mssVisit || this.lliVisit || this.projectHVisit) return false;
    const generation = ++this.mindhomeGeneration;
    this.mindhomeActive = true; this.mindhomeBounds = bounds;
    this.mindhomeReturnPortrait = this.lastPortrait;
    this.mindhomeReturnCamera = { id: "mindhome-return", position: this.camera.position.toArray() as [number, number, number],
      target: this.director.target.toArray() as [number, number, number], fov: this.camera.fov, durationMs: 0, allowManualControl: true };
    this.allowManualControl = false;
    this.director.moveTo({ ...this.mindhomeReturnCamera, allowManualControl: false }, true);
    this.renderer.domElement.style.cursor = "default";
    this.requestRender();
    try {
      const { MindHomePresentation } = await import("../mindhome/MindHomePresentation");
      if (this.disposed || generation !== this.mindhomeGeneration) return false;
      const presentation = new MindHomePresentation({ invalidate: () => this.requestRender(), reducedMotion: this.reducedMotion });
      this.mindhome = presentation; presentation.setVisible(this.active);
      await presentation.load();
      if (this.disposed || generation !== this.mindhomeGeneration) return false;
      this.requestRender(); return true;
    } catch {
      if (this.disposed || generation !== this.mindhomeGeneration) return false;
      this.mindhome?.dispose(); this.mindhome = undefined;
      this.requestRender(); return false;
    }
  }
  public selectMindHome(condition: MindHomeCondition): boolean { return this.mindhome?.select(condition) ?? false; }
  public toggleMindHomeInvitation(): boolean { return this.mindhome?.toggleInvitation() ?? false; }
  public dismissMindHomeInvitation(): boolean { return this.mindhome?.dismissInvitation() ?? false; }
  public resizeMindHome(): void { if (this.mindhomeActive) this.requestRender(); }
  public get mindhomeInspection() { return this.mindhome ? { ...this.mindhome.inspection, imageBounds: this.mindhomeBounds?.() } : undefined; }
  public returnFromMindHome(): void {
    ++this.mindhomeGeneration;
    this.mindhome?.dispose(); this.mindhome = undefined; this.mindhomeActive = false; this.mindhomeBounds = undefined;
    this.allowManualControl = true;
    this.ecosystem.resize(this.lastPortrait);
    const pose = this.mindhomeReturnPortrait === this.lastPortrait && this.mindhomeReturnCamera ? this.mindhomeReturnCamera : ecosystemCamera(this.lastPortrait);
    this.director.moveTo({ ...pose, allowManualControl: true }, true);
    this.applyViewOffset(); this.fieldMotionUntil = 0; this.manualInteractionUntil = 0;
    this.mindhomeReturnCamera = undefined; this.requestRender();
  }

  private suspendEcosystem(id: string) {
    const camera: CameraState = {
      id, position: this.camera.position.toArray(), target: this.director.target.toArray(),
      fov: this.camera.fov, durationMs: 0, allowManualControl: true,
    };
    this.allowManualControl = false;
    this.director.moveTo({ ...camera, allowManualControl: false }, true);
    this.pointerStart = undefined;
    return { portrait: this.lastPortrait, camera };
  }

  public beginProjectHJourney(): boolean {
    if (!this.ecosystem.isOpen || this.contextLost || this.reducedMotion || this.projectHJourney) return false;
    const pulse = new JourneyPulse();
    pulse.object.visible = false;
    this.scene.add(pulse.object);
    this.projectHJourney = { pulse, progress: 0 };
    this.allowManualControl = false;
    this.director.controls.enabled = false;
    this.pointerStart = undefined;
    this.requestRender();
    return true;
  }

  public cancelProjectHJourney(): void {
    if (!this.projectHJourney) return;
    this.projectHJourney.pulse.dispose();
    this.projectHJourney = undefined;
    this.requestRender();
  }

  private focusProjectHJourney(durationMs: number): void {
    const node = this.nodeVisuals.get("wave-glass-project-h")!.group.position;
    const framework = this.nodeVisuals.get("msxai")!.group.position;
    const target = node.clone().lerp(framework, .12);
    const offset = new THREE.Vector3(...(this.lastPortrait ? [0, 9, 25] : [5, 8, 21]));
    this.director.moveTo({
      id: "project-h-approach",
      position: target.clone().add(offset).toArray(), target: target.toArray(),
      fov: this.lastPortrait ? 43 : 39, durationMs, allowManualControl: false,
    });
  }

  private updateProjectHJourney(now: number): boolean {
    const journey = this.projectHJourney;
    if (!journey) return false;
    if (this.contextLost || this.reducedMotion) return true;
    const route = this.ecosystem.projectHRoute;
    if (journey.travelAt === undefined) {
      if (!this.ecosystemSettled) return false;
      if (!route) return true;
      journey.travelAt = now;
      journey.pulse.object.visible = true;
      this.focusProjectHJourney(1600);
    }
    journey.progress = THREE.MathUtils.clamp((now - journey.travelAt) / 1600, 0, 1);
    if (route) journey.pulse.update(route, journey.progress, this.renderer.getPixelRatio());
    const gold = journey.progress >= .62;
    if (journey.gold !== gold) {
      journey.gold = gold;
      this.options.onProjectHJourneyLight?.(gold);
    }
    return journey.progress === 1 && !this.director.isTransitioning;
  }

  private finishProjectHJourney(): void {
    if (!this.projectHJourney) return;
    this.cancelProjectHJourney();
    this.options.onProjectHJourneyArrived?.();
  }

  public async enterProjectH(): Promise<void> {
    if (!this.ecosystem.isOpen || this.nts || this.mindhomeActive || this.mssVisit || this.lliVisit || this.projectHVisit) return;
    const visit = { ...this.suspendEcosystem("project-h-return"), activated: false, phase: "observation" as ProjectHPhase };
    this.projectHVisit = visit;
    try {
      const { ProjectHPresentation } = await import("../projecth/ProjectHPresentation");
      if (this.disposed || this.projectHVisit !== visit) return;
      this.projectH = new ProjectHPresentation();
      if (visit.activated) this.projectH.activate(performance.now(), true);
      this.requestRender();
    } catch {
      if (this.projectHVisit === visit) this.options.onProjectHVisual?.(false);
    }
  }

  public activateProjectH(): boolean {
    const visit = this.projectHVisit;
    if (!visit || visit.activated) return false;
    visit.activated = true;
    const immediate = !this.projectH || this.contextLost || this.reducedMotion || !this.active;
    this.projectH?.activate(performance.now(), immediate);
    visit.phase = immediate ? "intelligence" : "awakening";
    this.requestRender();
    return !immediate;
  }

  public resetProjectH(): void {
    if (!this.projectHVisit) return;
    this.projectHVisit.activated = false;
    this.projectHVisit.phase = "observation";
    this.projectH?.reset();
    this.requestRender();
  }

  public returnFromProjectH(): void {
    const visit = this.projectHVisit;
    if (!visit) return;
    this.projectHVisit = undefined;
    this.projectH?.dispose();
    this.projectH = undefined;
    this.resumeEcosystem(visit);
  }

  public async enterLli(): Promise<void> {
    if (!this.ecosystem.isOpen || this.nts || this.mindhomeActive || this.mssVisit || this.lliVisit || this.projectHVisit) return;
    const visit = { ...this.suspendEcosystem("lli-return"), approachUntil: performance.now() + 680 };
    this.lliVisit = visit;
    if (!this.reducedMotion && !this.contextLost) {
      const node = this.nodeVisuals.get("lli")!.group.position;
      const direction = this.camera.position.clone().sub(node).normalize();
      const position = node.clone().addScaledVector(direction, 4);
      this.director.moveTo({ id: "lli-approach", position: position.toArray(), target: node.toArray(),
        fov: 38, durationMs: 680, allowManualControl: false });
      this.requestRender();
    }
    try {
      const { LliPresentation } = await import("../lli/LliPresentation");
      if (this.disposed || this.lliVisit !== visit) return;
      this.lli = new LliPresentation();
      this.requestRender();
    } catch {
      if (this.lliVisit === visit) this.options.onLliProjection();
    }
  }

  public activateLli(): boolean {
    this.refreshLli();
    return !!this.lli && !this.contextLost && !this.reducedMotion;
  }

  public orbitLli(input: OrbitInput): void {
    if (!this.lli || this.contextLost) return;
    this.lli.orbit(input);
    this.refreshLli();
  }

  public overviewLli(): void {
    this.lli?.overview();
    this.refreshLli();
  }

  public refreshLli(): void { if (this.lliVisit) this.requestRender(); }

  public returnFromLli(): void {
    const visit = this.lliVisit;
    if (!visit) return;
    this.lliVisit = undefined;
    this.lli?.dispose();
    this.lli = undefined;
    this.resumeEcosystem(visit);
  }

  public async enterMss(): Promise<void> {
    if (!this.ecosystem.isOpen || this.nts || this.mindhomeActive || this.mssVisit || this.lliVisit || this.projectHVisit) return;
    const visit = { ...this.suspendEcosystem("mss-return"), progress: 0, visual: false };
    this.mssVisit = visit;
    try {
      const { MssPresentation } = await import("../mss/MssPresentation");
      if (this.disposed || this.mssVisit !== visit) return;
      this.mss = new MssPresentation();
      this.requestRender();
    } catch {
      if (this.mssVisit === visit) this.setMssVisual(false);
    }
  }

  public scrollMss(progress: number): void {
    if (!this.mssVisit || this.mssVisit.progress === progress) return;
    this.mssVisit.progress = progress;
    this.requestRender();
  }

  public revealMssWorkspace(): boolean {
    const visit = this.mssVisit;
    if (!visit) return false;
    visit.revealAt = performance.now();
    visit.revealDone = !visit.visual || this.contextLost || !this.active || this.reducedMotion;
    this.requestRender();
    return !visit.revealDone;
  }

  public resetMssWorkspaceReveal(): void {
    if (!this.mssVisit || this.mssVisit.revealAt === undefined) return;
    this.mssVisit.revealAt = undefined;
    this.mssVisit.revealDone = false;
    this.requestRender();
  }

  public returnFromMss(): void {
    const visit = this.mssVisit;
    if (!visit) return;
    this.mssVisit = undefined;
    this.mss?.dispose();
    this.mss = undefined;
    this.resumeEcosystem(visit);
  }

  private resumeEcosystem(visit: { portrait: boolean; camera: CameraState }): void {
    this.ecosystem.resize(this.lastPortrait);
    const pose = visit.portrait === this.lastPortrait ? visit.camera : ecosystemCamera(this.lastPortrait);
    this.allowManualControl = true;
    this.director.moveTo(pose, true);
    this.applyViewOffset();
    this.fieldMotionUntil = 0;
    this.manualInteractionUntil = 0;
    this.requestRender();
  }

  private setMssVisual(ready: boolean): void {
    if (!this.mssVisit || this.mssVisit.visual === ready) return;
    this.mssVisit.visual = ready;
    this.options.onMssVisual?.(ready);
  }

  private readonly onContextLost = (): void => {
    this.contextLost = true;
    this.finishProjectHJourney();
    if (this.projectHVisit) {
      this.options.onProjectHVisual?.(false);
      if (this.projectHVisit.activated) {
        this.projectH?.settle();
        this.projectHVisit.phase = "intelligence";
        this.options.onProjectHPhase?.("intelligence");
      }
    }
    if (this.lliVisit) {
      this.options.onLliProjection();
      this.options.onLliExpanded();
    }
    if (this.mssVisit?.revealAt !== undefined) this.mssVisit.revealDone = true;
    this.setMssVisual(false);
  };

  private readonly onContextRestored = (): void => {
    this.contextLost = false;
    this.requestRender();
  };

  public async enterNts(): Promise<void> {
    if (!this.ecosystem.isOpen || this.nts || this.mindhomeActive || this.mssVisit || this.lliVisit || this.projectHVisit) return;
    const generation = ++this.ntsGeneration;
    this.ntsLoadFailed = false;
    this.allowManualControl = false; this.director.controls.enabled = false;
    try {
      const { NtsPresentation } = await import("../nts/NtsPresentation");
      if (this.disposed || generation !== this.ntsGeneration) return;
      this.nts = new NtsPresentation(this.scene, this.director, () => this.requestRender(), id => this.options.onNtsImageFailure?.(id), () => this.options.onNtsPresenceFailure?.());
      this.nts.setSceneActive(this.active);
      this.nts.enter(this.nodeVisuals.get("nutuensai")!.group.position.clone(), this.lastPortrait, this.reducedMotion, true);
      if (this.ntsState) this.nts.setState(this.ntsState, this.reducedMotion);
      this.fieldMotionUntil = performance.now() + (this.reducedMotion ? 0 : 1650);
      this.requestRender();
    } catch {
      if (this.disposed || generation !== this.ntsGeneration) return;
      this.ntsLoadFailed = true; this.options.onNtsPresenceFailure?.(); this.requestRender();
    }
  }
  public get ntsSettled(): boolean { return this.ntsLoadFailed || Boolean(this.nts && !this.nts.transitioning && !this.director.isTransitioning); }
  public get ntsReturnSettled(): boolean { return !this.nts || (!this.nts.transitioning && !this.director.isTransitioning); }
  public presentNts(state: NtsState): void { this.ntsState = state; this.nts?.setState(state, this.reducedMotion); this.requestRender(); }
  public projectNts() { return this.nts?.project(this.container.clientWidth, this.container.clientHeight); }
  public setNtsMemoryLift(active: boolean): void { this.nts?.setMemoryLift(active); }
  public get canSmileNts(): boolean { return this.nts?.canSmile ?? false; }
  public smileNts(): boolean { return this.nts?.smile() ?? false; }
  public returnFromNts(immediate = false): void {
    ++this.ntsGeneration;
    this.ecosystem.resize(this.lastPortrait);
    this.nts?.beginReturn(immediate || this.reducedMotion, this.ecosystem.journeyCamera());
    this.fieldMotionUntil = performance.now() + (this.reducedMotion ? 0 : 700); this.requestRender();
  }
  public finishNtsReturn(): void {
    this.allowManualControl = this.nts?.finishReturn() ?? true;
    this.nts?.dispose(); this.nts = undefined; this.ntsState = undefined;
    this.applyViewOffset(); this.requestRender();
  }

  public get ecosystemSettled(): boolean { return this.ecosystem.isOpen && !this.ecosystem.isTransitioning && !this.director.isTransitioning; }
  public setNutuensaiJourneyActive(active: boolean): void {
    this.nutuensaiJourneyActive = active;
    this.allowManualControl = this.ecosystem.isOpen ? !active : this.getCameraStateForCurrentBeat().allowManualControl;
    this.director.controls.enabled = !active && this.allowManualControl && !this.director.isTransitioning;
    this.requestRender();
  }
  public focusNutuensaiJourney(immediate = false): void {
    if (!this.ecosystem.isOpen) return;
    if (immediate && this.ecosystem.isTransitioning) this.ecosystem.update(performance.now(), true);
    this.nutuensaiJourneyFocused = true;
    this.allowManualControl = !this.nutuensaiJourneyActive;
    this.director.moveTo({ ...this.ecosystem.journeyCamera(), allowManualControl: this.allowManualControl }, immediate);
    this.requestRender();
  }
  public releaseNutuensaiJourneyFocus(): void {
    if (!this.nutuensaiJourneyFocused || !this.ecosystem.isOpen) return;
    this.nutuensaiJourneyFocused = false; this.allowManualControl = true;
    this.director.moveTo({ ...ecosystemCamera(this.lastPortrait), durationMs: 650 }); this.requestRender();
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    if (reduced) this.coherenceStartedAt = -Infinity;
    this.director.setReducedMotion(reduced);
    this.mindhome?.setReducedMotion(reduced);
    if (reduced) this.finishProjectHJourney();
    this.requestRender();
  }

  public setActive(active: boolean): void {
    this.active = active;
    this.nts?.setSceneActive(active);
    this.mindhome?.setVisible(active);
    if (active) this.requestRender();
    else if (this.animationFrame) {
      cancelAnimationFrame(this.animationFrame);
      this.animationFrame = undefined;
    }
  }

  public projectNode(nodeId: string): { x: number; y: number; depth: number; visible: boolean } {
    const visual = this.nodeVisuals.get(nodeId);
    if (!visual || !visual.group.visible) return { x: 0, y: 0, depth: 1, visible: false };
    const projected = visual.group.getWorldPosition(this.projectionVector).project(this.camera);
    return {
      x: ((projected.x + 1) / 2) * this.container.clientWidth,
      y: ((-projected.y + 1) / 2) * this.container.clientHeight,
      depth: projected.z,
      visible: projected.z > -1 && projected.z < 1,
    };
  }

  public getInspection(): SceneInspection {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    let transportObjectCount = 0;
    const countResources = (object: THREE.Object3D) => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry) geometries.add(mesh.geometry);
      if (mesh.material) (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((m) => materials.add(m));
    };
    this.projectH?.scene.traverse(countResources);
    this.lli?.scene.traverse(countResources);
    this.scene.traverse(countResources); this.mindhome?.scene.traverse(countResources); this.mss?.scene.traverse(countResources);
    this.relationshipVisuals.forEach(({ group }) => group.traverse((object) => {
      if ((object as THREE.Mesh).isMesh) transportObjectCount += 1;
    }));
    const sceneObjectPositions: Record<string, readonly [number, number, number]> = {};
    this.options.world.nodes.forEach((node) => { sceneObjectPositions[node.id] = node.position; });
    return {
      rendererType: "WebGLRenderer",
      cameraType: "PerspectiveCamera",
      cameraPosition: [this.camera.position.x, this.camera.position.y, this.camera.position.z],
      cameraTarget: [this.director.target.x, this.director.target.y, this.director.target.z],
      sceneObjectPositions,
      semanticNodeCount: this.options.world.nodes.length,
      ambientNodeCount: AMBIENT_FIELD_V0_1.layers.reduce((count, layer) => count + layer.nodes.length, 0),
      semanticConnectionCount: this.options.world.relationships.length,
      ambientConnectionCount: AMBIENT_FIELD_V0_1.connections.length,
      activeStoryBeat: this.currentState ? this.options.world.beats[this.currentState.beatIndex].id : "opening",
      selectedNode: this.currentState?.selectedNodeId,
      renderLoopActive: Boolean(this.animationFrame),
      usesRaycasting: true,
      disposed: this.disposed,
      renderCount: this.renderCount,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometryCount: geometries.size,
      materialCount: materials.size,
      transportObjectCount,
      intentionCoherence: this.coherence,
      livingEcosystem: this.ecosystem.inspection,
      nts: this.nts?.inspection,
      mindhome: this.mindhomeInspection,
      lli: this.lli?.inspection,
      projectH: this.projectH?.inspection,
      projectHJourney: this.projectHJourney ? { phase: this.projectHJourney.travelAt === undefined ? "overview" : "travel", progress: this.projectHJourney.progress } : undefined,
      mss: this.mss ? { ...this.mss.inspection, drawCalls: this.renderer.info.render.calls } : undefined,
      gpu: { geometries: this.renderer.info.memory.geometries, textures: this.renderer.info.memory.textures },
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    ++this.ntsGeneration; this.nts?.dispose(); this.nts = undefined;
    ++this.mindhomeGeneration; this.mindhome?.dispose(); this.mindhome = undefined;
    this.cancelProjectHJourney();
    this.projectHVisit = undefined; this.projectH?.dispose(); this.projectH = undefined;
    this.lliVisit = undefined; this.lli?.dispose(); this.lli = undefined;
    this.mssVisit = undefined; this.mss?.dispose(); this.mss = undefined;
    this.setActive(false);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener("pointerdown", this.onPointerDown);
    this.renderer.domElement.removeEventListener("pointermove", this.onPointerMove);
    this.renderer.domElement.removeEventListener("pointerup", this.onPointerUp);
    this.renderer.domElement.removeEventListener("webglcontextlost", this.onContextLost);
    this.renderer.domElement.removeEventListener("webglcontextrestored", this.onContextRestored);
    this.director.dispose();
    this.ecosystem.dispose();
    const disposedGeometry = new Set<THREE.BufferGeometry>();
    const disposedMaterial = new Set<THREE.Material>();
    this.scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry && !disposedGeometry.has(mesh.geometry)) {
        disposedGeometry.add(mesh.geometry); mesh.geometry.dispose();
      }
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      materials.filter(Boolean).forEach((material) => {
        if (!disposedMaterial.has(material)) { disposedMaterial.add(material); material.dispose(); }
      });
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private createCosmicEnvironment(): void {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(420);
    const colors = new Float32Array(420);
    for (let index = 0; index < positions.length; index += 3) {
      const seed = index / 3 + 1;
      const depth = 18 + ((seed * 29) % 110);
      positions[index] = ((seed * 47) % 90) - 45;
      positions[index + 1] = ((seed * 31) % 48) - 7;
      positions[index + 2] = -depth;
      const brightness = 0.32 + ((seed * 13) % 11) / 35;
      colors[index] = brightness * 0.65;
      colors[index + 1] = brightness * 0.9;
      colors[index + 2] = brightness;
    }
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    this.scene.add(new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ size: 0.075, transparent: true, opacity: 0.6, vertexColors: true, depthWrite: false }),
    ));

    const environment = createUranianEnvironment();
    this.aurora = environment.aurora;
    this.scene.add(environment.group);
  }

  private createOcean(): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
    const geometry = new THREE.PlaneGeometry(100, 90, 64, 64);
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uStill: { value: this.reducedMotion ? 1 : 0 },
        uOverview: { value: 0 },
        uNearColor: { value: new THREE.Color("#0b5471") },
        uFarColor: { value: new THREE.Color("#04162d") },
        uTraceColor: { value: new THREE.Color("#58c5e2") },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uStill;
        varying float vWave;
        varying vec2 vField;
        void main() {
          vField = position.xy;
          float t = mix(uTime, 0.0, uStill);
          float waveA = sin(position.x * 0.18 + t * 0.42) * 0.15;
          float waveB = cos(position.y * 0.13 - t * 0.31) * 0.11;
          float interference = sin((position.x + position.y) * 0.075 + t * 0.2) * 0.08;
          vec3 displaced = position;
          displaced.z += waveA + waveB + interference;
          vWave = displaced.z;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOverview;
        uniform float uTime;
        uniform float uStill;
        uniform vec3 uNearColor;
        uniform vec3 uFarColor;
        uniform vec3 uTraceColor;
        varying float vWave;
        varying vec2 vField;
        void main() {
          float t = mix(uTime, 0.0, uStill);
          float distanceFade = 1.0 - smoothstep(5.0, 48.0, length(vField));
          float interference = sin(vField.x * 0.14 + sin(vField.y * 0.065) * 2.0 + t * 0.07);
          float sparseTrace = pow(max(0.0, interference), 10.0);
          float crest = smoothstep(0.10, 0.30, vWave) * 0.07;
          vec3 color = mix(uFarColor, uNearColor, distanceFade * 0.72 + 0.1);
          color = mix(color, uTraceColor, sparseTrace * 0.16 + crest);
          float alpha = (0.10 + sparseTrace * 0.09 + crest * 0.1) * distanceFade;
          if (uOverview > 0.0) {
            // Broad luminous ice, with sparse subsurface seams rather than a floor grid.
            float frost = exp(-length((vField-vec2(-3.0,-12.0)) * vec2(.025,.018)) * 1.2);
            float fracture = pow(max(0.0, sin(vField.x*.24 + abs(sin(vField.y*.09))*2.4)), 36.0);
            vec3 ice = mix(vec3(.12,.35,.46), vec3(.85,.96,1.0), frost);
            ice += vec3(.05,.10,.12) * fracture * frost;
            color = mix(color, ice, uOverview);
            alpha = mix(alpha, distanceFade * (.42 + frost*.5), uOverview);
          }
          gl_FragColor = vec4(color, alpha);
        }
      `,
    });
    const ocean = new THREE.Mesh(geometry, material);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.set(0, -1.45, -24);
    return ocean;
  }

  private createOceanTraces(): void {
    const group = new THREE.Group();
    group.name = "ambient:ocean-traces";
    for (let index = 0; index < 4; index += 1) {
      const offset = (index - 3) * 6.2;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-42, -1.19, -8 + offset * 0.14),
        new THREE.Vector3(-18, -1.05 + (index % 2) * 0.08, -16 + offset),
        new THREE.Vector3(8, -1.12, -28 + offset * 0.7),
        new THREE.Vector3(42, -1.24, -42 + offset * 0.4),
      ], false, "centripetal", 0.3);
      group.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(curve.getPoints(72)),
        new THREE.LineBasicMaterial({ color: index % 2 ? "#2c8cab" : "#55bdd6", transparent: true, opacity: 0.075, depthWrite: false }),
      ));
    }
    this.scene.add(group);
  }

  private createAmbientField(): void {
    AMBIENT_FIELD_V0_1.layers.forEach((layer) => {
      const geometry = new THREE.IcosahedronGeometry(1, 0);
      const material = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.34, depthWrite: false });
      const mesh = new THREE.InstancedMesh(geometry, material, layer.nodes.length);
      const matrix = new THREE.Matrix4();
      layer.nodes.forEach((node, index) => {
        const scale = node.scale * (0.88 + node.brightness * 0.45);
        matrix.compose(new THREE.Vector3(...node.position), new THREE.Quaternion(), new THREE.Vector3(scale, scale, scale));
        mesh.setMatrixAt(index, matrix);
        mesh.setColorAt(index, new THREE.Color("#69cce2").multiplyScalar(0.65 + node.brightness * 0.6));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.name = `ambient-nodes:${layer.id}`;
      this.ambientVisuals.push({ object: mesh, revealAtBeat: layer.revealAtBeat });
      this.scene.add(mesh);
    });

    AMBIENT_FIELD_V0_1.connections.forEach((connection) => {
      const curve = new THREE.CatmullRomCurve3(connection.points.map((point) => new THREE.Vector3(...point)), false, "centripetal", 0.35);
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(curve.getPoints(42)),
        new THREE.LineBasicMaterial({ color: "#69bdd4", transparent: true, opacity: 0.14, depthWrite: false }),
      );
      line.name = `ambient-connection:${connection.id}`;
      this.ambientVisuals.push({ object: line, revealAtBeat: connection.revealAtBeat });
      this.scene.add(line);
    });
  }

  private createSemanticNodes(): void {
    this.options.world.nodes.forEach((node) => {
      const visual = this.createSemanticNode(node);
      visual.group.position.set(...node.position);
      visual.group.name = `semantic-node:${node.id}`;
      visual.hitTarget.userData.nodeId = node.id;
      this.nodeVisuals.set(node.id, visual);
      this.nodeTargets.push(visual.hitTarget);
      this.scene.add(visual.group);
    });
  }

  private createSemanticNode(node: WorldNode): NodeVisual {
    const group = new THREE.Group();
    const ornament = new THREE.Group();
    group.add(ornament);
    const focusRadius = node.kind === "framework"
      ? 3.15
      : node.kind === "listening-layer"
        ? 1.55
        : node.kind === "language-signal"
          ? 0.34
          : node.kind === "principle"
            ? 0.42
            : node.kind === "ecosystem-anchor"
              ? 1.08
              : 0.96;
    const focusShell = new THREE.Mesh(
      new THREE.TorusGeometry(focusRadius, 0.018, 5, 72),
      new THREE.MeshBasicMaterial({ color: node.kind === "human" ? WARM : ICE, transparent: true, opacity: 0.42, depthWrite: false }),
    );
    focusShell.rotation.set(0.72, 0.34, 0.16);
    focusShell.visible = false;
    ornament.add(focusShell);

    if (node.kind === "human") this.buildHumanAnchor(ornament);
    else if (node.kind === "intention") this.buildIntentionAnchor(ornament);
    else if (node.kind === "framework") this.buildMsxaiField(ornament);
    else if (node.kind === "ecosystem-anchor") this.buildEcosystemAnchor(ornament, node.id);
    else if (node.kind === "listening-layer") this.buildListeningLayer(ornament);
    else if (node.kind === "language-signal") this.buildLanguageSignal(ornament);
    else this.buildPrincipleNode(ornament);

    const hitRadius = node.kind === "framework"
      ? 2.4
      : node.kind === "listening-layer"
        ? 1.25
        : node.kind === "language-signal"
          ? 0.5
          : node.kind === "principle"
            ? 0.72
            : node.kind === "ecosystem-anchor"
              ? 0.95
              : 1.15;
    const hitTarget = new THREE.Mesh(
      new THREE.SphereGeometry(hitRadius, 12, 8),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    );
    group.add(hitTarget);
    return { group, ornament, hitTarget, focusShell };
  }

  private buildHumanAnchor(group: THREE.Group): void {
    group.add(new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.34, 2),
      new THREE.MeshBasicMaterial({ color: "#ffe5ad", transparent: true, opacity: 0.94 }),
    ));
    group.add(new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 28, 20),
      new THREE.MeshStandardMaterial({ color: "#f3d6a0", emissive: "#725426", emissiveIntensity: 0.45, transparent: true, opacity: 0.24, roughness: 0.18, metalness: 0.06, depthWrite: false }),
    ));
    [0.82, 1.02].forEach((radius, index) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.018, 5, 64),
        new THREE.MeshBasicMaterial({ color: index === 0 ? "#f6d79e" : "#b4e8ed", transparent: true, opacity: 0.42 - index * 0.12, depthWrite: false }),
      );
      ring.rotation.set(Math.PI * (0.35 + index * 0.15), index * 0.8, index * 0.5);
      group.add(ring);
    });
  }

  private buildIntentionAnchor(group: THREE.Group): void {
    group.add(new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.38, 2),
      new THREE.MeshStandardMaterial({ color: "#e5fbff", emissive: "#4fabc4", emissiveIntensity: 0.62, roughness: 0.24, metalness: 0.12 }),
    ));
    group.add(new THREE.Mesh(
      new THREE.SphereGeometry(0.76, 24, 18),
      new THREE.MeshBasicMaterial({ color: "#8adbed", transparent: true, opacity: 0.12, depthWrite: false }),
    ));
    [0.9, 1.18, 1.48].forEach((radius, index) => {
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.014, 4, 72, Math.PI * (1.18 + index * 0.13)),
        new THREE.MeshBasicMaterial({ color: "#bff5ff", transparent: true, opacity: 0.32 - index * 0.055, depthWrite: false }),
      );
      arc.rotation.set(index * 0.72, 0.5 + index * 0.37, index * 0.44);
      group.add(arc);
    });
  }

  private buildMsxaiField(group: THREE.Group): void {
    group.add(new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.31, 2),
      new THREE.MeshBasicMaterial({ color: "#d9fbff", transparent: true, opacity: 0.9 }),
    ));
    [1.15, 1.75, 2.35, 2.95].forEach((radius, index) => {
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.018 - index * 0.002, 4, 86, Math.PI * (1.25 + index * 0.12)),
        new THREE.MeshBasicMaterial({ color: index < 2 ? "#b9f3ff" : "#58b6d2", transparent: true, opacity: 0.4 - index * 0.065, depthWrite: false }),
      );
      arc.rotation.set(0.3 + index * 0.46, -0.7 + index * 0.32, index * 0.51);
      group.add(arc);
    });
    group.add(new THREE.Mesh(
      new THREE.SphereGeometry(2.8, 22, 15),
      new THREE.MeshBasicMaterial({ color: "#63c7df", wireframe: true, transparent: true, opacity: 0.022, depthWrite: false }),
    ));
  }

  private buildEcosystemAnchor(group: THREE.Group, id: string): void {
    const colors = {
      mindhome: "#c3f6ff",
      mss: "#8fd8ec",
      mhb: "#bdeff1",
      "wave-glass-project-h": "#9fd9ee",
    } as const;
    const color = colors[id as keyof typeof colors] ?? "#b6e8f2";
    group.add(new THREE.Mesh(
      new THREE.IcosahedronGeometry(id === "mhb" ? 0.27 : 0.24, 1),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.24, roughness: 0.34, metalness: 0.1 }),
    ));

    if (id === "mss") {
      [-0.42, 0.42].forEach((offset, index) => {
        const frame = new THREE.Mesh(
          new THREE.BoxGeometry(0.46, 0.46, 0.04),
          new THREE.MeshBasicMaterial({ color: index === 0 ? "#d3f8ff" : "#64b8d0", wireframe: true, transparent: true, opacity: 0.28, depthWrite: false }),
        );
        frame.position.set(offset, index ? 0.1 : -0.1, index ? -0.14 : 0.14);
        frame.rotation.set(0.45 + index * 0.25, 0.5 - index * 0.6, 0.2);
        group.add(frame);
      });
      return;
    }

    if (id === "wave-glass-project-h") {
      const pane = new THREE.Mesh(
        new THREE.CircleGeometry(0.62, 36),
        new THREE.MeshBasicMaterial({ color: "#aeeeff", transparent: true, opacity: 0.075, side: THREE.DoubleSide, depthWrite: false }),
      );
      pane.rotation.set(0.7, 0.4, 0.2);
      group.add(pane);
      group.add(new THREE.Mesh(
        new THREE.TorusGeometry(0.7, 0.014, 4, 56),
        new THREE.MeshBasicMaterial({ color: "#aeeeff", transparent: true, opacity: 0.32, depthWrite: false }),
      ));
      return;
    }

    const radii = id === "mindhome" ? [0.58, 0.88] : [0.52, 0.72, 0.94];
    radii.forEach((radius, index) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.012, 4, 56),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3 - index * 0.055, depthWrite: false }),
      );
      ring.rotation.set(0.48 + index * 0.58, index * 0.72, 0.28 + index * 0.31);
      group.add(ring);
    });
  }

  private buildListeningLayer(group: THREE.Group): void {
    group.add(new THREE.Mesh(
      new THREE.SphereGeometry(1.28, 20, 14),
      new THREE.MeshBasicMaterial({ color: "#7ed8ed", transparent: true, opacity: 0.035, depthWrite: false }),
    ));
    [0.58, 0.93, 1.28].forEach((radius, index) => {
      const resonance = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.014, 4, 72, Math.PI * (1.18 + index * 0.16)),
        new THREE.MeshBasicMaterial({ color: index === 1 ? "#b8f6ff" : "#68c6df", transparent: true, opacity: 0.25 - index * 0.04, depthWrite: false }),
      );
      resonance.rotation.set(0.45 + index * 0.7, -0.3 + index * 0.46, index * 0.34);
      group.add(resonance);
    });
    const flow = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.08, 0.2, -0.18),
      new THREE.Vector3(-0.26, 0.78, 0.22),
      new THREE.Vector3(0.34, -0.58, -0.16),
      new THREE.Vector3(1.1, 0.12, 0.2),
    ]);
    group.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(flow.getPoints(32)),
      new THREE.LineBasicMaterial({ color: "#b9f7ff", transparent: true, opacity: 0.32, depthWrite: false }),
    ));
  }

  private buildLanguageSignal(group: THREE.Group): void {
    group.add(new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.1, 1),
      new THREE.MeshBasicMaterial({ color: "#d5fbff", transparent: true, opacity: 0.84, depthWrite: false }),
    ));
    [0.22, 0.38].forEach((radius, index) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.009, 4, 42),
        new THREE.MeshBasicMaterial({ color: "#7dc9dd", transparent: true, opacity: 0.3 - index * 0.08, depthWrite: false }),
      );
      ring.rotation.set(index * 0.9 + 0.4, index * 0.6, 0.2);
      group.add(ring);
    });
  }

  private buildPrincipleNode(group: THREE.Group): void {
    group.add(new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.17, 1),
      new THREE.MeshStandardMaterial({ color: "#caeff5", emissive: "#377d95", emissiveIntensity: 0.34, roughness: 0.42, metalness: 0.08 }),
    ));
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.34, 0.01, 4, 42),
      new THREE.MeshBasicMaterial({ color: "#8bd2e2", transparent: true, opacity: 0.28, depthWrite: false }),
    );
    ring.rotation.set(0.7, 0.4, 0.2);
    group.add(ring);
  }

  private createSemanticRelationships(): void {
    this.options.world.relationships.forEach((relationship) => {
      const from = this.options.world.nodes.find((node) => node.id === relationship.from);
      const to = this.options.world.nodes.find((node) => node.id === relationship.to);
      if (!from || !to) return;
      const group = new THREE.Group();
      group.name = `semantic-relationship:${relationship.id}`;
      const fromVector = new THREE.Vector3(...from.position);
      const toVector = new THREE.Vector3(...to.position);
      const primary = relationship.kind === "holds-intention";
      const progression = relationship.kind === "story-progression";
      const conceptual = relationship.kind === "conceptual-connection";
      const curve = this.makeSpatialCurve(
        fromVector,
        toVector,
        primary ? 1.15 : progression ? -1.4 : conceptual ? 0.72 : 0.4,
        primary ? 1.7 : progression ? 2.3 : conceptual ? 1.05 : 0.7,
      );

      if (primary || progression) {
        // Quiet fragments express a relationship, without a continuous route or carrier.
        const points: THREE.Vector3[] = [];
        for (let index = 0; index < 38; index += 1) {
          if (index < 4 || index > 33 || (index > 14 && index < 23)) continue;
          points.push(curve.getPoint(index / 38), curve.getPoint((index + 1) / 38));
        }
        const fragment = new THREE.LineSegments(
          new THREE.BufferGeometry().setFromPoints(points),
          new THREE.LineBasicMaterial({ color: "#88c4d1", transparent: true, opacity: 0.12, depthWrite: false }),
        );
        fragment.name = "relationship:coherent-fragments";
        group.add(fragment);
      } else {
        group.add(new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(curve.getPoints(38)),
          new THREE.LineBasicMaterial({
            color: relationship.to === "nutuensai" ? "#9ae4ef" : "#6ab9cc",
            transparent: true,
            opacity: conceptual ? 0.16 : 0.22,
            depthWrite: false,
          }),
        ));
      }

      this.relationshipVisuals.set(relationship.id, { group, relationship });
      this.scene.add(group);
    });
  }

  private makeSpatialCurve(from: THREE.Vector3, to: THREE.Vector3, side: number, rise: number): THREE.CatmullRomCurve3 {
    const direction = to.clone().sub(from);
    const lateral = new THREE.Vector3(-direction.z, 0, direction.x).normalize().multiplyScalar(side);
    const first = from.clone().lerp(to, 0.32).add(lateral).add(new THREE.Vector3(0, rise, 0));
    const second = from.clone().lerp(to, 0.68).add(lateral.clone().multiplyScalar(-0.45)).add(new THREE.Vector3(0, rise * 0.72, -0.7));
    return new THREE.CatmullRomCurve3([from, first, second, to], false, "centripetal", 0.35);
  }

  private setConnectionEmphasis(group: THREE.Group, focused: boolean): void {
    group.traverse((object) => {
      const material = (object as THREE.Mesh).material as THREE.Material & { opacity?: number } | undefined;
      if (!material || material.opacity === undefined) return;
      const baseOpacity = Number(object.userData.baseOpacity ?? material.opacity);
      object.userData.baseOpacity = baseOpacity;
      material.opacity = Math.min(1, baseOpacity * (focused ? 1.35 : 1));
    });
  }

  private requestRender(): void {
    if (!this.active || this.disposed || this.animationFrame) return;
    this.animationFrame = requestAnimationFrame(this.renderFrame);
  }

  private readonly renderFrame = (now: number): void => {
    this.animationFrame = undefined;
    if (!this.active || this.disposed) return;
    if (this.projectHVisit) {
      if (!this.projectH || this.contextLost) return;
      const width = Math.max(1, this.container.clientWidth), height = Math.max(1, this.container.clientHeight);
      const frame = this.projectH.update(now, width, height, this.renderer.getPixelRatio(), this.reducedMotion);
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, width, height);
      this.renderer.render(this.projectH.scene, this.projectH.camera);
      this.renderCount++;
      this.options.onProjectHVisual?.(true);
      if (this.projectHVisit.phase !== frame.phase) {
        this.projectHVisit.phase = frame.phase;
        this.options.onProjectHPhase?.(frame.phase);
      }
      if (frame.moving) this.requestRender();
      return;
    }
    if (this.lliVisit) {
      const { map, source, selected, phase } = this.options.lliFrame();
      if (this.contextLost) return;
      if (!this.reducedMotion && phase === "gateway" && now < this.lliVisit.approachUntil) {
        this.director.update(now, false);
        this.renderer.setClearColor(this.overviewBackground);
        this.renderer.render(this.scene, this.camera);
        this.renderCount++;
        this.requestRender();
        return;
      }
      if (!this.lli || !map.width || !map.height) return;
      const width = this.container.clientWidth, height = this.container.clientHeight;
      const moving = this.lli.update(now, width, height, this.renderer.getPixelRatio(), map, selected, this.reducedMotion, phase, source);
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, width, height);
      this.renderer.render(this.lli.scene, this.lli.camera);
      this.renderCount++;
      this.options.onLliProjection(this.lli.projection, this.lli.manuallyPositioned);
      if (phase === "expanding" && !moving) {
        this.options.onLliExpanded();
        this.requestRender();
      } else if (moving) this.requestRender();
      return;
    }
    if (this.mssVisit) {
      if (!this.mss || this.contextLost) return;
      const visit = this.mssVisit;
      visit.arrivedAt ??= now;
      const motion = workspaceMotion(now, visit.arrivedAt, visit.revealAt, this.reducedMotion || visit.revealDone === true);
      const width = Math.max(1, this.container.clientWidth), height = Math.max(1, this.container.clientHeight);
      this.mss.update(visit.progress, width / height, this.reducedMotion, motion.reveal, motion.pulse);
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, width, height);
      this.renderer.render(this.mss.scene, this.mss.camera);
      this.renderCount++;
      this.setMssVisual(true);
      const { x, y } = this.mss.orbPosition;
      this.options.onMssOrbPosition?.(x * width, y * height);
      if (motion.done && !visit.revealDone) {
        visit.revealDone = true;
        this.options.onMssWorkspaceRevealed?.();
      }
      if (motion.needsFrame) this.requestRender();
      return;
    }
    if (this.mindhomeActive) {
      this.director.controls.enabled = false;
      const animate = this.mindhome?.update(now) ?? false;
      const width = this.container.clientWidth, height = this.container.clientHeight;
      this.renderer.setScissorTest(false); this.renderer.setViewport(0, 0, width, height);
      this.renderer.setClearColor("#173b46"); this.renderer.clear();
      const rect = this.mindhomeBounds?.();
      if (this.mindhome?.inspection.ready && rect && rect.width > 0 && rect.height > 0) {
        this.mindhome.resizeInvitation(rect.height, window.devicePixelRatio);
        this.renderer.setViewport(rect.x, height - rect.y - rect.height, rect.width, rect.height);
        this.renderer.setScissor(rect.x, height - rect.y - rect.height, rect.width, rect.height);
        this.renderer.setScissorTest(true);
        this.renderer.render(this.mindhome.scene, this.mindhome.camera);
      }
      this.renderer.setScissorTest(false); this.renderer.setViewport(0, 0, width, height);
      this.renderCount++; this.options.onRender();
      if (animate) this.requestRender();
      return;
    }
    const transitioning = this.director.update(now, this.allowManualControl);
    const animate = !this.reducedMotion && (this.projectHJourney || this.nts?.needsMotion || this.nts?.transitioning || transitioning || this.ecosystem.isTransitioning || this.fieldMotionUntil > now || this.manualInteractionUntil > now || (!this.ecosystem.isOpen && this.currentState?.mode === "free"));
    const light = this.ecosystem.update(now, this.reducedMotion);
    const projectHArrived = this.updateProjectHJourney(now);
    this.ocean.material.uniforms.uOverview.value = light;
    const ntsBlend = this.nts?.active ? this.nts.frame(now) : 0;
    this.renderer.setClearColor(this.frameBackground.copy(BACKGROUND).lerp(this.overviewBackground, light).lerp(this.ntsBackground, ntsBlend));
    (this.scene.fog as THREE.FogExp2).density = THREE.MathUtils.lerp(THREE.MathUtils.lerp(this.lastPortrait ? 0.014 : 0.021, 0.004, light), .017, ntsBlend);
    this.animateField(now);
    this.renderer.render(this.scene, this.camera);
    this.renderCount += 1;
    this.options.onRender();
    if (projectHArrived) { this.finishProjectHJourney(); return; }
    if (animate || transitioning) this.requestRender();
  };

  private animateField(now: number): void {
    const time = now * 0.001;
    this.coherence = intentionCoherence(now - this.coherenceStartedAt, this.reducedMotion);
    if (this.aurora) this.aurora.uniforms.uTime.value = this.reducedMotion ? 0 : time;
    this.ocean.material.uniforms.uStill.value = this.reducedMotion ? 1 : 0;
    if (!this.reducedMotion) this.ocean.material.uniforms.uTime.value = time;
    if (this.ecosystem.isOpen) return;
    this.nodeVisuals.forEach((visual, id) => {
      if (!visual.group.visible) return;
      if (id === "intention") {
        visual.ornament.rotation.set(0, (1 - this.coherence) * 0.22, (1 - this.coherence) * -0.09);
        visual.ornament.children.forEach((child) => {
          const mesh = child as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
          if (mesh.geometry?.type !== "TorusGeometry" || child === visual.focusShell) return;
          const base = Number(child.userData.coherentOpacity ?? mesh.material.opacity);
          child.userData.coherentOpacity = base;
          mesh.material.opacity = base * (0.38 + 0.62 * this.coherence);
        });
        return;
      }
      if (this.reducedMotion) return;
      const phase = id.length * 0.37;
      visual.ornament.rotation.y = Math.sin(time * 0.16 + phase) * 0.12;
      visual.ornament.rotation.x = Math.cos(time * 0.11 + phase) * 0.045;
      if (id === "nutuensai") {
        visual.ornament.rotation.z = Math.sin(time * 0.2) * 0.14;
        visual.ornament.scale.setScalar(1 + Math.sin(time * 0.56) * 0.018);
      } else if (id === "lli") {
        visual.ornament.rotation.z = time * 0.16;
        visual.ornament.scale.setScalar(1 + Math.sin(time * 0.72) * 0.026);
      } else {
        visual.ornament.scale.setScalar(1);
      }
    });
  }

  private resize(): void {
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    const portrait = this.camera.aspect < 0.85;
    (this.scene.fog as THREE.FogExp2).density = portrait ? 0.014 : 0.021;
    this.applyViewOffset();
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(width, height, false);
    if (this.mindhomeActive || this.mssVisit || this.lliVisit || this.projectHVisit) {
      // Destination projection is independent of the suspended ecosystem camera.
    } else if (this.nts?.active) {
      this.camera.clearViewOffset(); this.nts.resize(portrait, this.reducedMotion);
    } else if (this.ecosystem.isOpen && portrait !== this.lastPortrait) {
      this.ecosystem.resize(portrait);
      const pose = this.nutuensaiJourneyFocused ? this.ecosystem.journeyCamera() : ecosystemCamera(portrait);
      this.director.moveTo({ ...pose, allowManualControl: !this.nutuensaiJourneyActive }, true);
    } else if (this.currentState && portrait !== this.lastPortrait) {
      this.director.moveTo(this.getCameraStateForCurrentBeat(), true);
    }
    this.lastPortrait = portrait;
    if (this.projectHJourney?.travelAt !== undefined) this.focusProjectHJourney(Math.max(0, 1600 - (performance.now() - this.projectHJourney.travelAt)));
    this.requestRender();
  }

  private applyViewOffset(): void {
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    const portrait = width / height < 0.85;
    if (this.nts?.active) this.camera.clearViewOffset();
    else if (this.ecosystem.isOpen) this.camera.setViewOffset(width, height, 0, -height * (portrait ? 0.01 : 0.04), width, height);
    else if (portrait) this.camera.setViewOffset(width, height, 0, -height * 0.15, width, height);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (this.mindhomeActive || this.mssVisit || this.lliVisit || this.projectHVisit || this.projectHJourney) return;
    this.pointerStart = new THREE.Vector2(event.clientX, event.clientY);
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (this.mindhomeActive || this.mssVisit || this.lliVisit || this.projectHVisit || this.projectHJourney) return;
    if (this.ntsState?.phase !== "closed" && this.ntsState) return;
    if (this.director.controls.enabled) {
      this.manualInteractionUntil = performance.now() + 260;
      this.requestRender();
    }
    const nodeId = this.pickNode(event);
    if (nodeId !== this.hoverNodeId) {
      const previous = this.hoverNodeId;
      this.hoverNodeId = nodeId;
      if (!this.ecosystem.isOpen) {
        if (previous) this.nodeVisuals.get(previous)?.group.scale.setScalar(1);
        if (nodeId) this.nodeVisuals.get(nodeId)?.group.scale.setScalar(1.055);
      }
      this.renderer.domElement.style.cursor = nodeId ? "pointer" : "grab";
      this.requestRender();
    }
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (this.mindhomeActive || this.mssVisit || this.lliVisit || this.projectHVisit || this.projectHJourney) return;
    const start = this.pointerStart;
    this.pointerStart = undefined;
    if (!start || start.distanceTo(new THREE.Vector2(event.clientX, event.clientY)) > 8 || this.director.isTransitioning) return;
    if (this.ntsState && this.ntsState.phase !== "closed") {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const selection = this.nts?.pick(this.raycaster);
      if (selection === "presence") this.options.onNtsPresence?.();
      else if (selection) this.options.onNtsMemory?.(selection);
      return;
    }
    const nodeId = this.pickNode(event);
    if (nodeId) this.options.onSelectNode(nodeId);
    else if (this.ecosystem.isOpen) this.options.onClearSelection?.();
  };

  private pickNode(event: PointerEvent): string | undefined {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.raycaster.intersectObjects(this.nodeTargets.filter((target) => target.parent?.visible), false)[0]?.object.userData.nodeId as string | undefined;
  }

  private getCameraState(id: string): CameraState {
    const state = this.options.world.cameraStates.find((cameraState) => cameraState.id === id);
    if (!state) throw new Error(`Missing camera state: ${id}`);
    return frameForAspect(state, this.camera.aspect);
  }

  private getCameraStateForCurrentBeat(): CameraState {
    const beat = this.currentState ? this.options.world.beats[this.currentState.beatIndex] : this.options.world.beats[0];
    return this.getCameraState(beat.cameraStateId);
  }
}
