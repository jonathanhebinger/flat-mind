/** Helpers DOM ajoutés par Obsidian à HTMLElement, pour les tests sous jsdom. */
type Opts = { cls?: string | string[]; text?: string; attr?: Record<string, string>; value?: string; type?: string };

function apply(el: HTMLElement, o?: Opts | string) {
  if (!o) return el;
  if (typeof o === "string") {
    el.className = o;
    return el;
  }
  if (o.cls) el.className = Array.isArray(o.cls) ? o.cls.join(" ") : o.cls;
  if (o.text !== undefined) el.textContent = o.text;
  if (o.attr) for (const [k, v] of Object.entries(o.attr)) el.setAttribute(k, v);
  if (o.value !== undefined) (el as any).value = o.value;
  if (o.type) el.setAttribute("type", o.type);
  return el;
}

export function installDomHelpers(): void {
  const P = HTMLElement.prototype as any;
  if (P.createDiv) return;
  P.createEl = function (tag: string, o?: Opts | string) {
    const el = apply(document.createElement(tag), o);
    this.appendChild(el);
    return el;
  };
  P.createDiv = function (o?: Opts | string) {
    return this.createEl("div", o);
  };
  P.createSpan = function (o?: Opts | string) {
    return this.createEl("span", o);
  };
  P.empty = function () {
    while (this.firstChild) this.removeChild(this.firstChild);
  };
  P.addClass = function (...c: string[]) {
    this.classList.add(...c);
  };
  P.removeClass = function (...c: string[]) {
    this.classList.remove(...c);
  };
  P.toggleClass = function (c: string, v: boolean) {
    this.classList.toggle(c, v);
  };
  P.hasClass = function (c: string) {
    return this.classList.contains(c);
  };
  P.setText = function (t: string) {
    this.textContent = t;
  };
  P.appendText = function (t: string) {
    this.appendChild(document.createTextNode(t));
  };
  P.setAttr = function (k: string, v: string) {
    this.setAttribute(k, v);
  };
  P.scrollIntoView ??= function () {};
  P.toggle = function (show: boolean) {
    this.style.display = show ? "" : "none";
  };
  (globalThis as any).createDiv = (o?: Opts | string) => apply(document.createElement("div"), o);
}
