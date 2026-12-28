# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [2.3.0] – 2026-12-28

With `reset_delay: 0`, a slider now tells you when the device did not respond, instead of
resetting without a word. Existing sliders with `reset_delay: 0` get this without any config
change; see **Changed**. Most of this release is by @luis-godinez.

### Added

- Waiting and failure states for `reset_delay: 0` (PR #26 by @luis-godinez):
  - While waiting for the entity, the handle holds at the far end with a soft glow and shows
    `text_pending` / `icon_pending`.
  - If the action did not take, the slider shows `text_failed` / `icon_failed` in the
    `failed_color`, then the handle glides home. With `haptic: true` it also fires Home
    Assistant's `failure` haptic.
  - `confirm_timeout` sets how long to wait, in ms (default 30000).
  - The texts and icons can be set per `states` entry, `pending_color` and `failed_color` are
    new `style` keys, and all of it is in the visual editor.
- `style` keys `icon_color` (the handle icon before confirming) and `fill_color` (the fill that
  follows the handle, separately from the confirmed handle color). Both can be set per `states`
  entry (PR #26 by @luis-godinez).
- README recipes for a lock and a garage door, each one slider that works both ways, and GIFs
  in place of the screenshot and the video, which did not play inside HACS (PR #28 by
  @luis-godinez).

### Changed

- With `reset_delay: 0`, the slider used to reset silently after 30 s. It now shows the failure
  state if the entity:
  - did not respond in time, or is still `jammed` at the timeout,
  - came back to the state it started in, or
  - went `unavailable` while waiting.

  An entity that is still moving at the timeout, such as a door that is still `opening`, resets
  silently as before. For a momentary switch that turns itself back off, use a `reset_delay`
  above 0.

### Fixed

- A slide that started before the slider became disabled could still be finished and run its
  action, for example unlocking a lock that had just jammed. The slide is now dropped, and
  nothing fires while disabled (PR #23 by @luis-godinez).
- A slider hidden before `reset_delay` ran (for example by the card's `visibility` conditions)
  came back stuck on the confirmed state and could not be used again until the page was
  reloaded. It now returns to rest when it leaves the page, also when hidden mid-slide (#30).
- The handle's focus ring stayed on after every touch or click. It now shows for keyboard use
  only (PR #24 by @luis-godinez).
- Tapping the handle flashed the browser's tap highlight on mobile (PR #24 by @luis-godinez).
- Screen readers were not told when a slide confirmed. The confirmed text is now announced once
  (PR #24 by @luis-godinez).
- The prompt text of most built-in themes was hard to read, above all on light dashboards, where
  `glass` was invisible. It now has a contrast of at least 4.5:1 on Home Assistant's default light
  and dark themes (PR #25 by @luis-godinez).
- `ios`, `glow`, `tonal`, `outline`, `arrows` and `glass` ignored `confirmed_text_color` and the
  Home Assistant theme's `--text-primary-color` for the confirmed text. `glass` also has a softer
  highlight once confirmed, so the text on it is easier to read (#31).

## [2.2.0] – 2026-11-15

### Added

- `style` inside a `states` entry, merged over the slider's own `style`, so the track or
  confirmed color can follow the entity's state (#21).
- `show_header: false` hides the icon / name / label row above a slider, including the name and
  icon it takes from `entity` (#21). Also a toggle in the visual editor.

## [2.1.0] – 2026-11-14

### Added

- `states`: per-entity-state text, icons, `direction` and `confirm_action`, so one slider can
  open a garage door when it is closed and close it when it is open (#21, #12). States the map
  does not list disable the slider and show the entity's state. A slide in progress is dropped
  if the entity changes state.
- `theme` (card or slider): twelve built-in looks, `ios`, `minimal`, `glow`, `glass`, `tonal`,
  `sunrise`, `outline`, `soft`, `arrows`, `mono`, `hazard`, `aurora` (from PR #20 by
  @dbuezas, without its snap feature).
- The demo page is published to GitHub Pages on every push to `main`
  ([live demo](https://itsbrianburton.github.io/slide-confirm/demo/)).

### Changed

- Where the browser supports it, the handle is positioned with the CSS `translate` property
  instead of `transform`, so a `scale` from a theme or card_mod no longer shifts it. Older
  WebViews keep `transform`.

## [2.0.0] – 2026-11-07

A full rewrite. v1 configs keep working; see
[docs/migration-v1-to-v2.md](docs/migration-v1-to-v2.md).

### Added

- Visual editor built on Home Assistant's `ha-form`, with HA's action picker, per-slider
  panels, add / remove / reorder, and an **Upgrade** button for v1 configs.
- `direction: ltr | rtl` at card and slider level.
- `style:` block for colors and sizes, mapped onto `--slide-confirm-*` CSS custom properties,
  plus CSS shadow parts for card_mod (#7, #5, #10).
- `entity`: default name and icon from the entity (#4).
- `disabled_states`: grey out the slider while the entity is in a given state (#12).
- `reset_delay`, with `0` holding the confirmed state until the entity changes (#13).
- `haptic: true` fires Home Assistant's haptic feedback (PR #19 by @dbuezas).
- A fill that follows the handle while dragging (PR #18 by @dbuezas).
- Keyboard operation and ARIA slider semantics.
- `confirm_action` accepts every Home Assistant action (`perform-action`, `toggle`,
  `more-info`, `navigate`, `url`, `assist`, `fire-dom-event`, `none`) and `floor_id` /
  `label_id` targets.
- `getGridOptions()` for sections dashboards (#3).
- Test suite: Vitest unit tests plus component tests in Chromium; GitHub Actions CI.
- Standalone demo page (`npm run demo`).

### Changed

- All options are `snake_case`: `text_unconfirmed`, `text_confirmed`, `icon_unconfirmed`,
  `icon_confirmed`. The camelCase names are still read and logged as deprecated.
- `confirm_action` uses HA's action shape (`action: perform-action`, `perform_action:`).
  `call-service` / `service:` are still read.
- Actions are executed by Home Assistant via the `hass-action` event, not by the card.
- Only `confirm_action` is required per slider; texts and icons have defaults.
- Confirmation triggers within 2 px of the end instead of requiring the exact last pixel.
- Build moved from Parcel to Vite; Lit 2 → 3; strict TypeScript.

### Fixed

- Handle rendered transparent on Home Assistant 2026 themes because the `--switch-*` variables
  were removed (PR #17 by @dbuezas; v2 uses its own properties with theme fallbacks).
- Multiple sliders nested inside each other due to self-closing custom element tags
  (PR #16 by @Mofeywalker spotted the related attribute-vs-property binding).
- Interrupted touches (`pointercancel`) left the handle stuck mid-track.
- Drag handlers fired twice on touch devices.
- `getConfigElement()` pointed at an element that did not exist; `getStubConfig()` returned
  unused keys.

### Removed

- Dependency on `custom-card-helpers`.
- The `<slide-confirm>` element (now `<slide-confirm-slider>`) and its `call-action` event
  (now `slide-confirmed`).

## [1.0.1] – 2026-03-23

- Service `data` and `device_id` / `area_id` targets (PR #9 by @the-AjK).
- README improvements.

## [1.0.0] – 2024-04-18

- Initial release.
