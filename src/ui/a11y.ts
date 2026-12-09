/**
 * Rend activable au clavier un élément qui n'est ni un `<button>` ni un lien `<a href>` : il entre
 * dans l'ordre de tabulation, porte un rôle et un nom accessible, et s'active comme un vrai
 * contrôle (Entrée pour un lien ; Entrée et Espace pour un bouton). Le clic et le toucher restent
 * inchangés : la touche déclenche le même `click`.
 */
export function activatable<T extends HTMLElement>(el: T, role: "button" | "link", label?: string): T {
  el.addClass("flat-mind-a11y");
  if (label && !el.getAttribute("aria-label")) el.setAttribute("aria-label", label);
  const native = el.tagName === "BUTTON" || (el.tagName === "A" && el.hasAttribute("href"));
  if (native) return el;
  el.setAttribute("role", role);
  el.tabIndex = 0;
  el.addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.target !== el || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "Enter" || (role === "button" && e.key === " ")) {
      e.preventDefault();
      e.stopPropagation();
      el.click();
    }
  });
  return el;
}
