# Slide to Confirm

A custom card for [Home Assistant](https://www.home-assistant.io) that prevents accidental
actions. Instead of tapping a button, you drag a handle all the way across the card. Nothing
happens until the handle reaches the far end.

Use case: a button that unlocks your front door is one mis-tap away from a door standing open
while you are out. A slide across the full width of your phone is hard to do by accident.

> **v2** is a full rewrite: snake_case options, a visual editor, left-to-right or right-to-left
> sliding, a `style:` block for colors and sizes, entity awareness, keyboard access and a test
> suite. v1 configs keep working unchanged. See [Migrating from v1](#migrating-from-v1).

## Demo

**[Try it in your browser](https://itsbrianburton.github.io/slide-confirm/demo/)**, no Home
Assistant needed. The demo runs the real card against a simulated lock and garage door, and
shows each action the card would send. It includes the [themes](#themes), the
[one-slider garage door](#states), dark mode, and right-to-left sliders.

To run it locally from a clone: `npm install`, then `npm run demo`.

## In action

One slider that unlocks and locks. It waits for the lock to report back before resting on the
other side ([recipe](#lock-one-slider-that-unlocks-and-locks)):

![A lock slider: slide to unlock, "Unlocking…", then slide back to lock](https://github.com/itsbrianburton/slide-confirm/raw/main/img/lock.gif)

A garage door on a dark dashboard, waiting while the door moves
([recipe](#garage-door-one-slider-that-opens-and-closes)):

![A garage door slider opening and closing on a dark theme](https://github.com/itsbrianburton/slide-confirm/raw/main/img/garage.gif)

When the lock doesn't answer, the slider says so where you left the handle, then goes back
([waiting and failure](#waiting-and-failure)):

![A lock that doesn't respond: the handle turns red at the end, then glides back](https://github.com/itsbrianburton/slide-confirm/raw/main/img/failure.gif)

Let go before the end and nothing happens:

![Releasing the handle half way: it springs back](https://github.com/itsbrianburton/slide-confirm/raw/main/img/release-early.gif)

## Installation

Requires Home Assistant 2024.8 or newer.

### HACS (recommended)

1. In HACS, open **Frontend**, then the three-dot menu, then **Custom repositories**.
2. Add `https://github.com/itsbrianburton/slide-confirm` as a **Dashboard** repository.
3. Install **Slide to Confirm** and reload the page when prompted.

### Manual

1. Download `slide-confirm.js` from the latest
   [release](https://github.com/itsbrianburton/slide-confirm/releases).
2. Copy it to `config/www/slide-confirm.js`.
3. Add a dashboard resource: **Settings → Dashboards → ⋮ → Resources → Add resource**, URL
   `/local/slide-confirm.js`, type **JavaScript module**.

## Quick start

Edit a dashboard, click **Add card**, and pick **Slide to Confirm**. The visual editor covers
every option. The same card in YAML:

```yaml
type: custom:slide-confirm-card
sliders:
  - name: Front Door
    icon: mdi:door
    text_unconfirmed: Slide to Unlock
    text_confirmed: Door Unlocked!
    icon_unconfirmed: mdi:lock
    icon_confirmed: mdi:lock-open
    confirm_action:
      action: perform-action
      perform_action: lock.unlock
      target:
        entity_id: lock.front_door
```

## Configuration

### Card options

| Option      | Type                          | Default | Description                                           |
| ----------- | ----------------------------- | ------- | ----------------------------------------------------- |
| `type`      | string                        |         | `custom:slide-confirm-card`                           |
| `header`    | string                        |         | Card title                                            |
| `direction` | `ltr` \| `rtl`                | `ltr`   | Default slide direction for all sliders               |
| `theme`     | [theme](#themes)              |         | Default theme for all sliders                         |
| `style`     | [style object](#style-object) |         | Style defaults for all sliders                        |
| `sliders`   | list                          |         | **Required.** One or more [sliders](#slider-options). |

### Slider options

| Option             | Type                          | Default                                            | Description                                                                                                               |
| ------------------ | ----------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `confirm_action`   | [action](#confirm_action)     |                                                    | **Required** (unless every [`states`](#states) entry has one). What happens after a successful slide.                     |
| `name`             | string                        | entity friendly name                               | Text above the slider                                                                                                     |
| `icon`             | string                        | entity icon                                        | Icon before the name, e.g. `mdi:door`                                                                                     |
| `label`            | string                        |                                                    | Secondary text next to the name                                                                                           |
| `show_header`      | boolean                       | `true`                                             | `false` hides the icon, name and label row above the track                                                                |
| `entity`           | string                        |                                                    | Supplies the default name and icon and enables `disabled_states` and `reset_delay: 0`                                     |
| `text_unconfirmed` | string                        | `Slide to confirm`                                 | Text on the track before confirming                                                                                       |
| `text_confirmed`   | string                        | `Confirmed`                                        | Text on the track after confirming                                                                                        |
| `icon_unconfirmed` | string                        | `mdi:chevron-right` (`mdi:chevron-left` for `rtl`) | Icon on the handle                                                                                                        |
| `icon_confirmed`   | string                        | `mdi:check`                                        | Icon on the handle after confirming                                                                                       |
| `direction`        | `ltr` \| `rtl`                | card `direction`                                   | `rtl` puts the handle on the right and requires a right-to-left slide                                                     |
| `reset_delay`      | integer (ms)                  | `1500`                                             | How long the confirmed state is shown. `0` waits for the entity instead; see [Waiting and failure](#waiting-and-failure). |
| `text_pending`     | string                        | `text_confirmed`                                   | With `reset_delay: 0`: text while waiting for the entity                                                                  |
| `icon_pending`     | string                        | `icon_confirmed`                                   | With `reset_delay: 0`: handle icon while waiting                                                                          |
| `text_failed`      | string                        | `Failed`                                           | With `reset_delay: 0`: text when the entity did not change                                                                |
| `icon_failed`      | string                        | `mdi:alert-circle`                                 | With `reset_delay: 0`: handle icon when the entity did not change                                                         |
| `confirm_timeout`  | integer (ms)                  | `30000`                                            | With `reset_delay: 0`: how long to wait for the entity before showing a failure                                           |
| `haptic`           | boolean                       | `false`                                            | Vibrate the device on a successful slide (companion app, or browsers with **Vibrate** enabled in the user profile)        |
| `disabled_states`  | string or list                |                                                    | Grey out and disable the slider while `entity` is in one of these states                                                  |
| `states`           | map                           |                                                    | Per-state text, icons, direction, action and style, so one slider can work both ways. See [`states`](#states)             |
| `theme`            | [theme](#themes)              | card `theme`                                       | One of the built-in looks                                                                                                 |
| `style`            | [style object](#style-object) |                                                    | Style overrides for this slider                                                                                           |

### `confirm_action`

The same action object Home Assistant uses for `tap_action` everywhere else, so you can copy
examples from the HA docs and edit it with HA's action picker:

```yaml
confirm_action:
  action: perform-action
  perform_action: cover.set_cover_position
  target:
    entity_id: cover.garage
  data:
    position: 10
```

Supported actions: `perform-action`, `toggle`, `more-info`, `navigate`, `url`, `assist`,
`fire-dom-event`, `none`. `toggle` and `more-info` act on the slider's `entity`. The card hands
the action to Home Assistant to run, so HA's own target handling, error toasts and
confirmation dialogs apply.

The v1 shape (`action: call-service` with `service:`) and the Developer Tools shape
(`action: lock.unlock` with `target:`) are still accepted.

### `states`

One slider that changes with its entity: a garage door slider that opens when the door is
closed and closes when it is open. Each key is an entity state; its value can set
`direction`, `text_unconfirmed`, `text_confirmed`, `icon_unconfirmed`, `icon_confirmed`,
`text_pending`, `icon_pending`, `text_failed`, `icon_failed`, `confirm_action` and `style`. Anything an entry leaves out comes from the slider's own options;
an entry's `style` is merged over the slider's. Needs `entity`.

```yaml
type: custom:slide-confirm-card
sliders:
  - entity: cover.garage
    reset_delay: 0
    states:
      closed:
        text_unconfirmed: Slide to open
        text_confirmed: Opening…
        icon_unconfirmed: mdi:garage
        confirm_action:
          action: perform-action
          perform_action: cover.open_cover
          target: { entity_id: cover.garage }
      open:
        direction: rtl
        text_unconfirmed: Slide to close
        text_confirmed: Closing…
        icon_unconfirmed: mdi:garage-open
        style:
          track_color: var(--warning-color)
        confirm_action:
          action: perform-action
          perform_action: cover.close_cover
          target: { entity_id: cover.garage }
```

When the door is closed the handle rests on the left and you slide right to open. When it is
open the handle rests on the right and you slide left to close. Every action still needs a
full slide.

- **States the map does not list** (`opening`, `closing`, `unavailable`, `unknown`) disable
  the slider, and the track shows the state as Home Assistant displays it. Add an entry for a
  state if you want the slider usable in it.
- **Use the explicit service for each state** (`cover.open_cover` / `cover.close_cover`, not
  `cover.toggle`). If Home Assistant's state is ever out of date, the worst case is a command
  the door is already in, never the opposite one.
- **If the entity changes state mid-slide**, the slide is dropped: the handle returns to rest
  and nothing runs, even if you finish the gesture.
- **With `reset_delay: 0`** the slider waits while the door moves and clears once it reaches a
  listed state, with the handle already on its new resting side. Give each entry its own
  `text_pending` ("Opening…", "Closing…"); see [Waiting and failure](#waiting-and-failure).
- Covers without a position sensor often report only `unknown` or an assumed state. For those,
  add an `unknown:` entry with `confirm_action` set to `cover.toggle`, or keep two separate
  sliders.

### Waiting and failure

With `reset_delay: 0` and an `entity`, a confirmed slider waits for the entity to actually
change instead of resetting on a timer:

- **Waiting:** the handle stays at the far end, a shade deeper than the confirmed colour, with a
  soft glow that breathes, and the track shows `text_pending` (default: `text_confirmed`).
- **Success:** the entity reaches a new state (with [`states`](#states), a listed one). The slider
  rests, on the new side if that state's `direction` differs.
- **Failure:** the entity doesn't change within `confirm_timeout` (default 30 s), comes back to
  the state it started in (a lock that jammed and re-locked), is still `jammed` at the timeout,
  or goes `unavailable`. The handle holds at the far end in the failed colour with one small
  shake and shows `text_failed`, then glides home. With `haptic: true` it also fires Home
  Assistant's `failure` haptic.
- **Still moving at the timeout** (a slow door that is still `opening`) is not a failure: the
  entity did respond, so the slider just resets.
- **Already `unavailable` when you slide** (a TV that is off): the slider waits for it to come
  online, and only shows a failure if it hasn't by the timeout.

```yaml
- entity: lock.front_door
  reset_delay: 0
  confirm_timeout: 15000
  text_pending: Unlocking…
  text_failed: The lock didn't respond
  confirm_action:
    action: perform-action
    perform_action: lock.unlock
    target: { entity_id: lock.front_door }
```

The outcome is announced to screen readers. Under a built-in [theme](#themes) the theme keeps
its own handle look; only the text and icon change. A switch that turns itself straight back
off (a momentary relay) looks like "came back"; use a `reset_delay` above 0 for those.

### Style object

Colors and sizes without card_mod. Every key maps to a CSS custom property you can also set
from a theme. Bare numbers on size keys mean pixels.

| Key                    | CSS property                           | Default                               |
| ---------------------- | -------------------------------------- | ------------------------------------- |
| `handle_size`          | `--slide-confirm-handle-size`          | `50px`                                |
| `track_height`         | `--slide-confirm-track-height`         | handle size                           |
| `border_radius`        | `--slide-confirm-border-radius`        | half the handle size                  |
| `font_size`            | `--slide-confirm-font-size`            | `1rem`                                |
| `track_color`          | `--slide-confirm-track-color`          | `--slider-track-color` (shown at 38%) |
| `handle_color`         | `--slide-confirm-handle-color`         | `--card-background-color`             |
| `handle_border_color`  | `--slide-confirm-handle-border-color`  | `--divider-color`                     |
| `text_color`           | `--slide-confirm-text-color`           | `--primary-text-color`                |
| `confirmed_color`      | `--slide-confirm-confirmed-color`      | `--primary-color`                     |
| `confirmed_text_color` | `--slide-confirm-confirmed-text-color` | `--text-primary-color`                |
| `fill_opacity`         | `--slide-confirm-fill-opacity`         | `0.54`                                |
| `pending_color`        | `--slide-confirm-pending-color`        | confirmed colour, a shade deeper      |
| `failed_color`         | `--slide-confirm-failed-color`         | `--error-color`                       |
| `icon_color`           | `--slide-confirm-icon-color`           | the slider's text colour              |
| `fill_color`           | `--slide-confirm-fill-color`           | `confirmed_color`                     |

```yaml
type: custom:slide-confirm-card
style:
  handle_size: 40
  font_size: 0.9rem
sliders:
  - name: Shutdown PC
    confirm_action:
      {
        action: perform-action,
        perform_action: button.press,
        target: { entity_id: button.pc_shutdown },
      }
    style:
      confirmed_color: var(--error-color)
```

### CSS parts (card_mod)

For anything the style object does not cover, the slider exposes CSS shadow parts: `slider`,
`header`, `icon`, `name`, `label`, `track`, `fill`, `text`, `handle`.

```yaml
type: custom:slide-confirm-card
card_mod:
  style:
    slide-confirm-slider$: |
      [part="handle"] { box-shadow: none; }
      [part="text"] { font-weight: 600; letter-spacing: 0.02em; }
sliders: ...
```

## Themes

`theme` picks a built-in look, for the whole card or per slider: `ios`, `minimal`, `glow`,
`glass`, `tonal`, `sunrise`, `outline`, `soft`, `arrows`, `mono`, `hazard`, `aurora`. Themes
use your Home Assistant accent color (`--primary-color`, or `confirmed_color` from the
[style object](#style-object)) unless they have their own palette. Leave `theme` out for the
classic look.

![Themes at rest, while sliding and confirmed](img/themes.png)

Themes inset the handle in the track, so `track_height` is ignored. The color options of the
style object still apply where a theme uses them. Themes contributed by
[@dbuezas](https://github.com/dbuezas) (PR #20).

```yaml
type: custom:slide-confirm-card
theme: glow
sliders:
  - name: Front door
    confirm_action:
      {
        action: perform-action,
        perform_action: lock.unlock,
        target: { entity_id: lock.front_door },
      }
```

## Examples

### Lock that shows its state

The slider takes its name and icon from the lock, is disabled while the door is already
unlocked, and waits at the far end until the lock reports the new state, showing a failure if
it doesn't within 20 s (useful for locks that take a few seconds).

```yaml
type: custom:slide-confirm-card
sliders:
  - entity: lock.front_door
    text_unconfirmed: Slide to Unlock
    text_confirmed: Unlocking…
    icon_unconfirmed: mdi:lock
    icon_confirmed: mdi:lock-open
    disabled_states: [unlocked, unlocking, unavailable]
    reset_delay: 0
    confirm_timeout: 20000
    text_failed: The lock didn't respond
    haptic: true
    confirm_action:
      action: perform-action
      perform_action: lock.unlock
      target:
        entity_id: lock.front_door
```

### Lock: one slider that unlocks and locks

The handle rests on the left while locked (slide right to unlock) and on the right while
unlocked (slide left to lock). It waits for the lock and says so, and shows a failure if the
lock doesn't answer. Replace `lock.front_door` in the three places it appears.

```yaml
type: custom:slide-confirm-card
sliders:
  - entity: lock.front_door
    reset_delay: 0
    confirm_timeout: 20000
    text_failed: The lock didn't respond
    icon_unconfirmed: mdi:lock-alert # shown while jammed, unavailable, …
    haptic: true
    style: { fill_opacity: 0.4 } # keeps "Unlocking…" readable over the fill on dark dashboards
    states:
      locked:
        text_unconfirmed: Slide to unlock
        text_pending: Unlocking…
        icon_pending: mdi:lock-clock
        icon_unconfirmed: mdi:lock
        style:
          handle_color: var(--state-lock-locked-color)
          icon_color: "#1a1a1a"
          confirmed_text_color: "#1a1a1a"
          pending_color: var(--state-lock-unlocking-color)
          confirmed_color: var(--state-lock-unlocking-color)
          fill_color: var(--state-lock-unlocking-color)
        confirm_action:
          action: perform-action
          perform_action: lock.unlock
          target: { entity_id: lock.front_door }
      unlocked:
        direction: rtl
        text_unconfirmed: Slide to lock
        text_pending: Locking…
        icon_pending: mdi:lock-clock
        icon_unconfirmed: mdi:lock-open-variant
        style:
          handle_color: var(--state-lock-unlocked-color)
          icon_color: "#1a1a1a"
          confirmed_text_color: "#1a1a1a"
          pending_color: var(--state-lock-locking-color)
          confirmed_color: var(--state-lock-locking-color)
          fill_color: var(--state-lock-locking-color)
        confirm_action:
          action: perform-action
          perform_action: lock.lock
          target: { entity_id: lock.front_door }
```

Why it's written this way:

- **Only `locked` and `unlocked` are listed.** `locking`, `unlocking`, `jammed`, `open`,
  `unavailable` and `unknown` disable the slider and show Home Assistant's own state text, so
  an offline lock never looks locked and can't be slid. The slider's own `icon_unconfirmed`
  is what shows in those states, so it's a warning icon rather than a chevron.
- **Each state has its own explicit service** (`lock.unlock` / `lock.lock`, never a toggle), so
  a stale state can only ever repeat the command the lock is already in.
- **The waiting icon** (`icon_pending`) replaces the default checkmark, which would read as
  "done" while the lock is still working.
- **Colours are Home Assistant's own** lock state colours, the `--state-lock-*` variables its
  tile and entity cards use (green locked, red unlocked, orange locking/unlocking), so a theme
  that restyles lock states restyles the slider too. The icon is dark on all of them: white on HA's green and orange
  is under 3:1. The colours are set per state, so the disabled states (jammed, unavailable)
  keep the theme's own handle and icon. Any of these can be left out to keep the theme's
  colours.
- **Locks that need a code:** add `data: { code: "1234" }` to each `confirm_action`.

### Garage door: one slider that opens and closes

Same pattern for a cover. `opening` and `closing` aren't listed, so the slider waits while the
door moves and is disabled if you come back mid-travel. Garage doors are slow, so the timeout
is longer. The colours are Home Assistant's cover colours (`--state-inactive-color` closed,
`--state-cover-active-color` open and while moving), with dark icons as in the lock recipe.

```yaml
type: custom:slide-confirm-card
sliders:
  - entity: cover.garage_door
    reset_delay: 0
    confirm_timeout: 60000
    text_failed: The door didn't move
    icon_unconfirmed: mdi:garage-alert # shown while opening, closing, unavailable, …
    style: # Home Assistant's cover colours: blue while moving
      pending_color: var(--state-cover-active-color)
      confirmed_color: var(--state-cover-active-color)
      fill_color: var(--state-cover-active-color)
      fill_opacity: 0.4
    states:
      closed:
        text_unconfirmed: Slide to open
        text_pending: Opening…
        icon_pending: mdi:timer-sand
        icon_unconfirmed: mdi:garage
        style:
          handle_color: var(--state-inactive-color)
          icon_color: "#1a1a1a"
          confirmed_text_color: "#1a1a1a"
        confirm_action:
          action: perform-action
          perform_action: cover.open_cover
          target: { entity_id: cover.garage_door }
      open:
        direction: rtl
        text_unconfirmed: Slide to close
        text_pending: Closing…
        icon_pending: mdi:timer-sand
        icon_unconfirmed: mdi:garage-open
        style:
          handle_color: var(--state-cover-active-color)
          icon_color: "#1a1a1a"
          confirmed_text_color: "#1a1a1a"
        confirm_action:
          action: perform-action
          perform_action: cover.close_cover
          target: { entity_id: cover.garage_door }
```

### Garage door with two sliders

If you prefer one slider per direction, use two sliders with opposite `direction`:

```yaml
type: custom:slide-confirm-card
header: Garage
sliders:
  - name: Open
    direction: ltr
    confirm_action:
      {
        action: perform-action,
        perform_action: cover.open_cover,
        target: { entity_id: cover.garage },
      }
  - name: Close
    direction: rtl
    confirm_action:
      {
        action: perform-action,
        perform_action: cover.close_cover,
        target: { entity_id: cover.garage },
      }
```

### Scripts, scenes and anything else

```yaml
type: custom:slide-confirm-card
sliders:
  - name: Movie night
    icon: mdi:movie-open
    text_unconfirmed: Slide to start
    text_confirmed: Enjoy!
    confirm_action:
      action: perform-action
      perform_action: scene.turn_on
      target:
        scene: scene.movie_night
  - name: Restart Home Assistant
    icon: mdi:restart
    text_unconfirmed: Slide to restart
    text_confirmed: Restarting…
    confirm_action:
      action: perform-action
      perform_action: homeassistant.restart
    style:
      confirmed_color: var(--error-color)
```

## Behaviour

- **Confirming** requires releasing the handle at the far end (within 2 px). Releasing earlier
  springs it back without doing anything.
- **Keyboard**: focus the handle and press the arrow keys. Each press moves 10%, so confirming
  takes ten presses. Home resets. There is no shortcut that jumps to the end.
- **Disabled** sliders (via `disabled_states`, or a state `states` does not list) are greyed
  out and ignore input.
- **Config notes**, such as deprecated v1 option names, are printed once to the browser console.
- **Sections dashboards**: the card is full width by default and can be shrunk to half a
  section in the layout editor.

## Migrating from v1

v1 configs work unchanged; the card maps them in memory and logs a note in the console. The
visual editor shows an **Upgrade** button that rewrites the option names in place. Changes:

| v1                                             | v2                                               |
| ---------------------------------------------- | ------------------------------------------------ |
| `textUnconfirmed` / `textConfirmed`            | `text_unconfirmed` / `text_confirmed`            |
| `iconUnconfirmed` / `iconConfirmed`            | `icon_unconfirmed` / `icon_confirmed`            |
| `confirm_action.action: call-service`          | `action: perform-action`                         |
| `confirm_action.service: lock.unlock`          | `perform_action: lock.unlock`                    |
| `--switch-*` theme variables, `--text-color`   | `--slide-confirm-*` properties with HA fallbacks |
| card_mod selectors `.slide-confirm-track` etc. | CSS parts: `[part="track"]` etc.                 |

Details, including behaviour differences, are in
[docs/migration-v1-to-v2.md](docs/migration-v1-to-v2.md).

## Development

```bash
npm install
npm run demo      # standalone demo page with a fake Home Assistant
npm test          # unit tests (Node) and component tests (Chromium via Playwright)
npm run check     # lint, format, typecheck, test, build
npm run build     # dist/slide-confirm.js (not committed; releases attach it)
npm run gifs      # re-record the README GIFs in img/ from the current build
```

Releases are cut from a tag by GitHub Actions; see [docs/releasing.md](docs/releasing.md).

The component tests need a Chromium build: `npx playwright install chromium` once.

The design and work plan for v2 is in [docs/v2-plan.md](docs/v2-plan.md).

## Contributing

Issues and pull requests are welcome. Please run `npm run check` before opening a PR.

## License

[MIT](LICENSE)
