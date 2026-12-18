import type { Locale } from "../story/localeState";
import uranus from "./uranus.svg";

export const QUIET_BOOT_COPY = {
  en: {
    run: "Run Cognitive OS", lli: "LLI Story", back: "Return", language: "Language",
    tagline: "Designed around human intention.", enter: "Enter Ecosystem",
    principle: "Preserve meaningful human agency with the minimum necessary human burden.",
    concept: "A conceptual experience of a human–AI operating architecture.",
  },
  th: {
    run: "เริ่มต้น Cognitive OS", lli: "เรื่องราว LLI", back: "กลับ", language: "ภาษา",
    tagline: "ออกแบบโดยมีเจตนาของมนุษย์เป็นศูนย์กลาง", enter: "เข้าสู่ระบบนิเวศ",
    principle: "รักษาอำนาจในการกำหนดและตัดสินใจของมนุษย์ในส่วนที่มีความหมาย โดยสร้างภาระให้มนุษย์เท่าที่จำเป็นเท่านั้น",
    concept: "ประสบการณ์เชิงแนวคิดของสถาปัตยกรรมการทำงานร่วมกันระหว่างมนุษย์กับ AI",
  },
} as const;

export const cognitiveMark = `<img src="${uranus}" alt="" width="200" height="236">`;

const DARK_MS = 1400;
const REVEAL_MS = 950;
const HANDOFF_MS = 1550;
const PRINCIPLE_DELAY_MS = 600;
const PRINCIPLE_REVEAL_MS = 3500;
type Phase = "closed" | "boot" | "identity-reveal" | "identity" | "ecosystem-transition";

export class QuietBoot {
  readonly element = document.createElement("section");
  private phase: Phase = "closed";
  private timer?: ReturnType<typeof setTimeout>;
  private principleTimer?: ReturnType<typeof setTimeout>;
  private locale: Locale = "en";
  private readonly principleCopy: HTMLElement;
  private readonly principleVisible: HTMLElement;
  private readonly principleRemaining: HTMLElement;
  private readonly identity: HTMLElement;
  private readonly enter: HTMLButtonElement;
  private readonly back: HTMLButtonElement;

  constructor(private readonly actions: {
    return: () => void;
    locale: (locale: Locale) => void;
    prepare: () => void;
    finish: () => void;
  }) {
    this.element.className = "quiet-boot";
    this.element.hidden = true;
    this.element.setAttribute("aria-label", "MSxAI Cognitive OS — The Quiet Boot");
    this.element.innerHTML = `
      <header class="quiet-boot__header">
        <div class="quiet-boot__language" role="group">
          <button type="button" data-os-locale="en" lang="en" aria-label="English">EN</button>
          <button type="button" data-os-locale="th" lang="th" aria-label="ภาษาไทย">TH</button>
        </div>
        <button type="button" data-os="return"><span aria-hidden="true">←</span> <span></span></button>
      </header>
      <div class="quiet-boot__center">
        <div class="quiet-boot__mark">${cognitiveMark}
          <svg class="quiet-boot__ring-light" viewBox="0 0 200 236" aria-hidden="true">
            <ellipse cx="100" cy="118" rx="25" ry="108" transform="rotate(13 100 118)" pathLength="100"/>
          </svg>
        </div>
        <p class="quiet-boot__boot-word" aria-hidden="true">MSxAI</p>
        <div class="quiet-boot__identity" inert>
          <h1 tabindex="-1" lang="en"><span>MSxAI</span><span>Cognitive OS</span></h1>
          <p data-os-copy="tagline"></p>
          <p class="quiet-boot__principle">
            <span class="quiet-boot__sr-only" data-os-principle-copy></span>
            <span aria-hidden="true"><span data-os-principle-visible></span><span class="quiet-boot__principle-remaining"></span></span>
          </p>
          <button type="button" data-os="enter"><span></span> <span aria-hidden="true">→</span></button>
        </div>
      </div>
      <footer class="quiet-boot__footer" inert>
        <span lang="en">MindfulSystem × AI</span>
        <small data-os-copy="concept"></small>
      </footer>`;
    this.principleCopy = this.element.querySelector("[data-os-principle-copy]")!;
    this.principleVisible = this.element.querySelector("[data-os-principle-visible]")!;
    this.principleRemaining = this.element.querySelector(".quiet-boot__principle-remaining")!;
    this.identity = this.element.querySelector(".quiet-boot__identity")!;
    this.enter = this.element.querySelector('[data-os="enter"]')!;
    this.back = this.element.querySelector('[data-os="return"]')!;
    this.back.addEventListener("click", actions.return);
    this.enter.addEventListener("click", () => {
      if (this.phase !== "identity") return;
      this.cancelPrinciple();
      this.back.focus({ preventScroll: true });
      this.setPhase("ecosystem-transition");
      actions.prepare();
      if (this.reduced) actions.finish();
      else this.schedule(HANDOFF_MS, actions.finish);
    });
    for (const locale of ["en", "th"] as const) {
      this.element.querySelector(`[data-os-locale="${locale}"]`)!.addEventListener("click", () => actions.locale(locale));
    }
  }

  get active() { return this.phase !== "closed"; }
  get transitioning() { return this.phase === "ecosystem-transition"; }
  private reduced = false;

  open(reduced: boolean) {
    if (this.active) return;
    this.reduced = reduced;
    this.resetPrinciple();
    this.element.hidden = false;
    this.back.focus({ preventScroll: true });
    if (reduced) this.ready();
    else {
      this.setPhase("boot");
      this.schedule(DARK_MS, () => {
        this.setPhase("identity-reveal");
        this.schedule(REVEAL_MS, () => this.ready());
      });
    }
  }

  close() {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.cancelPrinciple();
    this.element.hidden = true;
    this.setPhase("closed");
  }

  setReducedMotion(reduced: boolean) {
    this.reduced = reduced;
    if (!reduced || !this.active) return;
    if (this.phase === "identity") {
      this.finishPrinciple();
      return;
    }
    clearTimeout(this.timer);
    this.timer = undefined;
    if (this.transitioning) this.actions.finish();
    else this.ready();
  }

  setLocale(locale: Locale) {
    const changed = this.locale !== locale;
    this.locale = locale;
    const copy = QUIET_BOOT_COPY[locale];
    this.element.lang = locale;
    this.principleCopy.textContent = copy.principle;
    if (changed && (this.phase === "identity" || this.transitioning)) this.finishPrinciple();
    else if (this.phase !== "identity" && !this.transitioning) this.resetPrinciple();
    this.back.querySelector("span:last-child")!.textContent = copy.back;
    this.enter.querySelector("span")!.textContent = copy.enter;
    this.element.querySelector(".quiet-boot__language")!.setAttribute("aria-label", copy.language);
    for (const key of ["tagline", "concept"] as const) this.element.querySelector(`[data-os-copy="${key}"]`)!.textContent = copy[key];
    this.element.querySelectorAll<HTMLButtonElement>("[data-os-locale]").forEach(button =>
      button.setAttribute("aria-pressed", String(button.dataset.osLocale === locale)));
  }

  private ready() {
    this.setPhase("identity");
    this.revealPrinciple();
    if (document.activeElement === this.back) this.identity.querySelector("h1")!.focus({ preventScroll: true });
  }

  private get principleText() {
    const text = QUIET_BOOT_COPY[this.locale].principle;
    // Desktop can honor the editorial line break while mobile uses normal wrapping.
    return this.locale === "en" ? text.replace("agency with", "agency\nwith") : text;
  }

  /** Keep the complete line in normal flow, and expose its full wording to AT once. */
  private resetPrinciple() {
    this.cancelPrinciple();
    this.principleVisible.textContent = "";
    this.principleRemaining.textContent = this.principleText;
    this.element.dataset.principlePhase = "pending";
  }

  private cancelPrinciple() {
    clearTimeout(this.principleTimer);
    this.principleTimer = undefined;
    this.element.dataset.principlePhase = "idle";
  }

  private finishPrinciple() {
    this.cancelPrinciple();
    this.principleVisible.textContent = this.principleText;
    this.principleRemaining.textContent = "";
    this.element.dataset.principlePhase = "complete";
  }

  private revealPrinciple() {
    if (this.reduced || typeof Intl.Segmenter !== "function") {
      this.finishPrinciple();
      return;
    }
    const text = this.principleText;
    const segments = [...new Intl.Segmenter(this.locale, { granularity: "grapheme" }).segment(text)];
    this.element.dataset.principlePhase = "waiting";
    this.principleTimer = setTimeout(() => {
      this.element.dataset.principlePhase = "typing";
      const started = performance.now();
      const tick = () => {
        const progress = Math.min(1, (performance.now() - started) / PRINCIPLE_REVEAL_MS);
        if (progress === 1) {
          this.finishPrinciple();
          return;
        }
        const count = Math.floor(progress * segments.length);
        const end = segments[count].index;
        this.principleVisible.textContent = text.slice(0, end);
        this.principleRemaining.textContent = text.slice(end);
        this.principleTimer = setTimeout(tick, 1000 / 30);
      };
      tick();
    }, PRINCIPLE_DELAY_MS);
  }

  private setPhase(phase: Phase) {
    this.phase = phase;
    this.element.dataset.osPhase = phase;
    this.identity.inert = phase !== "identity";
    this.element.querySelector<HTMLElement>("footer")!.inert = phase !== "identity";
  }

  private schedule(delay: number, action: () => void) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      action();
    }, delay);
  }
}
