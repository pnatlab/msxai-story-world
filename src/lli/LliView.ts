import type { Locale } from "../story/localeState";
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

  constructor(private readonly actions: {
    return: () => void;
    locale: (locale: Locale) => void;
    invalidate: () => void;
  }) {
    this.element.className = "lli-destination";
    this.element.hidden = true;
    this.element.setAttribute("aria-labelledby", "lli-title");
    this.element.innerHTML = `
      <header class="lli-header">
        <div class="lli-brand"><svg viewBox="0 0 40 40" aria-hidden="true">
          <ellipse cx="20" cy="20" rx="19" ry="8" transform="rotate(-34 20 20)" fill="none" stroke="currentColor"/>
          <path fill="currentColor" d="M20 2 Q21 19 33 20 Q21 21 20 38 Q19 21 7 20 Q19 19 20 2"/>
        </svg>MSxAI <span>/</span> LLI Story</div>
        <div class="lli-locale" role="group">
          <button type="button" lang="en" data-lli-locale="en" aria-label="English">EN</button>
          <button type="button" lang="th" data-lli-locale="th" aria-label="ภาษาไทย">TH</button>
        </div>
        <button type="button" class="quiet-button" data-lli="return"><span aria-hidden="true">←</span> <span></span></button>
      </header>
      <div class="lli-body">
        <div class="lli-heading">
          <p lang="en">Large Language Intention</p>
          <h1 id="lli-title" tabindex="-1"><span></span> <em></em></h1>
        </div>
        <div class="lli-map" role="group">
          <svg aria-hidden="true" viewBox="0 0 1000 1000" preserveAspectRatio="none"></svg>
        </div>
        <div class="lli-reading" aria-live="polite" aria-atomic="true">
          <div class="lli-definition"><h2></h2><p></p></div>
          <div class="lli-selection" hidden><h2></h2><p></p></div>
        </div>
        <div class="lli-guide">
          <span class="lli-hint"></span>
          <button type="button" data-lli="overview" hidden><span aria-hidden="true">←</span> <span></span></button>
        </div>
      </div>`;
    this.map = this.element.querySelector(".lli-map")!;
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
    this.element.querySelector('[data-lli="overview"]')!.addEventListener("click", () => this.overview());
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
    this.element.querySelector(".lli-hint")!.textContent = copy.hint;
    this.element.querySelector("h1 span")!.textContent = copy.title[0];
    this.element.querySelector("h1 em")!.textContent = copy.title[1];
    this.map.setAttribute("aria-label", copy.map);
    this.element.querySelector(".lli-definition h2")!.textContent = copy.anchor;
    this.element.querySelector(".lli-definition p")!.textContent = copy.definition;
    for (const domain of DOMAINS) this.nodes.get(domain.id)!.querySelector("span")!.textContent = domain[locale][0];
    this.nodes.get("human")!.querySelector("span")!.textContent = copy.human;
    this.select(this.selected);
  }

  private select(id?: Star) {
    this.selected = id;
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
    }
    this.element.querySelector<HTMLElement>(".lli-hint")!.hidden = !!id;
    this.element.querySelector<HTMLButtonElement>('[data-lli="overview"]')!.hidden = !id;
    this.map.classList.toggle("has-selection", !!id);
    this.nodes.forEach((node, key) => node.setAttribute("aria-pressed", String(key === id)));
    for (const line of this.links) line.classList.toggle("lit", !!id && line.dataset.ends!.split(" ").includes(id));
    if (!this.element.hidden) this.actions.invalidate();
  }

  overview(): boolean {
    if (!this.selected) return false;
    this.nodes.get(this.selected)!.focus({ preventScroll: true });
    this.select();
    return true;
  }

  get frame() {
    const { x, y, width, height } = this.map.getBoundingClientRect();
    return { map: { x, y, width, height }, selected: this.selected };
  }

  project(points?: Projection) {
    const renderer = points ? "webgl" : "fallback";
    if (this.element.dataset.renderer !== renderer) this.element.dataset.renderer = renderer;
    const layout = points ?? restingMap();
    this.nodes.forEach((button, id) => {
      button.style.left = layout[id].x * 100 + "%";
      button.style.top = layout[id].y * 100 + "%";
    });
    LINKS.forEach(([a,b], i) => {
      const line = this.links[i];
      line.setAttribute("x1", String(1000*layout[a].x));
      line.setAttribute("y1", String(1000*layout[a].y));
      line.setAttribute("x2", String(1000*layout[b].x));
      line.setAttribute("y2", String(1000*layout[b].y));
    });
  }

  open() {
    this.select();
    this.project();
    this.element.hidden = false;
    const body = this.element.querySelector<HTMLElement>(".lli-body")!;
    body.scrollTop = 0;
    body.addEventListener("scroll", this.actions.invalidate, { passive: true });
    this.observer.observe(this.map);
    this.element.querySelector("h1")!.focus({ preventScroll: true });
  }

  close() {
    this.element.querySelector(".lli-body")!.removeEventListener("scroll", this.actions.invalidate);
    this.observer.disconnect();
    this.element.hidden = true;
    this.select();
  }
}
