// The Material form controls call attachInternals() in their constructor,
// which happy-dom does not implement.
if (!HTMLElement.prototype.attachInternals) {
  HTMLElement.prototype.attachInternals = function attachInternals() {
    return {setFormValue() {}, setValidity() {}}
  }
}

// Graphviz measures label text with a Canvas 2D context, which happy-dom
// does not implement. The relationship layout has no text in its labels.
function getContext() {
  return {font: '10px sans-serif', measureText: () => ({width: 0})}
}
HTMLCanvasElement.prototype.getContext = getContext
if (globalThis.OffscreenCanvas) {
  OffscreenCanvas.prototype.getContext = getContext
}

// Browsers tag custom elements as [object HTMLElement]; happy-dom uses the
// class name, so tippy.js mistakes a custom element target for a selector.
Object.defineProperty(HTMLElement.prototype, Symbol.toStringTag, {
  configurable: true,
  get() {
    return customElements.getName(this.constructor)
      ? 'HTMLElement'
      : this.constructor.name
  },
})
