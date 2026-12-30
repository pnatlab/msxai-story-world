import "./styles/story-world.css";
import "./styles/foundational-opening.css";
import "./styles/product-identity.css";
import "./styles/nts.css";
import "./styles/mindhome.css";
import "./styles/mss.css";
import "./styles/mss-workspace.css";
import "./styles/lli.css";
import "./styles/quiet-boot.css";
import "./styles/project-h.css";
import "./styles/global-navigation.css";
import "./styles/mhb-product.css";
import { MhbProductView } from "./mhb/MhbProductView";
import { mountGlobalNavigation, localizeGlobalNavigation, type GlobalDestination } from "./ui/GlobalNavigation";
import { ProjectHView } from "./projecth/ProjectHView";
import { QuietBoot } from "./cognitive/QuietBoot";
import { LliView } from "./lli/LliView";
import { MssView } from "./mss/MssView";
import { MindHomeView } from "./mindhome/MindHomeView";
import { closedMindHome, type MindHomeState } from "./mindhome/content";
import type { MindHomeCondition } from "./mindhome/registration";
import { NtsVisitController, type NtsState } from "./nts/visitState";
import { NtsView } from "./nts/NtsView";
import { FoundationalOpening } from "./ui/FoundationalOpening";
import { InteractionSound } from "./audio/interactionSound";
import { observeReducedMotion, prefersReducedMotion } from "./platform/reducedMotion";
import { observeDocumentVisibility } from "./platform/visibility";
import { supportsWebGL } from "./platform/webglSupport";
import { StoryScene } from "./scene/StoryScene";
import { StoryController } from "./story/StoryController";
import { LocaleController } from "./story/localeState";
import type { StoryState } from "./story/storyState";
import { UI_COPY } from "./i18n";
import { StoryOverlay } from "./ui/StoryOverlay";
import { LivingEcosystemController, type LivingEcosystemState } from "./story/livingEcosystemState";
import { LivingEcosystemView } from "./ui/LivingEcosystemView";
import { NutuensaiStoryJourney, type NutuensaiJourneyState, type NutuensaiStorySource, type NtsVisitRequest } from "./story/nutuensaiStoryJourney";
import { STORY_WORLD_V0_1 } from "./world/world.v0.1";

declare global {
  interface Window {
    __MSXAI_STORY_WORLD__?: {
      inspect: () => (ReturnType<StoryScene["getInspection"]> | { rendererType: "unavailable"; storyListFallback: true }) & { overviewState: LivingEcosystemState; storyState: StoryState; journeyState: NutuensaiJourneyState; ntsVisitRequest?: NtsVisitRequest; ntsState: NtsState; mindhomeState: MindHomeState };
      selectNode: (nodeId: string) => void;
      destroy: () => void;
    };
  }
}

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("MSxAI Story World needs an application root.");

const stage = document.createElement("section");
stage.className = "story-stage";
stage.dataset.testid = "story-stage";
app.append(stage);

const controller = new StoryController(STORY_WORLD_V0_1);
const ecosystem = new LivingEcosystemController(STORY_WORLD_V0_1);
const nutuensaiJourney = new NutuensaiStoryJourney();
const nts = new NtsVisitController();
let mindhomeState = closedMindHome();
let mssActive = false;
let lliActive = false;
let projectHActive = false;
let projectHJourneyActive = false;
let projectHReturnToLanding = false;
let lliReturnToLanding = false;
let bootReturnFocus: HTMLButtonElement | undefined;
let mindhomeGeneration = 0;
let mindhomeFallback = false;
let mindhomeDomReady: MindHomeCondition | undefined;
let mindhomeDomFailed: MindHomeCondition | undefined;
const localeController = new LocaleController();
const interactionSound = new InteractionSound();
let scene: StoryScene | undefined;
let destroyed = false;
let globalNavigationInProgress = false;
let ntsFromShortcut = false;
let visible = !document.hidden;
const webglAvailable = supportsWebGL();
if (!webglAvailable) nts.setDom(true);
const feedback = (accepted: boolean): void => { if (accepted) interactionSound.playInteractionSound(); };
const selectEcosystem = (id?: string): void => {
  if (nutuensaiJourney.active || nts.active || mindhomeState.active || mssActive || lliActive || projectHActive || projectHJourneyActive) return;
  nutuensaiJourney.reset(); scene?.releaseNutuensaiJourneyFocus(); feedback(ecosystem.select(id));
};
let recognitionTimer: ReturnType<typeof setTimeout> | undefined;
let recognitionReadyAt = 0;
let lastNtsVisitRequest: NtsVisitRequest | undefined;
let returnFocus: HTMLElement | null = null;
let requestedReturnFocus: HTMLButtonElement | null = null;
let mindhomeReturnToLanding = false;
let mssReturnToLanding = false;
let opening: FoundationalOpening;
let mhbOrigin: HTMLButtonElement | undefined;

const overlay = new StoryOverlay(STORY_WORLD_V0_1, {
  enterEcosystem: () => { nutuensaiJourney.reset(); feedback(ecosystem.enter()); },
  openMhb,
  startMindHomeStory: startMindHomeStory,
  startMssStory,
  startMondayStory,
  startLliStory,
  runCognitiveOs,
  startNutuensaiStory,
  beginStory: () => controller.beginStory(),
  exploreFreely: () => controller.exploreFreely(),
  resumeStory: () => controller.resumeStory(),
  next: () => controller.next(),
  back: () => controller.back(),
  resetView: () => scene?.resetCamera(),
  returnToHuman: () => controller.returnToHuman(),
  selectNode: (nodeId) => controller.selectNode(nodeId),
  setStoryListOpen: (open) => {
    if (open && projectHJourneyActive) { cancelMondayJourney(); return; }
    if (open && nutuensaiJourney.active) cancelNutuensaiJourney(true);
    if (ecosystem.getState().open) ecosystem.setListOpen(open);
    else controller.setStoryListOpen(webglAvailable ? open : true);
  },
  setAboutOpen: (open) => { if (open && projectHJourneyActive) { cancelMondayJourney(); return; } if (open && nutuensaiJourney.active) cancelNutuensaiJourney(true); controller.setAboutOpen(open); },
  replayOpening: (trigger) => {
    overlay.setAboutReplaySuspended(true);
    opening = new FoundationalOpening(stage, overlay.element, prefersReducedMotion(), {
      replay: true,
      returnFocus: trigger,
      onFinish: () => overlay.setAboutReplaySuspended(false),
    });
    opening.setLocale(localeController.getLocale());
    mountOpeningNavigation();
  },
  setLocale: (locale) => localeController.setLocale(locale),
  enableSound: () => interactionSound.enableSound(),
  disableSound: () => interactionSound.disableSound(),
  isSoundEnabled: () => interactionSound.isSoundEnabled(),
  playInteractionSound: () => { interactionSound.playInteractionSound(); },
}, webglAvailable ? undefined : { en: UI_COPY.en.unavailable3d, th: UI_COPY.th.unavailable3d });
stage.append(overlay.element);
const ecosystemView = new LivingEcosystemView(STORY_WORLD_V0_1, {
  select: selectEcosystem,
  exit: () => { if (projectHJourneyActive) { cancelMondayJourney(); return; } cancelNutuensaiJourney(false); nutuensaiJourney.reset(); feedback(ecosystem.exit()); },
  closeList: () => { feedback(ecosystem.setListOpen(false)); },
  project: (id) => scene?.projectNode(id),
  visitMhb: openMhb,
  visitNts: () => enterNts(),
  visitMindHome: () => { void enterMindHome(); },
  visitMss: enterMss,
  visitLli: enterLli,
  visitProjectH: enterProjectH,
}, !webglAvailable);
overlay.element.append(ecosystemView.element);
const ntsView = new NtsView({
  select: id => nts.select(id), inspect: view => nts.inspect(view), introduce: () => nts.introduce(),
  closeIntroduction: () => nts.closeIntroduction(), closeReading: () => nts.closeReading(),
  return: () => nts.requestReturn(), dom: dom => nts.setDom(dom), locale: locale => localeController.setLocale(locale),
  project: () => scene?.projectNts(), memoryLift: active => scene?.setNtsMemoryLift(active),
  outfit: color => nts.setOutfit(color), mask: color => nts.setMask(color),
  inspectMark: active => nts.inspectMark(active),
  smile: () => { scene?.smileNts(); }, canSmile: () => scene?.canSmileNts ?? false,
  presentation: mode => { if (!scene?.projectNts()?.presentationTransition) nts.setPresentation(mode); },
}, !webglAvailable);
stage.append(ntsView.element);
const mindhomeView = new MindHomeView({
  select: selectMindHome, return: returnFromMindHome, locale: locale => localeController.setLocale(locale),
  toggleInvitation: toggleMindHomeInvitation,
  resize: () => scene?.resizeMindHome(),
  imageReady: condition => {
    mindhomeDomReady = condition;
    if (mindhomeState.active && mindhomeFallback && condition === mindhomeState.condition) {
      mindhomeState = { ...mindhomeState, displayedCondition: condition, phase: "ready", imageFailed: false };
      mindhomeView.render(mindhomeState);
    }
  },
  imageFailed: condition => {
    mindhomeDomFailed = condition;
    if (mindhomeState.active && mindhomeFallback && condition === mindhomeState.condition) {
      mindhomeState = { ...mindhomeState, condition: mindhomeState.displayedCondition, phase: "ready", imageFailed: true };
      mindhomeView.render(mindhomeState);
    }
  },
});
stage.append(mindhomeView.element);
const mssView = new MssView({
  return: returnFromMss, ecosystem: () => navigateGlobally("ecosystem"), locale: locale => localeController.setLocale(locale),
  scroll: progress => scene?.scrollMss(progress),
  reveal: () => scene?.revealMssWorkspace() ?? false,
  dismiss: () => scene?.resetMssWorkspaceReveal(),
});
stage.append(mssView.element);
const lliView = new LliView({
  return: returnFromLli, locale: locale => localeController.setLocale(locale),
  invalidate: () => scene?.refreshLli(),
  activate: () => scene?.activateLli() ?? false,
  orbit: input => scene?.orbitLli(input),
  overview: () => scene?.overviewLli(),
});
stage.append(lliView.element);
const projectHView = new ProjectHView({
  return: returnFromProjectH, locale: locale => localeController.setLocale(locale),
  activate: () => { feedback(true); return scene?.activateProjectH() ?? false; },
  reset: () => scene?.resetProjectH(),
});
stage.append(projectHView.element);
const boot = new QuietBoot({
  return: cancelBoot, locale: locale => localeController.setLocale(locale),
  prepare: () => {
    requestedReturnFocus = bootReturnFocus ?? null;
    nutuensaiJourney.reset();
    feedback(ecosystem.enter());
  },
  finish: () => {
    releaseBoot();
    ecosystemView.focusHeading();
  },
});
stage.append(boot.element);
const mhbView = new MhbProductView({
  back: () => closeMhb(true),
  locale: locale => localeController.setLocale(locale),
  creator: trigger => overlay.openCreator(trigger),
});
stage.append(mhbView.element);

// Each presentation supplies a header; the same two controls use one application contract.
const worldNavigation = mountGlobalNavigation(overlay.element.querySelector(".story-header .language-switch")!, navigateGlobally);
for (const [view, selector] of [
  [ntsView, '.nts-tools [data-nts="en"]'], [mindhomeView, ".mindhome-languages"],
  [mssView, ".mss-languages"], [lliView, ".lli-locale"],
  [mhbView, ".mhb-language"], [projectHView, ".project-h-locales"], [boot, ".quiet-boot__language"],
] as const) mountGlobalNavigation(view.element.querySelector(selector)!, navigateGlobally);
overlay.element.querySelector(".wordmark")!.addEventListener("click", () => navigateGlobally("home"));

function refreshWorldNavigation(): void {
  const state = controller.getState();
  const landing = state.entryOpen && !ecosystem.getState().open && (!webglAvailable || !state.storyListOpen);
  worldNavigation.querySelector<HTMLButtonElement>('[data-global-nav="home"]')!.hidden = landing;
  worldNavigation.querySelector<HTMLButtonElement>('[data-global-nav="ecosystem"]')!.hidden = ecosystem.getState().open && !projectHJourneyActive && !nutuensaiJourney.active;
}

function mountOpeningNavigation(): void {
  const controls = stage.querySelector(".foundational-opening__controls");
  if (!controls) return;
  mountGlobalNavigation(controls, navigateGlobally);
  localizeGlobalNavigation(stage, localeController.getLocale());
}


if (webglAvailable) {
  scene = new StoryScene(stage, {
    world: STORY_WORLD_V0_1,
    reducedMotion: prefersReducedMotion(),
    onSelectNode: (nodeId) => {
      if (ecosystem.getState().open) selectEcosystem(nodeId);
      else controller.selectNode(nodeId);
    },
    onClearSelection: () => selectEcosystem(),
    onNtsPresence: () => nts.introduce(), onNtsMemory: id => nts.select(id),
    onNtsImageFailure: id => ntsView.imageFailed(id), onNtsPresenceFailure: () => { ntsView.presenceFailed(); if (!scene?.projectNts()) nts.setDom(true); },
    lliFrame: () => lliView.frame,
    onLliProjection: (points, manual) => lliView.project(points, manual),
    onLliExpanded: () => lliView.finishExpansion(),
    onProjectHJourneyArrived: finishMondayJourney,
    onProjectHJourneyLight: gold => ecosystemView.setMondayLight(gold),
    onProjectHVisual: ready => { if (projectHActive) projectHView.setWebgl(ready); },
    onProjectHPhase: phase => { if (projectHActive) projectHView.setPhase(phase); },
    onMssVisual: ready => {
      if (!mssActive) return;
      stage.classList.toggle("is-mss-webgl", ready);
      mssView.setWebgl(ready);
    },
    onMssOrbPosition: (x, y) => mssView.setOrbPosition(x, y),
    onMssWorkspaceRevealed: () => mssView.completeWorkspaceReveal(),
    onRender: () => {
      if (mindhomeState.active) { refreshMindHome(); return; }
      overlay.refreshLabels(); ecosystemView.refreshLabels(); ntsView.refreshAnchors(); advanceNutuensaiJourney(); advanceNts();
    },
  });
  overlay.setProjector((nodeId) => scene?.projectNode(nodeId) ?? { x: 0, y: 0, depth: 1, visible: false });
} else {
  controller.setStoryListOpen(true);
}

let previousState: StoryState | undefined;
const unsubscribe = controller.subscribe((state) => {
  const shouldMoveCamera = !previousState || previousState.beatIndex !== state.beatIndex || previousState.mode !== state.mode;
  scene?.present(state, shouldMoveCamera, !previousState);
  refreshSceneActivity();
  overlay.render(state);
  previousState = state;
  refreshWorldNavigation();
});

let ecosystemWasOpen = false;
const unsubscribeEcosystem = ecosystem.subscribe((state) => {
  if (state.open && !ecosystemWasOpen) {
    returnFocus = requestedReturnFocus ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    requestedReturnFocus = null;
  }
  scene?.setEcosystemOpen(state.open);
  scene?.selectEcosystemNode(state.selectedNodeId);
  overlay.element.classList.toggle("is-ecosystem", state.open);
  ecosystemView.render(state);
  refreshSceneActivity();
  if (state.open && !ecosystemWasOpen) ecosystemView.focusHeading();
  if (!state.open && ecosystemWasOpen) {
    overlay.render(controller.getState());
    returnFocus?.focus({ preventScroll: true });
  }
  ecosystemWasOpen = state.open;
  refreshWorldNavigation();
});

const unsubscribeNutuensaiJourney = nutuensaiJourney.subscribe(state => {
  scene?.setNutuensaiJourneyActive(nutuensaiJourney.active);
  ecosystemView.setJourney(state);
  refreshWorldNavigation();
});

function startNutuensaiStory(source: NutuensaiStorySource, trigger: HTMLButtonElement): void {
  const state = controller.getState();
  const allowed = source === "home" ? state.entryOpen : state.mode === "guided" && !state.entryOpen && STORY_WORLD_V0_1.beats[state.beatIndex].id === "human";
  if (destroyed || !allowed || state.aboutOpen || state.storyListOpen && webglAvailable || ecosystem.getState().open || !nutuensaiJourney.request(source)) return;
  requestedReturnFocus = trigger;
  lastNtsVisitRequest = undefined; feedback(true);
  ecosystem.enter(); nutuensaiJourney.travel();
  queueMicrotask(advanceNutuensaiJourney);
}

function startMindHomeStory(trigger: HTMLButtonElement): void {
  if (destroyed || mindhomeState.active || mssActive || lliActive || projectHActive || nts.active || nutuensaiJourney.active || ecosystem.getState().open) return;
  mindhomeReturnToLanding = true;
  requestedReturnFocus = trigger;
  feedback(ecosystem.enter());
  if (ecosystem.getState().selectedNodeId !== "mindhome") selectEcosystem("mindhome");
  void enterMindHome();
}

function startMssStory(trigger: HTMLButtonElement): void {
  if (destroyed || mindhomeState.active || mssActive || lliActive || projectHActive || nts.active || nutuensaiJourney.active || ecosystem.getState().open) return;
  mssReturnToLanding = true;
  requestedReturnFocus = trigger;
  feedback(ecosystem.enter());
  if (ecosystem.getState().selectedNodeId !== "mss") selectEcosystem("mss");
  enterMss();
}

/** The same render owner advances authored travel only after its camera settles. */
function advanceNutuensaiJourney(): void {
  if (destroyed || !visible || !nutuensaiJourney.active || !ecosystem.getState().open) return;
  if (scene && !scene.ecosystemSettled) return;
  const state = nutuensaiJourney.getState();
  if (state.phase === "travelling" && state.leg === "ecosystem") {
    nutuensaiJourney.focus();
    if (ecosystem.getState().selectedNodeId !== "nutuensai") ecosystem.select("nutuensai");
    scene?.focusNutuensaiJourney();
    if (!scene || prefersReducedMotion()) queueMicrotask(advanceNutuensaiJourney);
  } else if (state.phase === "travelling" && state.leg === "nutuensai") {
    nutuensaiJourney.recognize();
    const delay = !scene || prefersReducedMotion() ? 0 : 420;
    recognitionReadyAt = performance.now() + delay;
    if (delay) recognitionTimer = setTimeout(() => { recognitionTimer = undefined; advanceNutuensaiJourney(); }, delay);
    else advanceNutuensaiJourney();
  } else if (state.phase === "recognition" && performance.now() >= recognitionReadyAt) {
    if (ecosystem.getState().selectedNodeId !== "nutuensai") { cancelNutuensaiJourney(false); return; }
    const request = nutuensaiJourney.consumeVisit();
    if (request) continueNtsVisit(request);
  }
}

/** Consume the authored intent before entering a bounded destination presentation. */
function continueNtsVisit(request: NtsVisitRequest): void {
  lastNtsVisitRequest = request;
  enterNts(true);
}

function enterNts(fromShortcut = false): void {
  if (destroyed || nts.active || mindhomeState.active || mssActive || projectHActive || !ecosystem.getState().open || ecosystem.getState().selectedNodeId !== "nutuensai") return;
  ntsFromShortcut = fromShortcut;
  scene?.focusNutuensaiJourney(true);
  feedback(nts.enter(prefersReducedMotion() || !scene));
}

function refreshSceneActivity(): void {
  scene?.setActive(!mhbOrigin && visible && (!boot.active || boot.transitioning) && (projectHActive || lliActive || mssActive || mindhomeState.active || nts.active || !(ecosystem.getState().open ? ecosystem.getState().listOpen : controller.getState().storyListOpen)));
}

function openMhb(trigger: HTMLButtonElement): void {
  const overview = ecosystem.getState();
  if (destroyed || mhbOrigin || overlay.element.inert || overlay.element.hidden) return;
  if (overview.open ? overview.selectedNodeId !== "mhb" : !canStartFromLanding()) return;
  mhbOrigin = trigger;
  overlay.element.inert = overlay.element.hidden = true;
  stage.classList.add("is-mhb");
  refreshSceneActivity();
  mhbView.open();
}

function closeMhb(restoreFocus: boolean): void {
  if (!mhbOrigin) return;
  const trigger = mhbOrigin;
  mhbOrigin = undefined;
  mhbView.close();
  stage.classList.remove("is-mhb");
  overlay.element.inert = overlay.element.hidden = false;
  if (restoreFocus) {
    refreshSceneActivity();
    trigger.focus({ preventScroll: true });
    trigger.scrollIntoView({ block: "nearest" });
  }
}

function canStartFromLanding(): boolean {
  const state = controller.getState();
  return !destroyed && !mhbOrigin && !boot.active && !lliActive && !projectHActive && !projectHJourneyActive && !mssActive && !mindhomeState.active && !nts.active
    && !nutuensaiJourney.active && !ecosystem.getState().open && state.entryOpen && !state.aboutOpen;
}

function runCognitiveOs(trigger: HTMLButtonElement): void {
  if (!canStartFromLanding()) return;
  bootReturnFocus = trigger;
  overlay.element.inert = true;
  feedback(true);
  boot.open(prefersReducedMotion());
  refreshSceneActivity();
}

function releaseBoot(): void {
  boot.close();
  bootReturnFocus = undefined;
  overlay.element.inert = false;
  refreshSceneActivity();
}

function cancelBoot(): void {
  if (!boot.active) return;
  const trigger = bootReturnFocus;
  const entered = boot.transitioning;
  releaseBoot();
  if (entered) ecosystem.exit();
  trigger?.focus({ preventScroll: true });
}

function startLliStory(trigger: HTMLButtonElement): void {
  if (!canStartFromLanding()) return;
  lliReturnToLanding = true;
  requestedReturnFocus = trigger;
  ecosystem.enter();
  selectEcosystem("lli");
  enterLli();
}

function startMondayStory(trigger: HTMLButtonElement): void {
  if (!canStartFromLanding()) return;
  projectHReturnToLanding = true;
  projectHJourneyActive = true;
  requestedReturnFocus = trigger;
  feedback(ecosystem.enter());
  ecosystemView.setMondayJourney(true);
  if (!scene?.beginProjectHJourney()) finishMondayJourney();
}

function finishMondayJourney(): void {
  if (!projectHJourneyActive || destroyed) return;
  projectHJourneyActive = false;
  ecosystemView.setMondayJourney(false);
  if (!ecosystem.getState().open) { projectHReturnToLanding = false; return; }
  if (ecosystem.getState().selectedNodeId !== "wave-glass-project-h") ecosystem.select("wave-glass-project-h");
  enterProjectH();
}

function cancelMondayJourney(exit = true): void {
  if (!projectHJourneyActive) return;
  projectHJourneyActive = false;
  projectHReturnToLanding = false;
  scene?.cancelProjectHJourney();
  ecosystemView.setMondayJourney(false);
  if (exit) ecosystem.exit();
  else scene?.resetEcosystemOverview();
  refreshWorldNavigation();
}

function enterProjectH(): void {
  const state = ecosystem.getState();
  if (destroyed || projectHActive || lliActive || mssActive || mindhomeState.active || nts.active || nutuensaiJourney.active || !state.open || state.selectedNodeId !== "wave-glass-project-h") return;
  projectHActive = true;
  overlay.element.inert = overlay.element.hidden = true;
  stage.classList.add("is-project-h");
  projectHView.open(projectHReturnToLanding);
  feedback(true);
  void scene?.enterProjectH();
  refreshSceneActivity();
}

function returnFromProjectH(): void {
  if (!projectHActive) return;
  projectHActive = false;
  projectHView.close();
  stage.classList.remove("is-project-h");
  scene?.returnFromProjectH();
  overlay.element.inert = overlay.element.hidden = false;
  if (projectHReturnToLanding) {
    projectHReturnToLanding = false;
    ecosystem.exit();
  } else {
    ecosystemView.render(ecosystem.getState());
    ecosystemView.focusVisitProjectH();
  }
  refreshSceneActivity();
}

function enterLli(): void {
  const state = ecosystem.getState();
  if (destroyed || lliActive || projectHActive || mssActive || mindhomeState.active || nts.active || nutuensaiJourney.active || !state.open || state.selectedNodeId !== "lli") return;
  lliActive = true;
  overlay.element.inert = overlay.element.hidden = true;
  stage.classList.add("is-lli");
  lliView.open(Boolean(scene) && !prefersReducedMotion());
  void scene?.enterLli();
  refreshSceneActivity();
}

function returnFromLli(): void {
  if (!lliActive) return;
  lliActive = false;
  lliView.close();
  stage.classList.remove("is-lli");
  scene?.returnFromLli();
  overlay.element.inert = overlay.element.hidden = false;
  const fromLanding = lliReturnToLanding;
  lliReturnToLanding = false;
  if (fromLanding) ecosystem.exit();
  else {
    ecosystemView.render(ecosystem.getState());
    ecosystemView.focusVisitLli();
  }
  refreshSceneActivity();
}

function enterMss(): void {
  const state = ecosystem.getState();
  if (destroyed || lliActive || projectHActive || mssActive || mindhomeState.active || nts.active || nutuensaiJourney.active || !state.open || state.selectedNodeId !== "mss") return;
  mssActive = true;
  overlay.element.inert = true;
  overlay.element.hidden = true;
  stage.classList.add("is-mss");
  mssView.element.dataset.returnOrigin = mssReturnToLanding ? "home" : "ecosystem";
  mssView.setLocale(localeController.getLocale());
  mssView.open();
  feedback(true);
  void scene?.enterMss();
  refreshSceneActivity();
}

function returnFromMss(): void {
  if (!mssActive) return;
  const returnToLanding = mssReturnToLanding;
  mssReturnToLanding = false;
  mssActive = false;
  mssView.close();
  stage.classList.remove("is-mss", "is-mss-webgl");
  scene?.returnFromMss();
  overlay.element.inert = false;
  overlay.element.hidden = false;
  if (returnToLanding) ecosystem.exit();
  else { ecosystemView.render(ecosystem.getState()); ecosystemView.focusVisitMss(); }
  refreshSceneActivity();
}

async function enterMindHome(): Promise<void> {
  if (destroyed || mindhomeState.active || mssActive || lliActive || projectHActive || nts.active || nutuensaiJourney.active || !ecosystem.getState().open || ecosystem.getState().selectedNodeId !== "mindhome") return;
  const generation = ++mindhomeGeneration;
  mindhomeFallback = !scene; mindhomeDomReady = undefined; mindhomeDomFailed = undefined;
  mindhomeState = { ...closedMindHome(), active: true, phase: "loading" };
  overlay.element.inert = true; overlay.element.hidden = true;
  stage.classList.add("is-mindhome");
  mindhomeView.element.dataset.returnOrigin = mindhomeReturnToLanding ? "home" : "ecosystem";
  mindhomeView.render(mindhomeState); mindhomeView.focusHeading(); feedback(true); refreshSceneActivity();
  if (!scene) return;
  const ready = await scene.enterMindHome(() => {
    const rect = mindhomeView.photoStage.getBoundingClientRect(), parent = stage.getBoundingClientRect();
    return { x: rect.left - parent.left, y: rect.top - parent.top, width: rect.width, height: rect.height };
  });
  if (destroyed || generation !== mindhomeGeneration || !mindhomeState.active) return;
  mindhomeFallback = !ready;
  mindhomeState = { ...mindhomeState, webgl: ready, phase: ready || mindhomeDomReady === mindhomeState.condition || mindhomeDomFailed === mindhomeState.condition ? "ready" : "loading", imageFailed: !ready && mindhomeDomFailed === mindhomeState.condition };
  mindhomeView.render(mindhomeState); scene.resizeMindHome();
}

function selectMindHome(condition: MindHomeCondition): void {
  if (!mindhomeState.active || mindhomeState.phase !== "ready" || mindhomeState.transitioning || ["inviting", "dismissing"].includes(mindhomeState.invitation) || condition === mindhomeState.condition) return;
  if (mindhomeState.webgl && !scene?.selectMindHome(condition)) return;
  mindhomeState = { ...mindhomeState, condition, phase: mindhomeState.webgl ? "ready" : "loading", imageFailed: false };
  refreshMindHome(); mindhomeView.render(mindhomeState);
}

function toggleMindHomeInvitation(): void {
  if (!mindhomeState.active || !mindhomeState.webgl || mindhomeState.transitioning) return;
  if (scene?.toggleMindHomeInvitation()) refreshMindHome();
}

function refreshMindHome(): void {
  if (!mindhomeState.active || !mindhomeState.webgl) return;
  const presentation = scene?.mindhomeInspection;
  if (presentation && (mindhomeState.transitioning !== presentation.transitionActive || mindhomeState.displayedCondition !== presentation.currentCondition || mindhomeState.invitation !== presentation.invitation.phase || mindhomeState.invitationFailed !== presentation.invitation.failed)) {
    mindhomeState = { ...mindhomeState, transitioning: presentation.transitionActive, displayedCondition: presentation.currentCondition, invitation: presentation.invitation.phase, invitationFailed: presentation.invitation.failed };
    mindhomeView.render(mindhomeState);
  }
}

function returnFromMindHome(): void {
  if (!mindhomeState.active) return;
  const returnToLanding = mindhomeReturnToLanding;
  mindhomeReturnToLanding = false;
  ++mindhomeGeneration; mindhomeState = closedMindHome(); mindhomeFallback = false; mindhomeDomReady = undefined; mindhomeDomFailed = undefined;
  mindhomeView.render(mindhomeState); stage.classList.remove("is-mindhome"); scene?.returnFromMindHome();
  overlay.element.inert = false; overlay.element.hidden = false;
  if (returnToLanding) ecosystem.exit();
  else { ecosystemView.render(ecosystem.getState()); ecosystemView.focusVisitMindHome(); }
  refreshSceneActivity();
}

let ntsWasActive = false;
let ntsPreviousPhase = nts.getState().phase;
const unsubscribeNts = nts.subscribe(state => {
  const entering = nts.active && !ntsWasActive;
  const closing = state.phase === "closed" && ntsWasActive;
  const beginReturn = state.phase === "returning" && ntsPreviousPhase !== "returning";
  ntsWasActive = nts.active; ntsPreviousPhase = state.phase;
  if (entering) {
    overlay.element.inert = true; overlay.element.hidden = true;
    void scene?.enterNts();
  }
  if (closing) {
    scene?.finishNtsReturn(); overlay.element.inert = false; overlay.element.hidden = false;
    ecosystemView.render(ecosystem.getState()); ecosystemView.focusVisitNts();
  }
  if (nts.active) scene?.presentNts(state);
  if (beginReturn) scene?.returnFromNts(globalNavigationInProgress);
  ntsView.render(state);
  refreshSceneActivity();
  if (entering) ntsView.focusHeading();
  if (nts.active) queueMicrotask(advanceNts);
});

function advanceNts(): void {
  if (destroyed || !visible) return;
  const state = nts.getState();
  if (state.phase === "approaching" && (!scene || scene.ntsSettled)) nts.settle();
  else if (state.phase === "returning" && (!scene || scene.ntsReturnSettled)) nts.finishReturn();
}

function cancelNutuensaiJourney(settleInEcosystem: boolean): void {
  if (recognitionTimer) clearTimeout(recognitionTimer); recognitionTimer = undefined;
  if (!nutuensaiJourney.active) return;
  nutuensaiJourney.cancel();
  if (settleInEcosystem && ecosystem.getState().open) {
    if (ecosystem.getState().selectedNodeId !== "nutuensai") ecosystem.select("nutuensai");
    scene?.focusNutuensaiJourney(true); ecosystemView.focusNutuensaiArrival();
  }
}

opening = new FoundationalOpening(stage, overlay.element, prefersReducedMotion());
mountOpeningNavigation();
const stopReducedMotionObserver = observeReducedMotion((reduced) => {
  scene?.setReducedMotion(reduced); opening.setReducedMotion(reduced); boot.setReducedMotion(reduced);
  if (nts.active) scene?.presentNts(nts.getState());
  if (reduced && nutuensaiJourney.getState().phase === "recognition") {
    if (recognitionTimer) clearTimeout(recognitionTimer); recognitionTimer = undefined; recognitionReadyAt = 0;
  }
  if (reduced) advanceNutuensaiJourney();
  if (reduced) advanceNts();
});
const stopVisibilityObserver = observeDocumentVisibility((nextVisible) => {
  visible = nextVisible;
  opening.setVisible(nextVisible);
  refreshSceneActivity();
  interactionSound.setPageVisible(nextVisible);
  if (nextVisible) advanceNutuensaiJourney();
  if (nextVisible) advanceNts();
});
const unsubscribeLocale = localeController.subscribe((locale) => { overlay.setLocale(locale); mhbView.setLocale(locale); ecosystemView.setLocale(locale); ntsView.setLocale(locale); mindhomeView.setLocale(locale); mssView.setLocale(locale); lliView.setLocale(locale); projectHView.setLocale(locale); boot.setLocale(locale); opening.setLocale(locale); localizeGlobalNavigation(stage, locale); });

/** Explicit destinations share cleanup with local Return, but ignore entry provenance. */
function navigateGlobally(destination: GlobalDestination): void {
  if (destroyed || globalNavigationInProgress || overlay.isCreatorOpen()) return;
  globalNavigationInProgress = true;
  try {
    const fromShortcut = mindhomeReturnToLanding || mssReturnToLanding || lliReturnToLanding
      || projectHReturnToLanding || (nts.active && ntsFromShortcut) || nutuensaiJourney.active || projectHJourneyActive;
    opening?.skipOpening();
    if (controller.getState().aboutOpen) controller.setAboutOpen(false);
    cancelNutuensaiJourney(false);
    nutuensaiJourney.reset();
    if (projectHJourneyActive) cancelMondayJourney(false);
    if (boot.active) releaseBoot();

    // Keep the ecosystem mounted while destination-owned resources are released.
    mindhomeReturnToLanding = mssReturnToLanding = lliReturnToLanding = projectHReturnToLanding = false;
    closeMhb(destination === "ecosystem" && ecosystem.getState().open);
    if (projectHActive) returnFromProjectH();
    if (lliActive) returnFromLli();
    if (mssActive) returnFromMss();
    if (mindhomeState.active) returnFromMindHome();
    if (nts.active) {
      nts.requestReturn();
      nts.finishReturn();
    }
    ntsFromShortcut = false;
    lastNtsVisitRequest = undefined;
    requestedReturnFocus = null;
    if (destination === "home") {
      ecosystem.exit();
      controller.returnHome(!webglAvailable);
      scene?.resetCamera();
      const landingFocus = overlay.element.querySelector<HTMLElement>(webglAvailable
        ? '.entry-card [data-action="begin"]' : '.story-list h2');
      if (!webglAvailable && landingFocus) landingFocus.tabIndex = -1;
      landingFocus?.focus({ preventScroll: true });
    } else {
      const alreadyOpen = ecosystem.getState().open;
      const previousContext = alreadyOpen && !fromShortcut;
      if (!alreadyOpen) ecosystem.enter();
      if (!previousContext) {
        if (ecosystem.getState().selectedNodeId) ecosystem.select();
        if (alreadyOpen) scene?.resetEcosystemOverview();
      }
      if (ecosystem.getState().listOpen && webglAvailable) ecosystem.setListOpen(false);
      if (!previousContext || !ecosystem.getState().selectedNodeId) ecosystemView.focusHeading();
    }
    refreshWorldNavigation();
    refreshSceneActivity();
    window.scrollTo({ top: 0, behavior: "instant" });
    feedback(true);
  } finally { globalNavigationInProgress = false; }
}

const onKeyDown = (event: KeyboardEvent): void => {
  if (event.key !== "Escape") return;
  if (overlay.isCreatorOpen()) {
    event.preventDefault(); event.stopImmediatePropagation();
    overlay.closeCreator();
    return;
  }
  if (mhbOrigin) {
    event.preventDefault();
    event.stopImmediatePropagation();
    closeMhb(true);
    return;
  }
  if (boot.active) {
    event.preventDefault(); event.stopImmediatePropagation();
    cancelBoot();
    return;
  }
  if (projectHJourneyActive) {
    event.preventDefault(); event.stopImmediatePropagation();
    cancelMondayJourney();
    return;
  }
  if (projectHActive) {
    event.preventDefault(); event.stopImmediatePropagation();
    projectHView.back();
    return;
  }
  if (lliActive) {
    event.preventDefault(); event.stopImmediatePropagation();
    if (!lliView.overview()) returnFromLli();
    return;
  }
  if (mssActive) {
    event.preventDefault(); event.stopImmediatePropagation();
    if (!mssView.dismissWorkspace()) returnFromMss();
    return;
  }
  if (mindhomeState.active) {
    event.preventDefault(); event.stopImmediatePropagation();
    if (mindhomeState.invitation !== "quiet") { scene?.dismissMindHomeInvitation(); refreshMindHome(); }
    else returnFromMindHome();
    return;
  }
  if (nts.escape()) { event.preventDefault(); event.stopImmediatePropagation(); return; }
  const state = controller.getState();
  if (state.aboutOpen) controller.setAboutOpen(false);
  else if (nutuensaiJourney.active) {
    event.preventDefault(); event.stopPropagation(); cancelNutuensaiJourney(true);
  }
  else if (ecosystem.getState().open) {
    if (ecosystem.getState().listOpen) feedback(ecosystem.setListOpen(false));
    else if (ecosystem.getState().selectedNodeId) selectEcosystem();
    else feedback(ecosystem.exit());
  }
  else if (state.storyListOpen && webglAvailable) controller.setStoryListOpen(false);
};
window.addEventListener("keydown", onKeyDown);

function destroy(): void {
  if (destroyed) return; destroyed = true;
  if (recognitionTimer) clearTimeout(recognitionTimer); recognitionTimer = undefined;
  unsubscribeNutuensaiJourney(); nutuensaiJourney.dispose();
  unsubscribeNts(); nts.dispose(); ntsView.dispose();
  ++mindhomeGeneration; mindhomeView.dispose();
  mssView.dispose();
  lliView.close();
  projectHView.close();
  boot.close();
  mhbView.close();
  opening.dispose();
  unsubscribe();
  unsubscribeEcosystem();
  window.removeEventListener("keydown", onKeyDown);
  unsubscribeLocale();
  stopReducedMotionObserver();
  stopVisibilityObserver();
  scene?.dispose();
  scene = undefined;
  interactionSound.dispose();
}

if (import.meta.env.DEV) {
  window.__MSXAI_STORY_WORLD__ = {
    inspect: () => ({ ...(scene?.getInspection() ?? { rendererType: "unavailable" as const, storyListFallback: true as const }), overviewState: ecosystem.getState(), storyState: controller.getState(), journeyState: nutuensaiJourney.getState(), ntsVisitRequest: lastNtsVisitRequest, ntsState: nts.getState(), mindhomeState }),
    selectNode: (nodeId) => { if (ecosystem.getState().open) selectEcosystem(nodeId); else controller.selectNode(nodeId); },
    destroy,
  };
}

window.addEventListener("beforeunload", destroy, { once: true });
