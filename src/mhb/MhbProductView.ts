import type { Locale } from "../story/localeState";
import mark from "../assets/product-marks/mhb.png";
import { MHB_APP, MHB_ARTICLE, MHB_COPY, MHB_REPOSITORY } from "./content";

const screens = {
  en: {
    today: new URL("./screens/mhb-preview-en.jpg", import.meta.url).href,
    reflection: new URL("./screens/mhb-reflection-en.jpg", import.meta.url).href,
    overview: new URL("./screens/mhb-overview-en.jpg", import.meta.url).href,
  },
  th: {
    today: new URL("./screens/mhb-preview-th.jpg", import.meta.url).href,
    reflection: new URL("./screens/mhb-reflection-th.jpg", import.meta.url).href,
    overview: new URL("./screens/mhb-overview-th.jpg", import.meta.url).href,
  },
};
type Screen = keyof typeof screens.en;
const external = (url: string, key: string) =>
  `<a href="${url}" target="_blank" rel="noopener noreferrer"><span data-copy="${key}"></span> <span aria-hidden="true">↗</span></a>`;

export class MhbProductView {
  readonly element = document.createElement("article");
  private locale: Locale = "en";
  private screen: Screen = "today";
  private readonly preview: HTMLImageElement;
  private readonly choices: NodeListOf<HTMLButtonElement>;

  constructor(actions: {
    back: () => void;
    locale: (locale: Locale) => void;
    creator: (button: HTMLButtonElement) => void;
  }) {
    this.element.className = "mhb-product";
    this.element.hidden = true;
    this.element.setAttribute("aria-labelledby", "mhb-title");
    this.element.innerHTML = `
      <header class="mhb-header">
        <div class="mhb-shell">
          <button class="mhb-back" type="button"><span aria-hidden="true">←</span> <span data-copy="back"></span></button>
          <div class="mhb-language" role="group">
            <button type="button" lang="en" aria-label="English" data-mhb-locale="en">EN</button>
            <button type="button" lang="th" aria-label="ภาษาไทย" data-mhb-locale="th">TH</button>
          </div>
        </div>
      </header>
      <div class="mhb-shell">
        <section class="mhb-hero">
          <div class="mhb-intro">
            <div class="mhb-brand"><img src="${mark}" width="64" height="64" alt=""><span>MindfulSystem × AI</span></div>
            <h1 id="mhb-title" tabindex="-1" lang="en">Mindful Health<br>Balance</h1>
            <h2 data-copy="tagline"></h2>
            <p data-copy="lead"></p>
            <div class="mhb-actions">
              ${external(MHB_APP, "open")}
              <a href="#mhb-install" data-copy="install"></a>
            </div>
            <p class="mhb-availability" data-copy="availability"></p>
          </div>
          <div class="mhb-explore">
            <div class="mhb-choices" role="group">
              <button type="button" data-screen="today" data-copy="today"></button>
              <button type="button" data-screen="reflection" data-copy="reflection"></button>
              <button type="button" data-screen="overview" data-copy="overview"></button>
            </div>
            <p class="mhb-description" aria-live="polite"></p>
          </div>
          <figure class="mhb-preview">
            <img width="780" height="1688" alt="">
            <figcaption data-copy="sample"></figcaption>
          </figure>
        </section>
        <section class="mhb-section" id="mhb-install" tabindex="-1">
          <div><h2 data-copy="installTitle"></h2><p data-copy="installIntro"></p></div>
          <div class="mhb-instructions">
            <h3>iPhone · Safari</h3><p data-copy="iphone"></p>
            <h3>Android · Chrome</h3><p data-copy="android"></p>
          </div>
        </section>
        <section class="mhb-section">
          <div><h2 data-copy="localTitle"></h2><p data-copy="local"></p></div>
          <div><h3>Log &amp; Excel</h3><p data-copy="excel"></p></div>
        </section>
        <section class="mhb-philosophy">
          <h2 data-copy="philosophy"></h2>
          <p data-copy="explanation"></p>
          <p class="mhb-boundary" data-copy="boundary"></p>
        </section>
        <footer class="mhb-footer">
          <span>MindfulSystem × AI | pnat</span>
          ${external(MHB_ARTICLE, "article")}
          ${external(MHB_REPOSITORY, "source")}
          <button type="button" data-copy="creator"></button>
        </footer>
      </div>`;
    this.preview = this.element.querySelector(".mhb-preview img")!;
    this.choices = this.element.querySelectorAll("[data-screen]");
    this.choices.forEach(button => button.addEventListener("click", () => {
      this.screen = button.dataset.screen as Screen;
      this.updatePreview();
    }));
    this.element.querySelector(".mhb-back")!.addEventListener("click", actions.back);
    this.element.querySelectorAll<HTMLButtonElement>("[data-mhb-locale]").forEach(button =>
      button.addEventListener("click", () => actions.locale(button.dataset.mhbLocale as Locale)));
    this.element.querySelector<HTMLButtonElement>('[data-copy="creator"]')!.addEventListener("click", event =>
      actions.creator(event.currentTarget as HTMLButtonElement));
    this.element.querySelector('a[href="#mhb-install"]')!.addEventListener("click", event => {
      event.preventDefault();
      const install = this.element.querySelector<HTMLElement>("#mhb-install")!;
      install.focus({ preventScroll: true });
      install.scrollIntoView({ block: "start" });
    });
  }

  setLocale(locale: Locale): void {
    this.locale = locale;
    this.element.lang = locale;
    const copy = MHB_COPY[locale];
    this.element.querySelectorAll<HTMLElement>("[data-copy]").forEach(element => {
      const key = element.dataset.copy as Exclude<keyof typeof copy, "descriptions">;
      element.textContent = copy[key];
    });
    this.element.querySelector(".mhb-choices")!.setAttribute("aria-label", copy.previews);
    this.element.querySelector(".mhb-language")!.setAttribute("aria-label", locale === "en" ? "Language" : "ภาษา");
    this.element.querySelectorAll<HTMLButtonElement>("[data-mhb-locale]").forEach(button =>
      button.setAttribute("aria-pressed", String(button.dataset.mhbLocale === locale)));
    if (!this.element.hidden) this.updatePreview();
  }

  private updatePreview(): void {
    const copy = MHB_COPY[this.locale];
    this.choices.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.screen === this.screen)));
    this.element.querySelector(".mhb-description")!.textContent = copy.descriptions[this.screen];
    this.preview.alt = `${copy[this.screen]} · ${copy.sample}`;
    this.preview.src = screens[this.locale][this.screen];
  }

  open(): void {
    this.screen = "today";
    this.element.hidden = false;
    this.element.scrollTop = 0;
    this.updatePreview();
    this.element.querySelector("h1")!.focus({ preventScroll: true });
  }

  close(): void {
    this.element.hidden = true;
    this.preview.removeAttribute("src");
  }
}
