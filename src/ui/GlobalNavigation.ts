import type { Locale } from "../story/localeState";

export type GlobalDestination = "home" | "ecosystem";

const COPY = {
  en: { navigation: "Global navigation", home: "Return to Home", ecosystem: "Living Ecosystem" },
  th: { navigation: "การนำทางหลัก", home: "กลับหน้าแรก", ecosystem: "ระบบนิเวศ" },
} as const;

const ICONS = {
  home: '<path d="M3 11 12 3l9 8v9h-6v-6H9v6H3z"/>',
  ecosystem: '<circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="10" ry="6" transform="rotate(-35 12 12)"/><circle cx="20" cy="6" r="1.4" fill="currentColor" stroke="none"/>',
};

/** The visible header owns placement; application navigation owns every exit. */
export function mountGlobalNavigation(before: Element, navigate: (destination: GlobalDestination) => void): HTMLElement {
  const nav = document.createElement("nav");
  nav.className = "global-navigation";
  for (const destination of ["home", "ecosystem"] as const) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.globalNav = destination;
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONS[destination]}</svg>`;
    button.addEventListener("click", () => {
      if (!button.isConnected || button.closest("[hidden], [inert]") || !button.getClientRects().length) return;
      navigate(destination);
    });
    nav.append(button);
  }
  before.before(nav);
  return nav;
}

export function localizeGlobalNavigation(root: ParentNode, locale: Locale): void {
  const copy = COPY[locale];
  root.querySelectorAll<HTMLElement>(".global-navigation").forEach(nav => {
    nav.setAttribute("aria-label", copy.navigation);
    for (const destination of ["home", "ecosystem"] as const) {
      const button = nav.querySelector<HTMLButtonElement>(`[data-global-nav="${destination}"]`)!;
      button.setAttribute("aria-label", copy[destination]);
      button.title = copy[destination];
    }
  });
}
