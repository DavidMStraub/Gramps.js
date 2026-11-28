/*
Gramps Web plugin SDK. Plugins bundle this and their own Lit.

GrampsjsPluginMixin gives an element the `appState` property, which the host
sets, and the `_()` and `_p()` translation helpers. A plugin's own
translations go in a static `translations` getter, keyed by language code;
strings without one fall back to the app's strings, then to the key itself.
*/

// Matches contextKey() in the app's strings.js
const contextKey = (context, message) => `${context}\u0004${message}`

export const GrampsjsPluginMixin = superClass =>
  class extends superClass {
    static get properties() {
      return {
        appState: {type: Object},
      }
    }

    constructor() {
      super()
      this.appState = {}
    }

    // md-select works out the text of its selected option only when the
    // selection changes, so after new strings are rendered into the options,
    // the selects of this component are told to read it again.
    update(changed) {
      const stringsChanged =
        changed.has('appState') &&
        changed.get('appState')?.i18n?.strings !== this.appState?.i18n?.strings
      super.update(changed)
      if (stringsChanged) {
        this.renderRoot
          ?.querySelectorAll?.('md-filled-select, md-outlined-select')
          .forEach(select => select.updateValueAndDisplayText?.())
      }
    }

    _translate(s) {
      const {lang, strings = {}} = this.appState?.i18n ?? {}
      const own = this.constructor.translations?.[lang] ?? {}
      if (s in own) {
        return own[s]
      }
      if (s in strings) {
        return strings[s]
      }
      return undefined
    }

    _(s, ...args) {
      if (s === undefined) {
        return ''
      }
      let t = (this._translate(s) ?? s).replace('_', '')
      for (let i = 0; i <= args.length; i += 1) {
        t = t.replace('%s', args[i])
      }
      return t
    }

    _p(context, s, ...args) {
      const key = contextKey(context, s)
      if (this._translate(key) !== undefined) {
        return this._(key, ...args)
      }
      return this._(s, ...args)
    }
  }

// Fires an event that crosses shadow roots, e.g. `nav` with {path} to go to
// another page of the app
export function fireEvent(target, name, detail) {
  target.dispatchEvent(
    new CustomEvent(name, {bubbles: true, composed: true, detail})
  )
}
