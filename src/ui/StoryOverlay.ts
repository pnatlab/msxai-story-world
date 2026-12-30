import { MHB_COPY } from "../mhb/content";
import mhbMark from "../assets/product-marks/mhb.png";
import { cognitiveMark, QUIET_BOOT_COPY } from "../cognitive/QuietBoot";
import uranus from "../cognitive/uranus.svg";
import type { StoryState } from "../story/storyState";
import type { Locale } from "../story/localeState";
import { CREATOR_COPY, localizedBeat, localizedNode, localizedNextLabel, localizedTruthfulnessNotice, localizedWorldTitle, MEANING_COPY, UI_COPY } from "../i18n";
import type { StoryWorldDefinition } from "../world/world.schema";
import { createAccessibleStoryView } from "./AccessibleStoryView";
import { FOUNDATIONAL_ATTRIBUTION, FOUNDATIONAL_QUOTE } from "./foundationalOpeningModel";
import type { NutuensaiStorySource } from "../story/nutuensaiStoryJourney";

export interface OverlayActions {
  readonly openMhb: (trigger: HTMLButtonElement) => void;
  readonly enterEcosystem: () => void;
  readonly startMindHomeStory: (trigger: HTMLButtonElement) => void;
  readonly runCognitiveOs: (trigger: HTMLButtonElement) => void;
  readonly startLliStory: (trigger: HTMLButtonElement) => void;
  readonly startMondayStory: (trigger: HTMLButtonElement) => void;
  readonly startMssStory: (trigger: HTMLButtonElement) => void;
  readonly startNutuensaiStory: (source: NutuensaiStorySource, trigger: HTMLButtonElement) => void;
  readonly beginStory: () => void;
  readonly exploreFreely: () => void;
  readonly resumeStory: () => void;
  readonly next: () => void;
  readonly back: () => void;
  readonly resetView: () => void;
  readonly returnToHuman: () => void;
  readonly selectNode: (nodeId: string) => void;
  readonly setStoryListOpen: (open: boolean) => void;
  readonly setAboutOpen: (open: boolean) => void;
  readonly replayOpening: (trigger: HTMLButtonElement) => void;
  readonly setLocale: (locale: Locale) => void;
  readonly enableSound: () => Promise<boolean>;
  readonly disableSound: () => Promise<void>;
  readonly isSoundEnabled: () => boolean;
  readonly playInteractionSound: () => void;
}

type NodeProjection = { x: number; y: number; depth: number; visible: boolean };

export class StoryOverlay {
  public readonly element = document.createElement("div");
  private readonly labels = new Map<string, HTMLButtonElement>();
  private readonly detail = document.createElement("aside");
  private readonly entry = document.createElement("section");
  private readonly about = document.createElement("section");
  private readonly creator = document.createElement("dialog");
  private creatorTrigger?: HTMLButtonElement;
  private creatorOpen = false;
  private copyFeedbackTimer?: ReturnType<typeof setTimeout>;
  private copyFeedback: "copied" | "failed" | undefined;
  private readonly storyList: ReturnType<typeof createAccessibleStoryView>;
  private currentState?: StoryState;
  private aboutReplaySuspended = false;
  private projectNode?: (nodeId: string) => NodeProjection;
  private locale: Locale = "en";
  private readonly fallbackMessage?: { readonly en: string; readonly th: string };

  public constructor(private readonly world: StoryWorldDefinition, private readonly actions: OverlayActions, fallbackMessage?: { readonly en: string; readonly th: string }) {
    this.fallbackMessage = fallbackMessage;
    this.element.className = "story-overlay";
    this.element.innerHTML = `
      <header class="story-header">
        <button type="button" class="wordmark" data-copy="wordmark">MSxAI <span>Story World</span></button>
        <p class="free-mode-cue" data-copy="free-mode" hidden></p>
        <div class="story-header__actions">
          <div class="story-header__secondary">
          <button class="quiet-button" type="button" data-action="show-about" data-copy="show-about"></button>
          <button class="quiet-button" type="button" data-action="show-creator" data-copy="show-creator"></button>
          <button class="quiet-button" type="button" data-action="story-list" data-copy="story-list"></button>
          <button class="quiet-button sound-toggle" type="button" data-action="sound"></button>
          </div>
          <div class="language-switch" role="group" data-copy-label="language">
            <button type="button" data-locale="en" aria-label="English">EN</button>
            <span aria-hidden="true">|</span>
            <button type="button" data-locale="th" aria-label="ภาษาไทย">TH</button>
          </div>
        </div>
      </header>
      <section class="story-copy" aria-live="polite">
        <p class="eyebrow" data-copy="mode"></p>
        <h1 data-copy="title"></h1>
        <div data-copy="lines"></div>
        <button class="quiet-button nutuensai-story-button" type="button" data-action="nutuensai-story" data-nutuensai-entry="human" hidden></button>
      </section>
      <nav class="story-controls" data-copy-label="storyControls">
        <button class="quiet-button" type="button" data-action="back" data-copy="back"></button>
        <button class="primary-button" type="button" data-action="next" data-copy="next"></button>
        <button class="quiet-button" type="button" data-action="explore" data-copy="explore"></button>
        <button class="quiet-button" type="button" data-action="reset" data-copy="reset"></button>
        <button class="quiet-button" type="button" data-action="human" data-copy="human"></button>
      </nav>
      <p class="truth-cue" data-copy="truth-cue"></p>
      <div class="node-labels" data-copy-label="conceptAnchors"></div>
    `;

    this.entry.className = "entry-card";
    this.entry.dataset.testid = "entry-card";
    this.entry.innerHTML = `
      <p class="eyebrow" data-copy="entry-eyebrow"></p>
      <h1 data-copy="entry-title"></h1>
      <p class="entry-card__boundary" data-copy="entry-boundary"></p>
      <div class="entry-card__actions">
        <button class="primary-button" type="button" data-action="begin" data-copy="begin"></button>
        <button class="quiet-button" type="button" data-action="free" data-copy="free"></button>
        <button class="quiet-button" type="button" data-action="living-ecosystem"></button>
        <button class="quiet-button mhb-entry" type="button" data-action="mhb-product">
          <img src="${mhbMark}" width="22" height="22" alt=""><span></span>
        </button>
      </div>
      <button class="cognitive-entry" type="button" data-action="cognitive-os">${cognitiveMark}<span data-os-entry-label></span><span aria-hidden="true">→</span></button>
      <div class="entry-card__story-shortcuts">
        <button class="quiet-button nutuensai-story-button" type="button" data-action="nutuensai-story" data-nutuensai-entry="home"></button>
        <button class="quiet-button mindhome-story-button" type="button" data-action="mindhome-story"></button>
        <button class="quiet-button mss-story-button" type="button" data-action="mss-story"></button>
        <button class="quiet-button lli-story-button" type="button" data-action="lli-story"></button>
        <button class="quiet-button monday-story-button" type="button" data-action="monday-story"></button>
      </div>
      <p class="fallback-message" data-copy="fallback" role="status" hidden></p>
    `;
    this.element.append(this.entry);

    this.detail.className = "concept-detail";
    this.detail.setAttribute("aria-live", "polite");
    this.element.append(this.detail);

    this.about.className = "about-dialog";
    this.about.setAttribute("role", "dialog");
    this.about.setAttribute("aria-modal", "true");
    this.about.setAttribute("aria-label", UI_COPY.en.showAbout);
    this.about.hidden = true;
    this.about.innerHTML = `
      <div class="about-dialog__panel">
        <button class="icon-button" type="button" data-action="close-about">×</button>
        <p class="eyebrow" data-copy="meaning"></p>
        <h2 data-copy="meaning-title"></h2>
        <p data-copy="meaning-boundary"></p>
        <p data-copy="meaning-editorial"></p>
        <p data-copy="meaning-relationships"></p>
        <details class="foundational-note"><summary data-copy="foundational-statement"></summary><figure lang="en"><blockquote></blockquote><figcaption></figcaption></figure><button class="quiet-button foundational-note__replay" type="button" data-action="replay-opening" data-copy="replay-opening"></button></details>
      </div>
    `;
    this.element.append(this.about);
    this.about.querySelector(".foundational-note blockquote")!.textContent = FOUNDATIONAL_QUOTE;
    this.about.querySelector(".foundational-note figcaption")!.textContent = FOUNDATIONAL_ATTRIBUTION;

    this.creator.className = "creator-dialog";
    this.creator.setAttribute("aria-labelledby", "creator-title");
    this.creator.innerHTML = `
      <div class="creator-dialog__panel">
        <button class="icon-button creator-dialog__close" type="button" data-action="close-creator">×</button>
        <p class="eyebrow" data-creator-copy="eyebrow"></p>
        <div class="creator-dialog__language language-switch" role="group" data-copy-label="language"><button type="button" data-locale="en" aria-label="English">EN</button><span aria-hidden="true">|</span><button type="button" data-locale="th" aria-label="ภาษาไทย">TH</button></div>
        <div class="creator-dialog__identity">
          <img class="creator-dialog__mark" src="${uranus}" alt="" aria-hidden="true">
          <div><h2 id="creator-title">pnat</h2><p class="creator-dialog__name" data-creator-copy="name"></p><p class="creator-dialog__role" data-creator-copy="role"></p></div>
        </div>
        <p class="creator-dialog__introduction" data-creator-copy="introduction"></p>
        <p class="creator-dialog__statement" data-creator-copy="statement"></p>
        <section class="creator-dialog__section" aria-labelledby="creator-writing-title">
          <h3 id="creator-writing-title" data-creator-copy="writingTitle"></h3>
          <p data-creator-copy="writingDescription"></p>
          <a class="creator-dialog__link" href="https://medium.com/@peeranat.earth" target="_blank" rel="noopener noreferrer" data-creator-copy="medium"></a>
        </section>
        <section class="creator-dialog__section" aria-labelledby="creator-contact-title">
          <h3 id="creator-contact-title" data-creator-copy="contactTitle"></h3>
          <p data-creator-copy="contactDescription"></p>
          <div class="creator-dialog__email-row"><a class="creator-dialog__email" href="mailto:peeranat.earth@gmail.com">peeranat.earth@gmail.com</a><button class="creator-dialog__copy" type="button" data-action="copy-creator-email"></button></div>
          <p class="creator-dialog__feedback" role="status" aria-live="polite" data-creator-copy="feedback" hidden></p>
        </section>
        <blockquote class="creator-dialog__principle" data-creator-copy="principle"></blockquote>
        <p class="creator-dialog__signature" data-creator-copy="signature"></p>
      </div>`;
    this.element.append(this.creator);
    this.creator.addEventListener("close", () => this.onCreatorClosed());

    this.storyList = createAccessibleStoryView(world, {
      selectNode: actions.selectNode,
      back: actions.back,
      next: actions.next,
      returnToHuman: actions.returnToHuman,
      close: () => actions.setStoryListOpen(false),
      playInteractionSound: actions.playInteractionSound,
    });
    this.storyList.element.hidden = true;
    this.element.append(this.storyList.element);
    const overviewEntry = document.createElement("button");
    overviewEntry.type = "button";
    overviewEntry.className = "quiet-button";
    overviewEntry.dataset.action = "living-ecosystem";
    this.storyList.element.querySelector(".story-list__actions")!.append(overviewEntry);
    if (fallbackMessage) {
      const equivalent = document.createElement("button"); equivalent.type = "button";
      equivalent.className = "quiet-button nutuensai-story-button"; equivalent.dataset.action = "nutuensai-story"; equivalent.dataset.nutuensaiEntry = "fallback";
      this.storyList.element.querySelector(".story-list__current")!.append(equivalent);
    }
    if (fallbackMessage) {
      const controls = this.storyList.element.querySelector(".story-list__actions")!;
      this.storyList.element.querySelector(".story-list__current")!.append(
        this.entry.querySelector('[data-action="mhb-product"]')!.cloneNode(true)
      );
      for (const action of ["cognitive-os", "lli-story", "monday-story"]) {
        controls.append(this.entry.querySelector(`[data-action="${action}"]`)!.cloneNode(true));
      }
    }
    for (const [selector, start] of [["mhb-product", actions.openMhb], ["cognitive-os", actions.runCognitiveOs], ["lli-story", actions.startLliStory], ["monday-story", actions.startMondayStory]] as const) {
      this.element.querySelectorAll<HTMLButtonElement>(`[data-action="${selector}"]`).forEach(button =>
        button.addEventListener("click", () => start(button)));
    }
    this.element.querySelectorAll<HTMLButtonElement>('[data-action="nutuensai-story"]').forEach(button => {
      button.addEventListener("click", () => {
        const source = button.dataset.nutuensaiEntry === "home" || this.currentState?.entryOpen ? "home" : "human";
        actions.startNutuensaiStory(source, button);
      });
    });
    this.element.querySelector<HTMLButtonElement>('[data-action="mindhome-story"]')!
      .addEventListener("click", (event) => actions.startMindHomeStory(event.currentTarget as HTMLButtonElement));
    this.element.querySelector<HTMLButtonElement>('[data-action="mss-story"]')!
      .addEventListener("click", (event) => actions.startMssStory(event.currentTarget as HTMLButtonElement));
    this.element.querySelectorAll('[data-action="living-ecosystem"]').forEach((button) => {
      button.addEventListener("click", actions.enterEcosystem);
    });

    const labels = this.element.querySelector<HTMLElement>(".node-labels");
    if (!labels) throw new Error("Node label region is missing.");
    world.nodes.forEach((node) => {
      const button = document.createElement("button");
      button.className = "node-label";
      button.type = "button";
      button.dataset.nodeId = node.id;
      button.innerHTML = "<strong></strong>";
      button.addEventListener("click", () => {
        if (this.currentState?.selectedNodeId === node.id) return;
        actions.selectNode(node.id);
        actions.playInteractionSound();
      });
      labels.append(button);
      this.labels.set(node.id, button);
    });

    this.bindActions();
    this.renderStaticCopy();
  }

  public setProjector(projectNode: (nodeId: string) => NodeProjection): void {
    this.projectNode = projectNode;
  }

  public setLocale(locale: Locale): void {
    this.locale = locale;
    this.renderStaticCopy();
    if (this.currentState) this.render(this.currentState);
  }

  public isCreatorOpen(): boolean { return this.creatorOpen; }

  public closeCreator(): void {
    if (this.creator.open) this.creator.close();
    this.onCreatorClosed();
  }

  public setAboutReplaySuspended(suspended: boolean): void {
    this.aboutReplaySuspended = suspended;
    this.about.hidden = suspended || !this.currentState?.aboutOpen;
  }

  public render(state: StoryState): void {
    this.currentState = state;
    this.renderStaticCopy();
    const beat = this.world.beats[state.beatIndex];
    const localized = localizedBeat(beat, this.locale);
    this.element.querySelector<HTMLElement>('[data-copy="mode"]')!.textContent = state.mode === "guided"
      ? `${UI_COPY[this.locale].guidedStory} · ${beat.order + 1} / ${this.world.beats.length}`
      : UI_COPY[this.locale].freeExplore;
    this.element.querySelector<HTMLElement>('[data-copy="title"]')!.textContent = localized.title;
    const lines = this.element.querySelector<HTMLElement>('[data-copy="lines"]')!;
    lines.replaceChildren(...localized.lines.map((line) => {
      const paragraph = document.createElement("p");
      paragraph.textContent = line;
      return paragraph;
    }));
    this.entry.hidden = !state.entryOpen;
    this.element.querySelector<HTMLElement>(".story-copy")!.hidden = state.entryOpen || state.mode === "free";
    this.element.querySelector<HTMLElement>('[data-copy="free-mode"]')!.hidden = state.mode !== "free" || state.entryOpen;
    this.element.querySelector<HTMLElement>(".story-controls")!.hidden = state.entryOpen;
    this.about.hidden = this.aboutReplaySuspended || !state.aboutOpen;
    this.storyList.element.hidden = !state.storyListOpen;
    this.storyList.render(state, this.locale);
    const humanEntry = state.mode === "guided" && beat.id === "human" && !state.entryOpen;
    const fallbackList = Boolean(this.fallbackMessage && state.storyListOpen);
    this.element.querySelector<HTMLButtonElement>('[data-nutuensai-entry="home"]')!.hidden = state.storyListOpen || state.aboutOpen;
    this.element.querySelector<HTMLButtonElement>('[data-nutuensai-entry="human"]')!.hidden = !humanEntry || state.storyListOpen || state.aboutOpen;
    const equivalent = this.element.querySelector<HTMLButtonElement>('[data-nutuensai-entry="fallback"]');
    if (equivalent) equivalent.hidden = !fallbackList || state.aboutOpen || !state.entryOpen && !humanEntry;

    const next = this.element.querySelector<HTMLButtonElement>('[data-action="next"]')!;
    const back = this.element.querySelector<HTMLButtonElement>('[data-action="back"]')!;
    next.textContent = state.mode === "free" ? UI_COPY[this.locale].resumeStory : localizedNextLabel(beat, this.locale) ?? UI_COPY[this.locale].storyComplete;
    next.disabled = state.mode === "guided" && state.beatIndex === this.world.beats.length - 1;
    back.disabled = state.mode === "free" || state.beatIndex === 0;
    const explore = this.element.querySelector<HTMLButtonElement>('[data-action="explore"]')!;
    explore.textContent = UI_COPY[this.locale].exploreFreely;
    explore.hidden = state.mode === "free";
    this.renderDetail(state.selectedNodeId);
    this.refreshLabels();
  }

  public refreshLabels(): void {
    if (this.element.classList.contains("is-ecosystem")) return;
    if (!this.currentState || !this.projectNode) {
      this.labels.forEach((label) => { label.hidden = true; });
      return;
    }
    const beat = this.world.beats[this.currentState.beatIndex];
    const visibleNodes = this.currentState.mode === "free" ? this.world.nodes.map((node) => node.id) : beat.revealNodeIds;
    this.labels.forEach((label, id) => {
      const projection = this.projectNode?.(id);
      const node = this.world.nodes.find((entry) => entry.id === id);
      const isPrimaryNode = node?.kind === "human" || node?.kind === "intention" || node?.kind === "framework";
      const shouldName = this.currentState?.mode === "free"
        ? isPrimaryNode || id === this.currentState.selectedNodeId
        : id === beat.focusNodeId || (beat.id === "opening" && id === "human") || id === this.currentState?.selectedNodeId;
      const visible = visibleNodes.includes(id) && shouldName && Boolean(projection?.visible) && !this.currentState?.storyListOpen;
      label.hidden = !visible;
      label.classList.toggle("is-selected", id === this.currentState?.selectedNodeId);
      if (projection) {
        label.style.transform = `translate(${projection.x}px, ${projection.y}px)`;
        label.style.opacity = String(Math.max(0.48, Math.min(1, 1.18 - projection.depth * 0.35)));
      }
    });
  }

  private renderStaticCopy(): void {
    const copy = UI_COPY[this.locale];
    this.element.querySelector('[data-copy="foundational-statement"]')!.textContent = copy.foundationalStatement;
    this.element.querySelector('[data-copy="replay-opening"]')!.textContent = copy.replayOpening;
    this.element.querySelectorAll('[data-action="living-ecosystem"]').forEach((button) => { button.textContent = copy.livingEcosystem; });
    this.element.querySelectorAll('[data-action="nutuensai-story"]').forEach(button => { button.textContent = copy.nutuensaiStory; });
    this.element.querySelector<HTMLButtonElement>('[data-action="mindhome-story"]')!.textContent = copy.mindhomeStory;
    this.element.querySelectorAll('[data-action="mhb-product"] span').forEach(label => {
      label.textContent = MHB_COPY[this.locale].entry;
    });
    const cognitive = QUIET_BOOT_COPY[this.locale];
    this.element.querySelectorAll("[data-os-entry-label]").forEach(label => { label.textContent = cognitive.run; });
    this.element.querySelectorAll('[data-action="lli-story"]').forEach(button => { button.textContent = cognitive.lli; });
    this.element.querySelector<HTMLButtonElement>('[data-action="mss-story"]')!.textContent = copy.mssStory;
    this.element.querySelectorAll('[data-action="monday-story"]').forEach(button => { button.textContent = copy.mondayStory; });
    const opening = localizedBeat(this.world.beats[0], this.locale);
    document.title = copy.pageTitle;
    document.documentElement.lang = this.locale;
    this.element.querySelector<HTMLElement>('[data-copy="wordmark"]')!.innerHTML = `MSxAI <span>${copy.storyWorld}</span>`;
    this.element.querySelector<HTMLElement>('[data-copy="wordmark"]')!.setAttribute("aria-label", this.locale === "en" ? "Home" : "หน้าแรก");
    this.element.querySelector<HTMLElement>('[data-copy="free-mode"]')!.textContent = copy.freeExplore;
    this.element.querySelector<HTMLElement>('[data-copy="show-about"]')!.textContent = copy.showAbout;
    this.element.querySelector<HTMLElement>('[data-copy="story-list"]')!.textContent = copy.storyList;
    this.element.querySelector<HTMLElement>('[data-copy="back"]')!.textContent = copy.back;
    this.element.querySelector<HTMLElement>('[data-copy="next"]')!.textContent = copy.next;
    this.element.querySelector<HTMLElement>('[data-copy="explore"]')!.textContent = copy.exploreFreely;
    this.element.querySelector<HTMLElement>('[data-copy="reset"]')!.textContent = copy.resetView;
    this.element.querySelector<HTMLElement>('[data-copy="human"]')!.textContent = copy.returnToHuman;
    this.element.querySelector<HTMLElement>('[data-copy="truth-cue"]')!.textContent = copy.conceptualRelationships;
    this.element.querySelector<HTMLElement>('[data-copy="entry-eyebrow"]')!.textContent = localizedWorldTitle(this.locale);
    this.element.querySelector<HTMLElement>('[data-copy="entry-title"]')!.textContent = opening.lines.join(" ");
    this.element.querySelector<HTMLElement>('[data-copy="entry-boundary"]')!.textContent = localizedTruthfulnessNotice(this.world, this.locale);
    this.element.querySelector<HTMLElement>('[data-copy="begin"]')!.textContent = copy.beginStory;
    this.element.querySelector<HTMLElement>('[data-copy="free"]')!.textContent = copy.exploreFreely;
    const fallback = this.element.querySelector<HTMLElement>('[data-copy="fallback"]')!;
    fallback.textContent = this.fallbackMessage?.[this.locale] ?? "";
    fallback.hidden = !this.fallbackMessage;
    this.about.setAttribute("aria-label", copy.showAbout);
    this.element.querySelector<HTMLElement>('[data-copy="show-creator"]')!.textContent = copy.showCreator;
    this.creator.setAttribute("aria-label", copy.showCreator);
    const creatorCopy = CREATOR_COPY[this.locale];
    this.creator.querySelectorAll<HTMLElement>("[data-creator-copy]").forEach((element) => {
      const key = element.dataset.creatorCopy;
      if (key === "feedback") {
        const feedback = this.copyFeedback;
        element.textContent = feedback ? (feedback === "copied" ? creatorCopy.emailCopied : creatorCopy.emailCopyFailed) : "";
        element.hidden = !feedback;
      } else if (key && key in creatorCopy) {
        element.textContent = creatorCopy[key as keyof typeof creatorCopy];
      }
    });
    this.element.querySelector<HTMLElement>('[data-copy="meaning"]')!.textContent = copy.meaning;
    this.element.querySelector<HTMLElement>('[data-copy="meaning-title"]')!.textContent = MEANING_COPY[this.locale].title;
    this.element.querySelector<HTMLElement>('[data-copy="meaning-boundary"]')!.textContent = localizedTruthfulnessNotice(this.world, this.locale);
    this.element.querySelector<HTMLElement>('[data-copy="meaning-editorial"]')!.textContent = MEANING_COPY[this.locale].editorialParagraph;
    this.element.querySelector<HTMLElement>('[data-copy="meaning-relationships"]')!.textContent = MEANING_COPY[this.locale].relationshipClarification;
    this.element.querySelector<HTMLElement>('[data-copy-label="storyControls"]')!.setAttribute("aria-label", copy.storyControls);
    this.element.querySelector<HTMLElement>('[data-copy-label="conceptAnchors"]')!.setAttribute("aria-label", copy.conceptAnchors);
    this.element.querySelector<HTMLElement>('[data-copy-label="language"]')!.setAttribute("aria-label", copy.language);
    this.creator.querySelector(".language-switch")!.setAttribute("aria-label", copy.language);
    this.element.querySelector<HTMLButtonElement>('[data-action="close-about"]')!.setAttribute("aria-label", copy.closeAbout);
    this.creator.querySelector<HTMLButtonElement>("[data-action='close-creator']")!.setAttribute("aria-label", copy.closeCreator);
    this.creator.querySelector<HTMLButtonElement>("[data-action='copy-creator-email']")!.textContent = creatorCopy.copyEmail;
    this.renderSoundControl();
    const languageButtons = this.element.querySelectorAll<HTMLButtonElement>(".story-header [data-locale]");
    [...languageButtons, ...this.creator.querySelectorAll<HTMLButtonElement>("[data-locale]")].forEach(button => {
      const active = button.dataset.locale === this.locale;
      button.setAttribute("aria-pressed", String(active));
      button.classList.toggle("is-active", active);
    });
    this.labels.forEach((button, id) => {
      const node = this.world.nodes.find((entry) => entry.id === id);
      if (node) button.querySelector("strong")!.textContent = localizedNode(node, this.locale).label;
    });
  }

  private renderDetail(selectedNodeId?: string): void {
    const node = this.world.nodes.find((entry) => entry.id === selectedNodeId);
    const beat = this.currentState ? this.world.beats[this.currentState.beatIndex] : undefined;
    const isAutomaticGuidedFocus = this.currentState?.mode === "guided" && beat?.focusNodeId === selectedNodeId;
    if (!node || this.currentState?.entryOpen || this.currentState?.storyListOpen || isAutomaticGuidedFocus) {
      this.detail.hidden = true;
      return;
    }
    this.detail.hidden = false;
    const localized = localizedNode(node, this.locale);
    this.detail.innerHTML = `
      <p class="eyebrow" data-copy="detail-eyebrow"></p>
      <h2 data-copy="detail-title"></h2>
      <p data-copy="detail-summary"></p>
      <ul data-copy="detail-lines"></ul>
    `;
    this.detail.querySelector<HTMLElement>('[data-copy="detail-eyebrow"]')!.textContent = UI_COPY[this.locale].conceptAnchor;
    this.detail.querySelector<HTMLElement>('[data-copy="detail-title"]')!.textContent = localized.label;
    this.detail.querySelector<HTMLElement>('[data-copy="detail-summary"]')!.textContent = localized.summary;
    const lines = this.detail.querySelector<HTMLUListElement>('[data-copy="detail-lines"]')!;
    localized.detail.forEach((line) => {
      const item = document.createElement("li");
      item.textContent = line;
      lines.append(item);
    });
  }

  private bindActions(): void {
    const listen = (action: string, callback: () => void) => {
      this.element.querySelector<HTMLButtonElement>(`[data-action="${action}"]`)?.addEventListener("click", callback);
    };
    listen("begin", () => { this.actions.beginStory(); this.actions.playInteractionSound(); });
    listen("free", () => { this.actions.exploreFreely(); this.actions.playInteractionSound(); });
    listen("next", () => {
      if (this.currentState?.mode === "free") {
        this.actions.resumeStory();
        this.actions.playInteractionSound();
      } else if (this.currentState && this.currentState.beatIndex < this.world.beats.length - 1) {
        this.actions.next();
        this.actions.playInteractionSound();
      }
    });
    listen("back", () => {
      if (this.currentState?.mode === "guided" && this.currentState.beatIndex > 0) {
        this.actions.back();
        this.actions.playInteractionSound();
      }
    });
    listen("explore", () => {
      if (this.currentState?.mode !== "free") {
        this.actions.exploreFreely();
        this.actions.playInteractionSound();
      }
    });
    listen("reset", this.actions.resetView);
    listen("human", () => {
      if (this.currentState && (this.currentState.beatIndex !== 1 || this.currentState.selectedNodeId !== "human" || this.currentState.mode !== "guided")) {
        this.actions.returnToHuman();
        this.actions.playInteractionSound();
      }
    });
    listen("story-list", () => { this.actions.setStoryListOpen(true); this.actions.playInteractionSound(); });
    listen("show-about", () => this.actions.setAboutOpen(true));
    listen("close-about", () => this.actions.setAboutOpen(false));
    this.element.querySelector<HTMLButtonElement>('[data-action="show-creator"]')!.addEventListener("click", (event) => this.openCreator(event.currentTarget as HTMLButtonElement));
    this.creator.querySelector<HTMLButtonElement>("[data-action='close-creator']")!.addEventListener("click", () => this.closeCreator());
    this.creator.querySelector<HTMLButtonElement>("[data-action='copy-creator-email']")!.addEventListener("click", () => { void this.copyCreatorEmail(); });
    listen("replay-opening", () => this.actions.replayOpening(this.about.querySelector<HTMLButtonElement>('[data-action="replay-opening"]')!));
    listen("sound", () => {
      if (this.actions.isSoundEnabled()) {
        void this.actions.disableSound().then(() => this.renderSoundControl());
      } else {
        void this.actions.enableSound().then((enabled) => {
          if (enabled) this.actions.playInteractionSound();
          this.renderSoundControl();
        });
      }
    });
    this.element.querySelectorAll<HTMLButtonElement>("[data-locale]").forEach((button) => {
      button.addEventListener("click", () => {
        const locale = button.dataset.locale;
        if ((locale === "en" || locale === "th") && locale !== this.locale) {
          this.actions.setLocale(locale);
          this.actions.playInteractionSound();
        }
      });
    });
  }

  private renderSoundControl(): void {
    const button = this.element.querySelector<HTMLButtonElement>('[data-action="sound"]');
    if (!button) return;
    const enabled = this.actions.isSoundEnabled();
    const copy = UI_COPY[this.locale];
    const label = enabled ? copy.soundOnState : copy.soundOffState;
    button.replaceChildren(createSoundIcon(enabled), createSoundLabel(label));
    button.dataset.soundState = enabled ? "on" : "off";
    button.setAttribute("aria-pressed", String(enabled));
    button.setAttribute("aria-label", enabled ? copy.turnSoundOff : copy.turnSoundOn);
  }

  public openCreator(trigger: HTMLButtonElement): void {
    if (this.creatorOpen) return;
    // The modal must be outside the suspended world while a product is open.
    if (this.element.hidden) trigger.closest("article")?.append(this.creator);
    this.creatorTrigger = trigger;
    this.creatorOpen = true;
    this.copyFeedback = undefined;
    this.renderCreatorCopy();
    this.creator.showModal();
    this.creator.querySelector<HTMLButtonElement>("[data-action='close-creator']")!.focus({ preventScroll: true });
  }

  private onCreatorClosed(): void {
    if (!this.creatorOpen || this.creator.open) return;
    this.creatorOpen = false;
    if (this.creator.parentElement !== this.element) this.element.append(this.creator);
    if (this.copyFeedbackTimer) clearTimeout(this.copyFeedbackTimer);
    this.copyFeedbackTimer = undefined;
    this.copyFeedback = undefined;
    const trigger = this.creatorTrigger;
    this.creatorTrigger = undefined;
    trigger?.focus({ preventScroll: true });
  }

  private async copyCreatorEmail(): Promise<void> {
    if (this.copyFeedbackTimer) clearTimeout(this.copyFeedbackTimer);
    try {
      await navigator.clipboard.writeText("peeranat.earth@gmail.com");
      this.copyFeedback = "copied";
    } catch {
      this.copyFeedback = "failed";
    }
    this.renderCreatorCopy();
    this.copyFeedbackTimer = setTimeout(() => {
      this.copyFeedback = undefined;
      this.copyFeedbackTimer = undefined;
      this.renderCreatorCopy();
    }, 2400);
  }

  private renderCreatorCopy(): void {
    const copy = CREATOR_COPY[this.locale];
    this.creator.querySelectorAll<HTMLElement>("[data-creator-copy]").forEach((element) => {
      const key = element.dataset.creatorCopy;
      if (key === "feedback") {
        element.textContent = this.copyFeedback ? (this.copyFeedback === "copied" ? copy.emailCopied : copy.emailCopyFailed) : "";
        element.hidden = !this.copyFeedback;
      } else if (key && key in copy) {
        element.textContent = copy[key as keyof typeof copy];
      }
    });
    this.creator.querySelector<HTMLButtonElement>("[data-action='copy-creator-email']")!.textContent = copy.copyEmail;
  }
}

function createSoundLabel(text: string): HTMLSpanElement {
  const label = document.createElement("span");
  label.className = "sound-toggle__label";
  label.textContent = text;
  return label;
}

function createSoundIcon(enabled: boolean): SVGSVGElement {
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.classList.add("sound-toggle__icon");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  icon.setAttribute("focusable", "false");
  icon.dataset.state = enabled ? "on" : "off";
  icon.innerHTML = enabled
    ? `<path d="M4 10v4h4l5 4V6l-5 4H4Z"/><path d="M16 9.5a3.5 3.5 0 0 1 0 5"/><path d="M18.5 7a7 7 0 0 1 0 10"/>`
    : `<path d="M4 10v4h4l5 4V6l-5 4H4Z"/><path d="m16 10 4 4m0-4-4 4"/>`;
  return icon;
}
