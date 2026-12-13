import { css } from "lit";

/**
 * Slider styles.
 *
 * Public knobs are the `--slide-confirm-*` custom properties (set from the
 * `style:` config block, a theme, or card_mod). Each falls back through the
 * Home Assistant theme tokens, newest first, then a literal, so the card
 * renders correctly on HA 2026 themes that dropped the old `--switch-*`
 * variables (PR #17).
 *
 * Internal `--_*` properties are derived once here and read everywhere else.
 * `--_x` and `--_fill` are set inline by the component while the handle is
 * away from rest.
 *
 * CSS shadow parts: slider, header, name, label, track, fill, text, handle.
 */
export const sliderStyles = css`
	:host {
		display: block;
	}

	.slider {
		--_handle-size: var(--slide-confirm-handle-size, 50px);
		--_track-height: var(--slide-confirm-track-height, var(--_handle-size));
		--_radius: var(--slide-confirm-border-radius, calc(var(--_handle-size) / 2));
		--_track-color: var(
			--slide-confirm-track-color,
			var(--slider-track-color, var(--secondary-text-color, #9e9e9e))
		);
		--_handle-color: var(
			--slide-confirm-handle-color,
			var(
				--switch-unchecked-button-color,
				var(--card-background-color, var(--ha-card-background, #fff))
			)
		);
		--_handle-border-color: var(
			--slide-confirm-handle-border-color,
			var(--divider-color, rgba(0, 0, 0, 0.12))
		);
		--_confirmed-color: var(
			--slide-confirm-confirmed-color,
			var(--switch-checked-track-color, var(--primary-color, #03a9f4))
		);
		--_confirmed-text-color: var(
			--slide-confirm-confirmed-text-color,
			var(--text-primary-color, #fff)
		);
		--_text-color: var(--slide-confirm-text-color, var(--primary-text-color, #212121));
		--_font-size: var(--slide-confirm-font-size, 1rem);
		--_fill-opacity: var(--slide-confirm-fill-opacity, 0.54);
		--_pending-color: var(--slide-confirm-pending-color, var(--_confirmed-color));
		--_failed-color: var(--slide-confirm-failed-color, var(--error-color, #db4437));
		--_fill-color: var(--slide-confirm-fill-color, var(--_confirmed-color));

		color: var(--_text-color);
		margin: 8px 0;
		user-select: none;
		-webkit-user-select: none;
	}

	/* The default accent (no confirmed_color set) is capped at OKLCH lightness 0.55, so white
	   text on it clears 4.5:1 (issue #22: Home Assistant's default #03a9f4 behind white
	   "Unlocked" is 1.7 to 2.6:1). A primary that is already dark enough is unchanged, and a
	   colour the user sets is used exactly as given. Guarded: without relative colour syntax
	   the accent is the plain theme colour, as before. */
	@supports (color: oklch(from red l c h)) {
		.slider {
			--_confirmed-color: var(
				--slide-confirm-confirmed-color,
				oklch(
					from var(--switch-checked-track-color, var(--primary-color, #03a9f4)) min(l, 0.55) c h
				)
			);
		}
	}

	/* While waiting, the handle is a shade deeper than the confirmed colour by default: Home
	   Assistant's light-blue primary behind the white icon is about 2.6:1, below the 3:1
	   icons need. Guarded so WebViews without color-mix() keep the plain confirmed colour. */
	@supports (color: color-mix(in srgb, red, blue)) {
		.slider {
			--_pending-color: var(
				--slide-confirm-pending-color,
				color-mix(in srgb, var(--_confirmed-color) 78%, black)
			);
		}
	}

	.header {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 4px;
		min-height: 24px;
	}

	.label {
		color: var(--secondary-text-color, inherit);
		font-size: 0.875em;
	}

	.track {
		position: relative;
		height: var(--_track-height);
		min-height: var(--_handle-size);
		border-radius: var(--_radius);
	}

	/* The track colour shows through at 38% (as in v1) without dimming the children. */
	.track::before {
		content: "";
		position: absolute;
		inset: 0;
		border-radius: inherit;
		background-color: var(--_track-color);
		opacity: 0.38;
	}

	/* Clips the fill to the track's rounded shape while it shrinks (its own corners
	   would otherwise poke out past the track's curve). The handle stays outside. */
	.fill-clip {
		position: absolute;
		inset: 0;
		border-radius: inherit;
		overflow: hidden;
	}

	.fill {
		position: absolute;
		top: 0;
		bottom: 0;
		left: 0;
		width: var(--_fill, 0px);
		border-radius: var(--_radius);
		background-color: var(--_fill-color);
		opacity: var(--_fill-opacity);
		transition: width 300ms;
	}

	.rtl .fill {
		left: auto;
		right: 0;
	}

	.confirmed .fill {
		width: 100%;
	}

	.text {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: var(--_font-size);
		text-align: center;
		padding: 0 8px;
		pointer-events: none;
	}

	.handle {
		position: absolute;
		top: 50%;
		left: 0;
		width: var(--_handle-size);
		height: var(--_handle-size);
		box-sizing: border-box;
		border-radius: 50%;
		border: 1px solid var(--_handle-border-color);
		background-color: var(--_handle-color);
		box-shadow:
			rgba(0, 0, 0, 0.2) 0 3px 1px -2px,
			rgba(0, 0, 0, 0.14) 0 2px 2px 0,
			rgba(0, 0, 0, 0.12) 0 1px 5px 0;
		display: flex;
		align-items: center;
		justify-content: center;
		--mdc-icon-size: calc(var(--_handle-size) * 0.5);
		/* Unset, the icon inherits the slider's text colour, as before. The confirmed, waiting
		   and failed looks set their own colour over it. */
		color: var(--slide-confirm-icon-color, inherit);
		cursor: grab;
		touch-action: none;
		-webkit-tap-highlight-color: transparent;
		transform: translate(var(--_x, 0px), -50%);
		transition:
			transform 300ms,
			translate 300ms,
			background-color 300ms,
			border-color 300ms;
		outline: none;
	}

	/* Where supported, the translate property instead, so a theme's scale (or card_mod's)
	   never scales the offset. Older WebViews keep transform; they lack scale too. */
	@supports (translate: 0) {
		.handle {
			transform: none;
			translate: var(--_x, 0px) -50%;
		}
	}

	.rtl .handle {
		left: auto;
		right: 0;
	}

	/* Keyboard focus only: a finger or mouse also focuses the handle (see _pointerFocus). */
	.handle:focus-visible:not(.pointer-focus) {
		box-shadow: 0 0 0 3px var(--_confirmed-color);
	}

	/* The confirmed text, announced once to screen readers when a slide confirms. */
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
	}

	.dragging .handle,
	.dragging .fill {
		transition: none;
	}

	/* For one frame when a \`states:\` entry flips the direction: the handle jumps to its
	   new rest side instead of sliding across from the old one. Beats the theme rules too. */
	.slider.instant .handle,
	.slider.instant .fill {
		transition: none;
	}

	.dragging .handle {
		cursor: grabbing;
	}

	.confirmed .handle {
		border-color: var(--_confirmed-color);
		background-color: var(--_confirmed-color);
		color: var(--_confirmed-text-color);
		cursor: default;
	}

	/* ---- the handle takes on the colour it will land on as it is slid ----
	   Classic look. At rest the handle has its own colour; slid all the way it has the colour
	   it is about to show (confirmed, or waiting with reset_delay: 0), so letting go at the end
	   is no jump. In between it blends by progress (--_p), in OKLCH so the midpoints stay
	   clean (green to orange passes through yellow, not olive). Released early, it eases back
	   with the existing 300 ms background transition. */
	.slider {
		--_landing-color: var(--_confirmed-color);
	}
	.slider.waits {
		--_landing-color: var(--_pending-color);
	}
	@supports (color: color-mix(in oklch, red, blue)) {
		.slider:not([class*="theme-"]).dragging .handle {
			--_blend: color-mix(
				in oklch,
				var(--_landing-color) calc(var(--_p, 0) * 100%),
				var(--_handle-color)
			);
			background-color: var(--_blend);
		}
	}
	/* The icon stays legible over the blend. Today it switches from the text colour to the
	   confirmed text colour at the moment of confirming; here it switches once the handle has
	   moved (15%), to dark or white by the lightness of the colour under it. An icon_color the
	   user sets always wins. Without relative colours, the icon behaves as before. */
	@supports (color: oklch(from red l c h)) {
		.slider:not([class*="theme-"]).dragging .handle {
			--_moved: clamp(0, (var(--_p, 0) - 0.15) * 1000, 1);
			color: var(
				--slide-confirm-icon-color,
				color-mix(
					in srgb,
					oklch(from var(--_blend) clamp(0.22, (0.6 - l) * 1000, 1) 0 0) calc(var(--_moved) * 100%),
					var(--_text-color)
				)
			);
		}
	}

	/* ---- waiting for the entity (reset_delay: 0) ---- */
	.pending .handle {
		border-color: var(--_pending-color);
		background-color: var(--_pending-color);
	}
	/* A soft glow that breathes while waiting, classic look only (the themes keep their own
	   confirmed look). It animates opacity on a pseudo-element, which the compositor
	   handles, so a 30 s wait costs no per-frame repaints on wall tablets. */
	.slider:not([class*="theme-"]).pending .handle::after {
		content: "";
		position: absolute;
		inset: -2px;
		border-radius: 50%;
		box-shadow: 0 0 8px 2px var(--_pending-color);
		pointer-events: none;
		opacity: 0;
		animation: slide-confirm-pulse 1.2s ease-in-out infinite;
	}
	@keyframes slide-confirm-pulse {
		50% {
			opacity: 1;
		}
	}

	/* ---- the action did not take ----
	   The handle holds at the far end in the failed colour with one small shake; the track
	   stays neutral. Then .returning glides it home while the colour eases back. Under the
	   built-in themes their own handle styles win, so only the text and icon change there. */
	.failed-hold .handle {
		border-color: var(--_failed-color);
		background-color: var(--_failed-color);
		color: var(--_confirmed-text-color);
	}
	/* The shake animates transform, which is free where the handle is positioned with the
	   translate property; older WebViews (positioned with transform) skip the shake. */
	@supports (translate: 0) {
		.failed-hold .handle {
			animation: slide-confirm-shake 0.45s ease-in-out 0.05s;
		}
	}
	@keyframes slide-confirm-shake {
		25% {
			transform: translateX(-4px);
		}
		75% {
			transform: translateX(4px);
		}
	}
	.returning .handle {
		transition:
			transform 600ms cubic-bezier(0.4, 0, 0.2, 1),
			translate 600ms cubic-bezier(0.4, 0, 0.2, 1),
			background-color 600ms,
			border-color 600ms;
	}
	.returning .fill {
		transition: width 600ms cubic-bezier(0.4, 0, 0.2, 1);
	}

	.disabled {
		opacity: 0.5;
	}

	.disabled .handle {
		cursor: not-allowed;
	}

	@media (prefers-reduced-motion: reduce) {
		.handle,
		.fill,
		.returning .handle,
		.returning .fill {
			transition: none;
		}
		.handle::after,
		.failed-hold .handle {
			animation: none;
		}
	}
`;
