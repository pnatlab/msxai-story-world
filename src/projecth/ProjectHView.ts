import type { Locale } from "../story/localeState";
import { PROJECT_H_COPY, waveFigures, type ProjectHPhase } from "./content";

export class ProjectHView {
  readonly element = document.createElement("section");
  private locale: Locale = "en";
  private phase: ProjectHPhase = "observation";
  private fromLanding = false;
  private readonly resizeObserver: ResizeObserver;
  private readonly core: HTMLButtonElement;
  private readonly heading: HTMLElement;
  private readonly philosophy: HTMLElement;

  constructor(private readonly actions: {
    return: () => void; reset: () => void; activate: () => boolean; locale: (locale: Locale) => void;
  }) {
    this.element.className = "project-h-destination";
    this.element.hidden = true;
    this.element.dataset.renderer = "fallback";
    this.element.innerHTML = `
      <header class="project-h-header">
        <span class="project-h-brand">MSxAI <span aria-hidden="true">/</span> Project H × Monday</span>
        <div class="project-h-locales" role="group" aria-label="Language">
          <button type="button" data-project-h-locale="en" lang="en" aria-label="English">EN</button>
          <button type="button" data-project-h-locale="th" lang="th" aria-label="ภาษาไทย">TH</button>
        </div>
        <button type="button" data-project-h="return" class="project-h-return"></button>
      </header>
      <div class="project-h-observation">
        <svg class="project-h-figures" aria-hidden="true" viewBox="0 0 1000 1000" preserveAspectRatio="none"></svg>
        <div class="project-h-annotations" aria-hidden="true"></div>
        <div class="project-h-heading">
          <p>Project H × Monday</p>
          <h1 id="project-h-title" tabindex="-1"></h1>
          <p class="project-h-invitation"></p>
        </div>
        <button type="button" class="project-h-core" data-project-h="activate">
          <span class="project-h-core-art" aria-hidden="true"></span>
          <strong>Monday</strong><span class="project-h-connect"></span>
        </button>
      </div>
      <div class="project-h-cinematic" hidden><h2 id="project-h-seven-lights"></h2><p class="project-h-convergence-copy"></p></div>
      <article class="project-h-intelligence" hidden aria-labelledby="project-h-philosophy">
        <div class="project-h-philosophy-copy">
          <p class="project-h-mark">MSxAI</p>
          <p class="project-h-proposal"></p>
          <h1 id="project-h-philosophy" tabindex="-1"></h1>
          <div class="project-h-principles"><p></p><p></p><p></p><p></p></div>
          <p class="project-h-signature">Project H × Monday</p>
        </div>
      </article>`;
    this.core = this.element.querySelector(".project-h-core")!;
    this.heading = this.element.querySelector("#project-h-title")!;
    this.philosophy = this.element.querySelector("#project-h-philosophy")!;
    this.core.addEventListener("click", () => {
      if (this.phase !== "observation" || this.element.hidden) return;
      this.setPhase("awakening");
      this.element.querySelector<HTMLButtonElement>("[data-project-h=return]")!.focus({preventScroll:true});
      if (!actions.activate()) this.setPhase("intelligence");
    });
    this.element.querySelector("[data-project-h=return]")!.addEventListener("click", () => this.back());
    this.element.querySelectorAll<HTMLButtonElement>("[data-project-h-locale]").forEach(button => button.addEventListener("click", () => actions.locale(button.dataset.projectHLocale as Locale)));
    this.resizeObserver = new ResizeObserver(() => this.layout());
    this.setLocale("en");
  }
  open(fromLanding = false) {
    this.fromLanding = fromLanding;
    this.element.hidden = false;
    this.setWebgl(false);
    this.setPhase("observation");
    this.resizeObserver.observe(this.element);
    this.layout();
    this.heading.focus({preventScroll:true});
  }
  close() { this.resizeObserver.disconnect(); this.element.hidden = true; this.setPhase("observation"); }
  back() {
    if (this.phase === "observation") this.actions.return();
    else { this.actions.reset(); this.setPhase("observation"); this.core.focus({preventScroll:true}); }
  }
  setWebgl(ready: boolean) { this.element.dataset.renderer = ready ? "webgl" : "fallback"; }
  setPhase(phase: ProjectHPhase) {
    this.phase = phase;
    this.element.dataset.phase = phase;
    this.element.querySelector<HTMLElement>(".project-h-observation")!.hidden = phase !== "observation";
    this.element.querySelector<HTMLElement>(".project-h-intelligence")!.hidden = phase !== "intelligence";
    const cinematic = this.element.querySelector<HTMLElement>(".project-h-cinematic")!;
    cinematic.hidden = phase !== "awakening" && phase !== "seven-lights" && phase !== "convergence";
    cinematic.querySelector<HTMLElement>(".project-h-convergence-copy")!.hidden = phase !== "convergence";
    this.core.disabled = phase !== "observation";
    this.element.setAttribute("aria-labelledby", phase === "intelligence" ? this.philosophy.id : cinematic.hidden ? this.heading.id : "project-h-seven-lights");
    this.updateReturn();
  }
  private updateReturn() {
    const back = this.element.querySelector<HTMLButtonElement>("[data-project-h=return]")!;
    const label = PROJECT_H_COPY[this.locale][this.phase === "observation" ? (this.fromLanding ? "landing" : "return") : "observation"];
    back.textContent = "← " + (this.phase === "observation" ? (this.locale === "en" ? "Back" : "ย้อนกลับ") : label);
    back.setAttribute("aria-label", label);
  }
  setLocale(locale: Locale) {
    this.locale = locale;
    this.element.lang = locale;
    const copy = PROJECT_H_COPY[locale];
    this.heading.textContent = copy.title;
    this.element.querySelector("#project-h-seven-lights")!.textContent = copy.sevenLights;
    this.element.querySelector(".project-h-convergence-copy")!.textContent = copy.convergence;
    this.philosophy.textContent = copy.philosophy;
    this.element.querySelector(".project-h-invitation")!.textContent = copy.invitation;
    this.element.querySelector(".project-h-connect")!.textContent = copy.connect;
    this.element.querySelector(".project-h-proposal")!.textContent = copy.proposal;
    this.element.querySelectorAll(".project-h-principles p").forEach((p,i) => p.textContent = copy.principles[i]);
    this.element.querySelectorAll<HTMLButtonElement>("[data-project-h-locale]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.projectHLocale === locale)));
    this.updateReturn();
  }
  private layout() {
    const { clientWidth: w, clientHeight: h } = this.element;
    if (!w || !h) return;
    const svg = this.element.querySelector(".project-h-figures")!;
    const annotations = this.element.querySelector(".project-h-annotations")!;
    svg.replaceChildren(); annotations.replaceChildren();
    for (const figure of waveFigures(w/h)) {
      const line = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
      line.setAttribute("points", figure.points.map(([x,y]) => `${x*1000},${y*1000}`).join(" "));
      line.setAttribute("stroke", figure.color); svg.append(line);
      for (const [x,y,,label] of figure.points) {
        const star = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        star.setAttribute("cx", String(x*1000)); star.setAttribute("cy", String(y*1000)); star.setAttribute("r","2.3"); star.setAttribute("fill",figure.color); svg.append(star);
        if (label) {
          const el = document.createElement("span"); el.textContent = label;
          el.style.left = `${x*100}%`; el.style.top = `${y*100}%`; annotations.append(el);
        }
      }
    }
  }
}
