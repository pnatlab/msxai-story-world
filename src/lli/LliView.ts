import type { Locale } from "../story/localeState";
import type { LliPhase } from "./LliPresentation";
import { bindOrbit, type OrbitInput } from "./orbit";
import { DOMAINS, LLI_COPY, type Star } from "./content";
import { LINKS, restingMap, type Projection } from "./constellation";

export class LliView {
  readonly element = document.createElement("section");
  private readonly map: HTMLElement;
  private readonly nodes = new Map<Star, HTMLButtonElement>();
  private readonly links: SVGLineElement[] = [];
  private readonly observer: ResizeObserver;
  private locale: Locale = "en";
  private selected?: Star;
  private phase: LliPhase = "gateway";
  private focusTimer?: ReturnType<typeof setTimeout>;
  private readonly gateway: HTMLElement;
  private readonly core: HTMLButtonElement;
  private readonly body: HTMLElement;
  private readonly picker: HTMLSelectElement;
  private readonly clearGestures: () => void;

  constructor(private readonly actions: {
    return: () => void;
    locale: (locale: Locale) => void;
    invalidate: () => void;
    activate: () => boolean;
    orbit: (input: OrbitInput) => void;
    overview: () => void;
  }) {
    this.element.className = "lli-destination";
    this.element.hidden = true;
    this.element.setAttribute("aria-labelledby", "lli-title");
    this.element.innerHTML = `
      <header class="lli-header">
        <div class="lli-brand">MSxAI <span aria-hidden="true">/</span> LLI Story</div>
        <div class="lli-locale" role="group">
          <button type="button" lang="en" data-lli-locale="en" aria-label="English">EN</button>
          <button type="button" lang="th" data-lli-locale="th" aria-label="ภาษาไทย">TH</button>
        </div>
        <button type="button" class="quiet-button" data-lli="return"><span aria-hidden="true">←</span> <span></span></button>
      </header>
      <div class="lli-gateway">
        <p class="lli-theme"></p>
        <h1 id="lli-gateway-title" tabindex="-1">LLi</h1>
        <p class="lli-full-name" lang="en">Large Language Intention</p>
        <button type="button" class="lli-core" data-lli="core"><span aria-hidden="true"></span></button>
        <div class="lli-invitation">
          <p></p><p></p>
          <button type="button" class="lli-enter" data-lli="enter"><span></span> <span aria-hidden="true">→</span></button>
        </div>
      </div>
      <div class="lli-body">
        <div class="lli-heading">
          <p lang="en">Large Language Intention</p>
          <h1 id="lli-title" tabindex="-1"><span></span> <em></em></h1>
        </div>
        <div class="lli-map" role="group" aria-describedby="lli-map-help" tabindex="0">
          <span id="lli-map-help" class="lli-visually-hidden"></span>
          <svg aria-hidden="true" viewBox="0 0 1000 1000" preserveAspectRatio="none"></svg>
        </div>
        <div class="lli-reading" aria-live="polite" aria-atomic="true">
          <div class="lli-definition"><h2></h2><p></p></div>
          <div class="lli-selection" hidden><h2></h2><p></p><p class="lli-narrative" hidden></p></div>
        </div>
        <div class="lli-guide">
          <span class="lli-hint"></span>
          <label class="lli-domain-picker"><span class="lli-visually-hidden"></span><select></select></label>
          <button type="button" data-lli="overview" hidden><span aria-hidden="true">←</span> <span></span></button>
        </div>
      </div>`;
    this.body = this.element.querySelector(".lli-body")!;
    this.gateway = this.element.querySelector(".lli-gateway")!;
    this.core = this.element.querySelector(".lli-core")!;
    this.picker = this.element.querySelector(".lli-domain-picker select")!;
    this.picker.addEventListener("change", () => this.select(this.picker.value ? this.picker.value as Star : undefined));
    this.core.addEventListener("click", this.activate);
    this.element.querySelector('[data-lli="enter"]')!.addEventListener("click", this.activate);
    this.map = this.element.querySelector(".lli-map")!;
    const canOrbit = () => this.phase === "galaxy" && this.element.dataset.renderer === "webgl";
    this.clearGestures = bindOrbit(this.map, canOrbit, actions.orbit);
    this.map.addEventListener("keydown", event => {
      if (event.target !== this.map || !canOrbit()) return;
      const inputs: Record<string, OrbitInput> = {
        ArrowLeft: { azimuth: -.17 }, ArrowRight: { azimuth: .17 },
        ArrowUp: { elevation: .12 }, ArrowDown: { elevation: -.12 },
        "+": { zoom: -.09 }, "=": { zoom: -.09 }, "-": { zoom: .09 },
      };
      if (event.key === "Home") this.overview(true);
      else if (Object.hasOwn(inputs, event.key)) actions.orbit(inputs[event.key]);
      else return;
      event.preventDefault();
    });
    this.observer = new ResizeObserver(actions.invalidate);
    for (const [a, b] of LINKS) {
      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.dataset.ends = a + " " + b;
      this.map.querySelector("svg")!.append(line);
      this.links.push(line);
    }
    for (const id of [...DOMAINS.map(domain => domain.id), "human"] as const) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.lliStar = id;
      button.innerHTML = '<i aria-hidden="true"></i><span></span>';
      button.addEventListener("click", () => this.select(this.selected === id ? undefined : id));
      this.nodes.set(id, button);
      this.map.append(button);
    }
    this.element.querySelector('[data-lli="return"]')!.addEventListener("click", actions.return);
    this.element.querySelector('[data-lli="overview"]')!.addEventListener("click", () => this.overview(true));
    for (const locale of ["en", "th"] as const) {
      this.element.querySelector(`[data-lli-locale="${locale}"]`)!.addEventListener("click", () => actions.locale(locale));
    }
  }

  setLocale(locale: Locale) {
    this.locale = locale;
    this.element.lang = locale;
    const copy = LLI_COPY[locale];
    this.element.querySelector(".lli-locale")!.setAttribute("aria-label", copy.language);
    this.element.querySelectorAll<HTMLButtonElement>("[data-lli-locale]").forEach(button =>
      button.setAttribute("aria-pressed", String(button.dataset.lliLocale === locale)));
    this.element.querySelector('[data-lli="return"] span:last-child')!.textContent = copy.back;
    this.element.querySelector('[data-lli="overview"] span:last-child')!.textContent = copy.overview;
    this.element.querySelector(".lli-theme")!.textContent = copy.theme;
    this.element.querySelector(".lli-invitation p:first-child")!.textContent = copy.invitation;
    this.element.querySelector(".lli-invitation p:nth-child(2)")!.textContent = copy.breath;
    this.element.querySelector('[data-lli="enter"] span')!.textContent = copy.enter;
    this.core.setAttribute("aria-label", copy.enter);
    this.element.querySelector("#lli-title span")!.textContent = copy.title[0];
    this.element.querySelector("#lli-title em")!.textContent = copy.title[1];
    this.element.querySelector("#lli-map-help")!.textContent = copy.keys;
    this.picker.previousElementSibling!.textContent = copy.domains;
    this.picker.replaceChildren(new Option(copy.domains, ""), ...DOMAINS.map(d => new Option(d[locale][0], d.id)),
      new Option(copy.human, "human"));
    this.updateHint();
    this.map.setAttribute("aria-label", copy.map);
    this.element.querySelector(".lli-definition h2")!.textContent = copy.anchor;
    this.element.querySelector(".lli-definition p")!.textContent = copy.definition;
    for (const domain of DOMAINS) this.nodes.get(domain.id)!.querySelector("span")!.textContent = domain[locale][0];
    this.nodes.get("human")!.querySelector("span")!.textContent = copy.human;
    this.select(this.selected);
  }

  private select(id?: Star) {
    this.selected = id;
    this.picker.value = id ?? "";
    const copy = LLI_COPY[this.locale];
    const domain = DOMAINS.find(d => d.id === id);
    // Reserve the definition's space so a short reading never shifts the constellation.
    this.element.querySelector(".lli-definition")!.setAttribute("aria-hidden", String(!!id));
    const reading = this.element.querySelector<HTMLElement>(".lli-selection")!;
    reading.hidden = !id;
    if (id) {
      const [title, line] = domain ? domain[this.locale] : [copy.human, copy.choice];
      reading.querySelector("h2")!.textContent = title;
      reading.querySelector("p")!.textContent = line;
      const narrative = reading.querySelector<HTMLElement>(".lli-narrative")!;
      narrative.hidden = id !== "human";
      narrative.textContent = copy.narrative;
    }
    this.element.querySelector<HTMLButtonElement>('[data-lli="overview"]')!.hidden = !id && this.element.dataset.renderer !== "webgl";
    this.map.classList.toggle("has-selection", !!id);
    this.nodes.forEach((node, key) => node.setAttribute("aria-pressed", String(key === id)));
    for (const line of this.links) line.classList.toggle("lit", !!id && line.dataset.ends!.split(" ").includes(id));
    if (!this.element.hidden) this.actions.invalidate();
  }

  private updateHint() {
    const copy = LLI_COPY[this.locale];
    const webgl = this.element.dataset.renderer === "webgl";
    this.element.querySelector(".lli-hint")!.textContent = webgl ? copy.orbit : copy.hint;
    this.map.tabIndex = webgl ? 0 : -1;
    this.element.querySelector<HTMLButtonElement>('[data-lli="overview"]')!.hidden = !this.selected && !webgl;
  }

  private readonly activate = () => {
    if (this.phase !== "gateway") return;
    delete this.element.dataset.lliApproach;
    this.setPhase("expanding");
    this.element.querySelector<HTMLButtonElement>('[data-lli="return"]')!.focus({ preventScroll: true });
    if (!this.actions.activate()) this.finishExpansion();
  };

  private setPhase(phase: LliPhase) {
    this.phase = phase;
    this.element.dataset.lliPhase = phase;
    this.body.inert = phase !== "galaxy";
    this.gateway.inert = phase !== "gateway";
    this.gateway.hidden = phase === "galaxy";
    this.element.setAttribute("aria-labelledby", phase === "galaxy" ? "lli-title" : "lli-gateway-title");
  }

  finishExpansion() {
    if (this.phase !== "expanding") return;
    this.setPhase("galaxy");
    // Let style and focusability settle after the immediate Reduced Motion handoff.
    this.focusTimer = setTimeout(() => {
      this.focusTimer = undefined;
      if (this.element.hidden || this.phase !== "galaxy") return;
      const returnButton = this.element.querySelector('[data-lli="return"]');
      if (document.activeElement === returnButton || document.activeElement === document.body) {
        this.body.querySelector("h1")!.focus({ preventScroll: true });
      }
    }, 70);
  }

  overview(force = false): boolean {
    if (this.phase !== "galaxy" || (!force && !this.selected)) return false;
    if (!force && this.selected) {
      const selected = this.nodes.get(this.selected)!;
      if (selected.tabIndex === 0) selected.focus({ preventScroll: true });
      else this.picker.focus({ preventScroll: true });
    } else if (this.element.dataset.renderer !== "webgl") {
      this.body.querySelector("h1")!.focus({ preventScroll: true });
    }
    this.select();
    this.actions.overview();
    return true;
  }

  get frame() {
    const rect = (element: HTMLElement) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    };
    return { map: rect(this.map), source: rect(this.core), selected: this.selected, phase: this.phase };
  }

  project(points?: Projection, manual = false) {
    const renderer = points ? "webgl" : "fallback";
    if (this.element.dataset.renderer !== renderer) {
      this.element.dataset.renderer = renderer;
      if (points) delete this.element.dataset.lliApproach;
      this.updateHint();
      if (!points) this.clearGestures();
    }
    if (this.phase !== "galaxy" && points) return;
    const layout = points ?? restingMap();
    const visible = new Set<Star>();
    const boxes: { x: number; y: number; width: number; height: number }[] = [];
    const mapWidth = manual ? this.map.clientWidth : 0;
    const mapHeight = manual ? this.map.clientHeight : 0;
    const priority = (id: Star) => id === this.selected ? 2 : id === "human" ? 1 : 0;
    const ordered = [...this.nodes].sort(([a], [b]) => priority(b) - priority(a));
    // Read sizes together before updating positions to avoid a layout flush per star.
    const measurements = ordered.map(([id, button]) => ({
      id, button, width: manual ? button.offsetWidth : 0, height: manual ? button.offsetHeight : 0,
    }));
    for (const { id, button, width, height } of measurements) {
      const { x, y } = layout[id];
      button.style.left = x * 100 + "%";
      button.style.top = y * 100 + "%";
      const box = { x: x*mapWidth-width/2, y: y*mapHeight-18, width, height };
      const inside = box.x >= 0 && box.x+width <= mapWidth && box.y >= 0 && box.y+height <= mapHeight;
      const collision = manual && boxes.some(b => box.x < b.x+b.width+3 && box.x+width+3 > b.x && box.y < b.y+b.height+3 && box.y+height+3 > b.y);
      const show = !manual || (inside && !collision);
      if (show) { visible.add(id); if (manual) boxes.push(box); }
      else if (document.activeElement === button) this.picker.focus({ preventScroll: true });
      button.classList.toggle("is-occluded", !show);
      button.tabIndex = show ? 0 : -1;
    }
    LINKS.forEach(([a,b], i) => {
      const line = this.links[i];
      const clipped = [layout[a], layout[b]].some(p => p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1);
      line.classList.toggle("is-occluded", manual && (clipped || (!visible.has(a) && !visible.has(b))));
      line.setAttribute("x1", String(1000*layout[a].x));
      line.setAttribute("y1", String(1000*layout[a].y));
      line.setAttribute("x2", String(1000*layout[b].x));
      line.setAttribute("y2", String(1000*layout[b].y));
    });
  }

  open(approach: boolean) {
    this.setPhase("gateway");
    this.select();
    this.project();
    this.element.hidden = false;
    this.element.toggleAttribute("data-lli-approach", approach);
    this.body.scrollTop = 0;
    this.body.addEventListener("scroll", this.actions.invalidate, { passive: true });
    this.observer.observe(this.map);
    this.observer.observe(this.core);
    this.gateway.querySelector("h1")!.focus({ preventScroll: true });
  }

  close() {
    clearTimeout(this.focusTimer);
    this.focusTimer = undefined;
    this.body.removeEventListener("scroll", this.actions.invalidate);
    this.observer.disconnect();
    this.clearGestures();
    this.element.hidden = true;
    delete this.element.dataset.lliApproach;
    this.select();
  }
}
