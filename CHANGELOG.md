# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Waiting and failure states for `reset_delay: 0`. While waiting for the entity the handle
  holds at the far end with a soft glow and `text_pending` / `icon_pending`. If the entity
  doesn't change within `confirm_timeout` (ms, default 30000), comes back to where it
  started, or goes unavailable, the slider shows `text_failed` / `icon_failed` in the
  `failed_color` where the user left the handle, then glides home. All four texts and icons
  can be set per `states` entry. New `style` keys: `pending_color`, `failed_color`. Also in
  the visual editor.
- `style` keys `icon_color` (the handle icon before confirming) and `fill_color` (the fill
  that follows the handle, separately from the confirmed handle colour). Like every style key
  they can be set per `states` entry, e.g. a dark icon on a coloured handle in one state.
- README: animated GIFs of a lock, a garage door, a failure and an early release, replacing
  the static screenshot and the video link (which doesn't play inside HACS).
  `npm run gifs` re-records them from the current build (`scripts/record-gifs.mjs`).
- README recipes: a lock and a garage door, each one slider that works both ways, with
  waiting and failure texts, in Home Assistant's state colours.
- Classic look: while you slide, the handle blends from its own colour toward the colour it
  will land on (confirmed, or waiting with `reset_delay: 0`), so letting go at the end is no
  colour jump. Its icon switches to dark or white by the colour under it once the handle has
  moved; an `icon_color` you set always wins.

### Changed

- With `reset_delay: 0`, the 30 s cap used to reset the slider silently; it now shows the
  failure state. An entity that comes back to its starting state, or goes unavailable, is
  also reported as a failure instead of a success.

### Fixed

- Confirmed-state text was hard to read in most themes (#22): white on Home Assistant's
  default `#03a9f4` is 2.6:1. When no `confirmed_color` is set, the theme colour is now
  capped at OKLCH lightness 0.55 (a darker theme colour is unchanged; a colour you set is
  used as given), and `glass`, `soft`, `sunrise` and `aurora` get individual fixes. Every
  theme now measures at least 4.6:1, light and dark.

- A slide that started before the slider became disabled (the entity entering a
  `disabled_states` state, or the `disabled` property) could still be finished and run
  its action. The slide is now dropped, and nothing fires while disabled.
- A slider that was confirmed when Home Assistant disconnected the card (switching views,
  edit mode) stayed confirmed forever after reconnecting. It now returns to rest.
- The handle's focus ring stayed on after every touch or click, because pressing the
  handle focuses it. The ring now shows for keyboard use only.
- Tapping the handle flashed the browser's tap highlight on mobile.
- Screen readers were not told when a slide confirmed. The confirmed text is now
  announced once through a polite status region.
- Theme prompt text was hard to read on light dashboards: `glass` used fixed white text
  (1.4:1 on Home Assistant's light theme), and `ios`, `minimal`, `glow`, `tonal`,
  `sunrise`, `outline`, `soft`, `hazard` and `aurora` dimmed it below 4.5:1. Each now
  meets 4.5:1 in light and dark while keeping its relative softness; `glass` follows the
  theme's text colour. `scripts/theme-legibility.mjs` measures it.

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
