import {css} from 'lit'

export const sharedStyles = css`
  :host {
    line-height: 1.6;
    --grampsjs-body-font-family: 'Inter var', 'Gramps Symbols', sans-serif;
    --grampsjs-heading-font-family: 'Inter var', 'Gramps Symbols', sans-serif;
    --grampsjs-mono-font-family: 'Commit Mono', monospace;
    --md-ref-typeface-plain: 'Inter var', 'Gramps Symbols', sans-serif;
    --grampsjs-body-font-size: 17px;
    font-size: var(--grampsjs-body-font-size);
    font-family: var(--grampsjs-body-font-family);
    --grampsjs-body-font-weight: var(--grampsjs-font-weight-body);
    font-weight: var(--grampsjs-body-font-weight);
    --mdc-typography-font-family: var(--grampsjs-body-font-family);
    --md-sys-typescale-headline-small-font: var(--grampsjs-heading-font-family);
    --md-sys-typescale-headline-medium-font: var(
      --grampsjs-heading-font-family
    );
    --md-sys-typescale-headline-large-font: var(--grampsjs-heading-font-family);
    --md-sys-typescale-body-small-font: var(--grampsjs-body-font-family);
    --md-sys-typescale-body-medium-font: var(--grampsjs-body-font-family);
    --md-sys-typescale-body-large-font: var(--grampsjs-body-font-family);
    --md-primary-tab-label-text-weight: var(--grampsjs-font-weight-medium);
    --md-primary-tab-label-text-size: 16px;
    --md-primary-tab-active-indicator-height: 3px;
    --md-divider-thickness: 0px;
    --md-list-item-leading-space: 16px;
    --md-list-item-trailing-space: 16px;
    --mdc-list-side-padding: 16px;
  }

  /* the hover layer follows the corners */
  md-list-item {
    border-radius: 8px;
    --md-list-item-label-text-weight: var(--grampsjs-body-font-weight);
    --md-list-item-label-text-size: 17px;
    --md-list-item-supporting-text-color: var(--grampsjs-text-secondary-color);
    --md-list-item-trailing-supporting-text-color: var(
      --grampsjs-text-secondary-color
    );
    --md-list-item-trailing-supporting-text-size: 0.875rem;
    --md-list-item-trailing-supporting-text-weight: var(
      --grampsjs-font-weight-body
    );
  }

  md-list-item [slot='overline'] {
    font-size: 0.875rem;
    line-height: 1.25rem;
    color: var(--grampsjs-text-secondary-color);
  }

  label {
    display: inline-flex;
    place-items: center;
    gap: 12px;
    font-size: 15px;
    font-weight: var(--grampsjs-font-weight-body);
    color: var(--md-sys-color-on-background);
  }

  h2,
  h3,
  h4 {
    font-weight: var(--grampsjs-font-weight-medium);
    font-family: var(--grampsjs-heading-font-family);
    color: var(--grampsjs-color-shade-40);
  }

  h1 {
    font-weight: var(--grampsjs-font-weight-heading);
    font-family: var(--grampsjs-heading-font-family);
    font-size: 34px;
  }

  h2 {
    font-weight: var(--grampsjs-font-weight-heading);
    font-size: 30px;
    margin-top: 10px;
    margin-bottom: 30px;
  }

  h3 {
    font-weight: var(--grampsjs-font-weight-heading);
    font-size: var(--grampsjs-h3-font-size, 18px);
    margin-top: var(--grampsjs-h3-margin-top, 40px);
    margin-bottom: var(--grampsjs-h3-margin-bottom, 30px);
    margin-inline: var(--grampsjs-block-inset, 0);
  }

  h4 {
    font-size: 16px;
  }

  h4.label {
    font-family: var(--grampsjs-body-font-family);
    font-size: 16px;
  }

  b,
  strong {
    font-weight: var(--grampsjs-font-weight-heading);
  }

  a:link,
  a:visited,
  span.link {
    color: var(--grampsjs-color-link-font);
    text-decoration: none;
  }

  a:hover,
  span.link:hover {
    color: var(--grampsjs-color-link-hover);
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 0.2em;
  }

  .link {
    cursor: pointer;
  }

  .linkicon {
    --md-icon-size: 15px;
    margin-right: 8px;
    position: relative;
    bottom: -1px;
    opacity: 0.7;
  }

  .nopointer {
    pointer-events: none;
  }

  i svg {
    height: 1em;
    top: 0.125em;
    position: relative;
  }

  .md {
    font-weight: var(--grampsjs-font-weight-body);
  }

  /* Tonal buttons and floating action buttons (md-fab variant="primary")
     in the light primary tint */
  md-filled-tonal-button,
  md-filled-tonal-icon-button {
    --md-sys-color-secondary-container: var(--grampsjs-tonal-color);
    --md-sys-color-on-secondary-container: var(--grampsjs-on-tonal-color);
    --md-filled-tonal-button-hover-container-elevation: 0;
    --md-filled-tonal-button-label-text-weight: var(
      --grampsjs-font-weight-medium
    );
  }

  md-fab {
    --md-sys-color-primary-container: var(--grampsjs-tonal-color);
    --md-sys-color-on-primary-container: var(--grampsjs-on-tonal-color);
  }

  hr {
    border: 0;
    height: 1px;
    background: var(--grampsjs-body-font-color-20);
  }

  dt {
    font-size: 14px;
    color: var(--grampsjs-text-secondary-color);
    font-weight: var(--grampsjs-font-weight-body);
    margin-bottom: 0.2em;
  }

  dd {
    margin: 0;
    padding: 0 0 1em 0;
  }

  dl div {
    float: left;
    margin-right: 3rem;
  }

  /* --grampsjs-block-inset indents headings and paragraphs to line up with
     list items, as in the dashboard's panels */
  p {
    margin-top: 1.2em;
    margin-bottom: 1.2em;
    margin-inline: var(--grampsjs-block-inset, 0);
  }

  .avatar.skeleton {
    width: 44px;
    height: 44px;
    border-radius: 22px;
  }

  grampsjs-icon.inline {
    vertical-align: middle;
    padding-right: 0.2em;
    position: relative;
    bottom: auto;
    top: auto;
    color: var(--grampsjs-body-font-color-35);
  }

  grampsjs-icon.male {
    color: var(--color-boy);
  }

  grampsjs-icon.female {
    color: var(--color-girl);
  }

  .event {
    margin-right: 1em;
  }

  .sym {
    color: var(--grampsjs-text-secondary-color);
  }

  .edit {
    color: var(--mdc-theme-secondary);
    --mdc-theme-primary: var(--mdc-theme-secondary);
    --mdc-theme-on-primary: var(--mdc-theme-on-secondary);
    --md-sys-color-primary: var(--md-sys-color-secondary);
    --md-sys-color-on-primary: var(--md-sys-color-on-secondary);
    --md-sys-color-primary-container: var(--md-sys-color-secondary-container);
    --md-sys-color-on-primary-container: var(
      --md-sys-color-on-secondary-container
    );
  }

  h2 .given-name {
    text-decoration: underline var(--grampsjs-body-font-color-60);
    text-underline-offset: 0.15em;
    text-decoration-thickness: 0.1rem;
  }

  span.skeleton {
    display: inline-block;
    background-color: var(--grampsjs-color-skeleton-background);
    background: linear-gradient(
      110deg,
      var(--grampsjs-color-skeleton-base) 8%,
      var(--grampsjs-color-skeleton-shine) 18%,
      var(--grampsjs-color-skeleton-base) 33%
    );
    opacity: 0.8;
    border-radius: 3px;
    background-size: 200% 100%;
    animation: 1.5s shine linear infinite;
  }

  div.skeleton {
    background-color: var(--grampsjs-color-skeleton-background);
    background: linear-gradient(
      110deg,
      var(--grampsjs-color-skeleton-base) 8%,
      var(--grampsjs-color-skeleton-shine) 18%,
      var(--grampsjs-color-skeleton-base) 33%
    );
    opacity: 0.8;
    background-size: 200% 100%;
    animation: 1.5s shine linear infinite;
  }

  /* Free text in a list row, cut to one line with an ellipsis */
  .one-line {
    display: block;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .card {
    padding: 1em 1em;
    border-radius: 16px;
    background-color: var(--grampsjs-color-shade-230);
  }

  .alert {
    background-color: var(--grampsjs-alert-background-color);
    border-left: 4px solid var(--grampsjs-alert-border-color);
    border-radius: 5px;
    padding: 0.8em 1em;
    color: var(--grampsjs-body-font-color);
    margin: 1.5em 0;
  }

  .alert.error {
    background-color: var(--grampsjs-alert-error-background-color);
    border-left-color: var(--grampsjs-alert-error-border-color);
  }

  .alert.warn {
    background-color: var(--grampsjs-alert-warn-background-color);
    border-left-color: var(--grampsjs-alert-warn-border-color);
  }

  .success {
    color: var(--grampsjs-alert-success-font-color);
  }

  .error {
    color: var(--grampsjs-alert-error-font-color);
  }

  .warn {
    color: var(--grampsjs-alert-warn-font-color);
  }

  @keyframes shine {
    to {
      background-position-x: -200%;
    }
  }

  .button-row {
    display: flex;
    align-items: center;
    gap: 0.6em;
  }

  .button-row > grampsjs-task-progress-indicator {
    display: flex;
  }

  grampsjs-task-progress-indicator.button {
    position: relative;
    top: 6px;
    left: 10px;
  }

  grampsjs-task-progress-indicator.button-left {
    position: relative;
    top: 6px;
    right: 10px;
  }

  .monospace {
    font-family: var(--grampsjs-mono-font-family);
    border: 1px solid var(--grampsjs-body-font-color-15);
    border-radius: 5px;
    background-color: var(--grampsjs-body-font-color-5);
    padding: 0.3em;
    font-size: 0.9em;
    color: var(--grampsjs-color-monospace);
  }

  /* Note highlight; the stored color is blended with the background so that
     it stays readable in dark mode */
  .note-highlight {
    background-color: color-mix(
      in srgb,
      var(--note-highlight-color) var(--grampsjs-note-highlight-strength),
      transparent
    );
  }

  md-outlined-text-field.drag-hover {
    --md-outlined-text-field-outline-color: var(--mdc-theme-secondary);
    --md-outlined-text-field-hover-outline-color: var(--mdc-theme-secondary);
    --md-outlined-text-field-hover-outline-width: var(--mdc-theme-secondary);
    --md-outlined-text-field-outline-width: var(--mdc-theme-secondary);
    --md-outlined-text-field-input-text-color: var(
      --grampsjs-body-font-color-50
    );
    --md-outlined-text-field-hover-input-text-color: var(
      --grampsjs-body-font-color-40
    );
  }

  @media (max-width: 768px) {
    :host {
      font-size: 16px;
      --md-list-item-leading-space: 8px;
      --md-list-item-trailing-space: 8px;
      --mdc-list-side-padding: 8px;
    }

    [slot='trailing-supporting-text'] {
      display: none;
    }

    h1 {
      font-size: 24px;
    }

    h2 {
      font-size: 24px;
    }

    h3 {
      font-size: 20px;
    }

    h4 {
      font-size: 18px;
    }
  }

  /* Hover state layer for clickable list items in view mode */
  md-list:not(.activatable):not(.toc-list) md-list-item[type='button'] {
    --md-list-item-hover-state-layer-color: var(--md-sys-color-on-surface);
    --md-list-item-hover-state-layer-opacity: 0.08;
    --md-list-item-pressed-state-layer-color: var(--md-sys-color-on-surface);
    --md-list-item-pressed-state-layer-opacity: 0.12;
  }

  /* Short text in a circle the size of a list avatar, such as the years of
     an anniversary or the initials of a user without a picture */
  .text-avatar {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background-color: var(--grampsjs-tonal-color);
    color: var(--grampsjs-on-tonal-color);
    font-family: var(--grampsjs-heading-font-family);
    font-weight: var(--grampsjs-font-weight-body);
    font-size: 15px;
    user-select: none;
  }

  /* The actions of a dialog are a single row, which long labels, e.g. in
     German, can make wider than the dialog: they go on a second line */
  md-dialog > [slot='actions'] {
    flex-wrap: wrap;
  }
`

/* A leading list icon or thumbnail as a 40px circle */
export const listAvatarStyles = css`
  grampsjs-img[slot='start'],
  grampsjs-icon[slot='start'] {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    overflow: hidden;
    border-radius: 50%;
    flex-shrink: 0;
  }

  /* The 40px above is the circular container. grampsjs-icon draws into its
     content box, so pad it back to a 24px glyph. */
  grampsjs-icon[slot='start'] {
    box-sizing: border-box;
    padding: 8px;
    background-color: var(--grampsjs-color-icon-background);
  }
`

export const personListItemStyles = [
  listAvatarStyles,
  css`
    /* Roomier rows than the Material defaults */
    md-list-item {
      --md-list-item-one-line-container-height: 64px;
      --md-list-item-two-line-container-height: 80px;
      --md-list-item-three-line-container-height: 96px;
      --md-list-item-top-space: 12px;
      --md-list-item-bottom-space: 12px;
    }

    /* Cursor for clickable items in view mode */
    md-list:not(.activatable) md-list-item[type='button'] {
      cursor: pointer;
    }

    span.date-col {
      display: inline-block;
      min-width: 12ch;
      margin-inline-end: 0.5em;
    }
  `,
]

/* Items of a container reordered with DragReorderController, which marks the
   container with the `reorderable` class */
export const reorderableStyles = css`
  .reorderable > * {
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }

  .reorderable > [dragging] {
    position: relative;
    z-index: 1;
    cursor: grabbing;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
  }

  .reorderable > [drag-shift] {
    transition: transform 0.15s ease;
  }
`

/* Drives all six md-icon-button colour tokens from one variable. An inherited
   `color` does not reach the icon, so include these styles and set:

     md-icon-button {
       --grampsjs-icon-button-color: var(--grampsjs-body-font-color-50);
     }

   The variable inherits, so setting it on an ancestor or on a class such as
   `.edit` recolours a subset. Two optional companions:
   `--grampsjs-icon-button-disabled-color` defaults to the enabled colour, and
   `--grampsjs-icon-button-disabled-opacity` should be 1 once the disabled
   colour is itself dimmed. Every fallback is md's own default, so a button that
   sets nothing keeps the standard appearance.

   These styles match by tag name, so they stay opt-in. */
export const iconButtonColorStyles = css`
  md-icon-button {
    --md-icon-button-icon-color: var(
      --grampsjs-icon-button-color,
      var(--md-sys-color-on-surface-variant)
    );
    --md-icon-button-hover-icon-color: var(
      --grampsjs-icon-button-color,
      var(--md-sys-color-on-surface-variant)
    );
    --md-icon-button-focus-icon-color: var(
      --grampsjs-icon-button-color,
      var(--md-sys-color-on-surface-variant)
    );
    --md-icon-button-pressed-icon-color: var(
      --grampsjs-icon-button-color,
      var(--md-sys-color-on-surface-variant)
    );
    --md-icon-button-disabled-icon-color: var(
      --grampsjs-icon-button-disabled-color,
      var(--grampsjs-icon-button-color, var(--md-sys-color-on-surface))
    );
    --md-icon-button-disabled-icon-opacity: var(
      --grampsjs-icon-button-disabled-opacity,
      0.38
    );
  }
`

/* Drives the colour tokens of md-text-button and md-outlined-button (label,
   icon, state layer and outline) from one variable. Include these styles and
   set:

     .danger-button {
       --grampsjs-button-color: var(--grampsjs-alert-error-font-color);
     }

   The variable inherits, so setting it on an ancestor recolours every text
   and outlined button below it. Slotted icons follow the label when they use
   `color="currentColor"`. Disabled buttons keep md's own colours, and every
   fallback is md's default, so a button that sets nothing keeps the standard
   appearance.

   These styles match by tag name, so they stay opt-in. */
export const buttonColorStyles = css`
  md-text-button {
    --md-text-button-label-text-color: var(
      --grampsjs-button-color,
      var(--md-sys-color-primary)
    );
    --md-text-button-hover-label-text-color: var(
      --grampsjs-button-color,
      var(--md-sys-color-primary)
    );
    --md-text-button-focus-label-text-color: var(
      --grampsjs-button-color,
      var(--md-sys-color-primary)
    );
    --md-text-button-pressed-label-text-color: var(
      --grampsjs-button-color,
      var(--md-sys-color-primary)
    );
    --md-text-button-icon-color: var(
      --grampsjs-button-color,
      var(--md-sys-color-primary)
    );
    --md-text-button-hover-icon-color: var(
      --grampsjs-button-color,
      var(--md-sys-color-primary)
    );
    --md-text-button-focus-icon-color: var(
      --grampsjs-button-color,
      var(--md-sys-color-primary)
    );
    --md-text-button-pressed-icon-color: var(
      --grampsjs-button-color,
      var(--md-sys-color-primary)
    );
    --md-text-button-hover-state-layer-color: var(
      --grampsjs-button-color,
      var(--md-sys-color-primary)
    );
    --md-text-button-pressed-state-layer-color: var(
      --grampsjs-button-color,
      var(--md-sys-color-primary)
    );
  }

  md-outlined-button {
    --md-outlined-button-label-text-color: var(
      --grampsjs-button-color,
      var(--md-sys-color-primary)
    );
    --md-outlined-button-hover-label-text-color: var(
      --grampsjs-button-color,
      var(--md-sys-color-primary)
    );
    --md-outlined-button-focus-label-text-color: var(
      --grampsjs-button-color,
      var(--md-sys-color-primary)
    );
    --md-outlined-button-pressed-label-text-color: var(
      --grampsjs-button-color,
      var(--md-sys-color-primary)
    );
    --md-outlined-button-icon-color: var(
      --grampsjs-button-color,
      var(--md-sys-color-primary)
    );
    --md-outlined-button-hover-icon-color: var(
      --grampsjs-button-color,
      var(--md-sys-color-primary)
    );
    --md-outlined-button-focus-icon-color: var(
      --grampsjs-button-color,
      var(--md-sys-color-primary)
    );
    --md-outlined-button-pressed-icon-color: var(
      --grampsjs-button-color,
      var(--md-sys-color-primary)
    );
    --md-outlined-button-hover-state-layer-color: var(
      --grampsjs-button-color,
      var(--md-sys-color-primary)
    );
    --md-outlined-button-pressed-state-layer-color: var(
      --grampsjs-button-color,
      var(--md-sys-color-primary)
    );
    --md-outlined-button-outline-color: var(
      --grampsjs-button-color,
      var(--md-sys-color-outline)
    );
    --md-outlined-button-pressed-outline-color: var(
      --grampsjs-button-color,
      var(--md-sys-color-outline)
    );
  }
`

/* Icon buttons sitting on the app bar inherit its colour, and are 48px so that
   they line up with each other and with the bar's own height; very narrow
   screens set --grampsjs-app-bar-button-size to a smaller size. */
export const appBarIconButtonStyles = [
  iconButtonColorStyles,
  css`
    md-icon-button {
      --grampsjs-icon-button-color: currentColor;
      --md-icon-button-state-layer-width: var(
        --grampsjs-app-bar-button-size,
        48px
      );
      --md-icon-button-state-layer-height: var(
        --grampsjs-app-bar-button-size,
        48px
      );
    }
  `,
]
