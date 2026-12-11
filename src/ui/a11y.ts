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

/** Champs où le focus ne signifie pas une saisie : les redessiner ne fait rien perdre. */
const NON_TEXT_INPUTS = new Set(["button", "checkbox", "radio", "submit", "reset", "range", "color", "file", "image"]);

/**
 * Une saisie est en cours dans `container` : champ de texte, liste déroulante ou zone éditable
 * sous le focus. Un bouton, un lien ou une puce sous le focus ne compte pas : sur mobile, ils le
 * gardent après un toucher, et Obsidian le leur rend à la fermeture d'une fenêtre de choix. Les
 * compter laisserait le panneau ou les bandeaux figés jusqu'au prochain changement de focus.
 */
export function editingWithin(container: HTMLElement | null | undefined): boolean {
  const a = document.activeElement as HTMLElement | null;
  if (!a || !container || !container.contains(a)) return false;
  if (a.isContentEditable || a.getAttribute("contenteditable") === "true") return true;
  if (a.tagName === "TEXTAREA" || a.tagName === "SELECT") return true;
  if (a.tagName === "INPUT") return !NON_TEXT_INPUTS.has(((a as HTMLInputElement).type || "text").toLowerCase());
  return false;
}

/**
 * Retient le contrôle sous le focus dans `container` avant qu'il soit redessiné ; la fonction
 * renvoyée remet le focus sur son équivalent (même balise et même nom accessible, ou même texte).
 */
export function rememberFocus(container: HTMLElement): () => void {
  const a = document.activeElement as HTMLElement | null;
  if (!a || !container.contains(a) || a === container) return () => {};
  const tag = a.tagName;
  const label = a.getAttribute("aria-label");
  const text = a.textContent;
  return () => {
    const match = [...container.querySelectorAll<HTMLElement>(tag)].find((el) => (label ? el.getAttribute("aria-label") === label : el.textContent === text));
    match?.focus({ preventScroll: true });
  };
}
