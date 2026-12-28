import { html, LitElement, nothing, type PropertyValues } from "lit";
import { property, query, state } from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";
import { styleMap } from "lit/directives/style-map.js";

import { DEFAULTS, type ActionConfig, type SliderConfig, type SliderStateConfig } from "./config";
import {
	applyKey,
	fillWidth,
	isConfirmed,
	progressFromPointer,
	styleToCustomProperties,
	translateX,
	type TrackGeometry,
} from "./logic";
import { sliderStyles } from "./styles/slider.css";
import { themeStyles } from "./styles/themes.css";
import type { HassEntity, HomeAssistant } from "./types/home-assistant";
import { fireEvent } from "./util/fire-event";

/** Fired (bubbling, composed) when a slide completes. The card turns it into an HA action. */
export const SLIDE_CONFIRMED_EVENT = "slide-confirmed";

export interface SlideConfirmedDetail {
	action: ActionConfig;
	config: SliderConfig;
}

/**
 * With `reset_delay: 0` the slider waits for the entity to change state (the "pending"
 * phase). If it doesn't within `confirm_timeout`, comes back to where it started, goes
 * offline, or is still jammed at the timeout, the action didn't take: the slider shows a
 * failure where the user left the handle (FAILED_HOLD_MS), then glides home
 * (FAILED_RETURN_MS). Input is ignored until it is home.
 */
export const FAILED_HOLD_MS = 1400;
export const FAILED_RETURN_MS = 600;

/** Unavailable, or missing from Home Assistant altogether. */
const isOffline = (state: string | undefined) => state === undefined || state === "unavailable";

/** What the slider is doing; drives the classes, texts and the status announcement. */
export type SliderPhase = "idle" | "dragging" | "confirmed" | "pending" | "failed";

/** What the slider shows and does right now: its own options, or a `states:` entry. */
interface SliderView extends SliderStateConfig {
	/** Which `states:` entry applies; undefined without `states` or in an unlisted state. */
	stateKey?: string;
	/** True with `states` when the entity is in a state the map does not list. */
	unlisted: boolean;
}

/**
 * One slide-to-confirm control. Consumes a *normalized* `SliderConfig`.
 *
 * State is a single `progress` number (0 = rest, 1 = far end); see
 * `logic/geometry.ts`. Layout is only measured when the user starts
 * interacting, so rendering at rest needs no DOM reads.
 */
export class SlideConfirmSlider extends LitElement {
	static styles = [sliderStyles, themeStyles];

	@property({ attribute: false }) config!: SliderConfig;
	@property({ attribute: false }) hass?: HomeAssistant;
	/** Externally forced disabled state, in addition to `disabled_states`. */
	@property({ type: Boolean }) disabled = false;

	@state() private _progress = 0;
	@state() private _dragging = false;
	@state() private _confirmed = false;
	/** The last action did not take (see FAILED_HOLD_MS). */
	@state() private _failed = false;
	/** First part of a failure: held at the far end in the failed colour. */
	@state() private _failedHold = false;
	/** Set for one frame when the handle's rest side flips, so it jumps instead of sliding. */
	@state() private _instant = false;
	/**
	 * Focus came from a finger or mouse. pointerdown focuses the handle so arrow keys work
	 * afterwards, but the browser then treats it as :focus-visible and the ring lingers
	 * after every touch. The ring is for keyboard users, so it is hidden until a key is used.
	 */
	@state() private _pointerFocus = false;

	@query(".track") private _trackEl!: HTMLElement;
	@query(".handle") private _handleEl!: HTMLElement;

	private _geometry?: TrackGeometry;
	private _pointerId?: number;
	private _resetTimer?: ReturnType<typeof setTimeout>;
	private _failedTimer?: ReturnType<typeof setTimeout>;
	private _stateAtConfirm?: string;
	/** With `reset_delay: 0`: whether the entity has left the state it had at confirm time. */
	private _leftConfirmState = false;
	/** Track width from the last measure, for themes that size gradients to the track. */
	private _trackWidth = 0;
	/** The view the user last saw; a change mid-slide cancels the slide. */
	private _lastView?: SliderView;
	/** The view that was confirmed, shown until reset (or until a failure has played out)
	 * even as the entity moves on. */
	private _confirmedView?: SliderView;
	/** isDisabled as of the last update; becoming disabled mid-slide drops the slide. */
	private _lastDisabled = false;

	/** Current progress, 0..1. Read-only; exposed for the card and tests. */
	get progress(): number {
		return this._progress;
	}

	get confirmed(): boolean {
		return this._confirmed;
	}

	get phase(): SliderPhase {
		if (this._confirmed) {
			return this.config?.entity && this.config.reset_delay === 0 ? "pending" : "confirmed";
		}
		if (this._failed) return "failed";
		if (this._dragging) return "dragging";
		return "idle";
	}

	/**
	 * Disabled by the `disabled` property, by the entity being in a `disabled_states`
	 * state, or, with `states`, by the entity being in a state the map does not list.
	 */
	get isDisabled(): boolean {
		if (this.disabled) return true;
		if (this.config && this._view().unlisted) return true;
		const states = this.config?.disabled_states;
		if (!states || !this.config.entity) return false;
		// A missing entity is treated as unavailable so `disabled_states: [unavailable]` covers it.
		const current = this._stateObj?.state ?? "unavailable";
		return states.includes(current);
	}

	private get _stateObj(): HassEntity | undefined {
		const id = this.config?.entity;
		return id ? this.hass?.states?.[id] : undefined;
	}

	/** The entry of `states` for the entity's current state, or the slider's own options. */
	private _view(): SliderView {
		if ((this._confirmed || this._failed) && this._confirmedView) return this._confirmedView;
		const c = this.config;
		if (!c.states) return { ...c, unlisted: false };
		const current = this._stateObj?.state;
		const entry = current !== undefined ? c.states[current] : undefined;
		return entry ? { ...entry, stateKey: current, unlisted: false } : { ...c, unlisted: true };
	}

	/** The entity's state as Home Assistant displays it, e.g. "Opening". */
	private _stateText(): string {
		const stateObj = this._stateObj;
		if (!stateObj) return "Unavailable";
		const format = this.hass?.formatEntityState as ((stateObj: HassEntity) => string) | undefined;
		return typeof format === "function" ? format(stateObj) : stateObj.state;
	}

	override disconnectedCallback(): void {
		super.disconnectedCallback();
		// Home Assistant detaches a card while `visibility` hides it and re-attaches the
		// same element later. Stopping only the timer would bring the slider back stuck
		// on the confirmed state (or mid-drag), so go back to rest.
		this._clearFailed();
		this._reset();
	}

	protected override willUpdate(changed: PropertyValues<this>): void {
		// A new config (editor live-edit) starts from rest.
		if (changed.has("config") && changed.get("config") !== undefined) {
			this._clearFailed();
			this._reset();
		}
		if (!this.config) return;

		// reset_delay: 0 waits for the entity to leave the state it had at confirm time.
		// With `states` it also waits for a listed state, so a garage door holds the
		// pending look through "opening" and lets go at "open".
		if (
			changed.has("hass") &&
			this._confirmed &&
			this.config.reset_delay === 0 &&
			this._stateAtConfirm !== undefined
		) {
			const current = this._stateObj?.state;
			if (current !== this._stateAtConfirm) this._leftConfirmState = true;
			const states = this.config.states;
			// A jammed lock has not finished: it may still recover, re-lock or time out.
			const settled = states ? current !== undefined && current in states : current !== "jammed";
			if (isOffline(current) && !isOffline(this._stateAtConfirm)) {
				// Gone offline while waiting: the action can't be confirmed. Checked before
				// `settled`, since with `states` an offline entity is never a listed state.
				// A device that was already offline (a TV that is off) gets until the timeout.
				this._fail();
			} else if (this._leftConfirmState && settled) {
				// Back where it started (a lock that jammed and re-locked) means the action did
				// not take; anything else is the new state. A momentary switch that turns
				// itself back off inside one update looks the same: use reset_delay > 0 there.
				if (current === this._stateAtConfirm) this._fail();
				else this._reset();
			}
		}

		const view = this._view();
		const last = this._lastView;
		this._lastView = view;
		const disabled = this.isDisabled;
		const becameDisabled = disabled && !this._lastDisabled;
		this._lastDisabled = disabled;
		if (!last) return;
		if (
			!this._confirmed &&
			(view.stateKey !== last.stateKey || view.unlisted !== last.unlisted || becameDisabled) &&
			(this._dragging || this._progress > 0)
		) {
			// The entity changed state under the user's finger (or the slider became
			// disabled): what they were about to confirm is no longer what the slider
			// would do, so drop the slide.
			this._endDrag();
			this._progress = 0;
		}
		if (view.direction !== last.direction) {
			// The rest side flips. Jump there rather than sliding across from the old side.
			this._instant = true;
		}
	}

	protected override updated(): void {
		if (this._instant) {
			// Make the browser apply the new rest position now, while .instant still turns
			// transitions off. The animation frame below runs before the browser's own style
			// pass, so without this the class would be gone by then and the handle would
			// slide in from outside the track.
			void this._handleEl.offsetWidth;
			requestAnimationFrame(() => {
				this._instant = false;
			});
		}
	}

	// ---- interaction -------------------------------------------------------

	private _measure(): TrackGeometry {
		const track = this._trackEl.getBoundingClientRect();
		const handle = this._handleEl.getBoundingClientRect();
		// Themes inset the handle inside the track (`--_inset`).
		const inset = parseFloat(getComputedStyle(this._trackEl).getPropertyValue("--_inset")) || 0;
		this._trackWidth = track.width;
		return {
			trackLeft: track.left + inset,
			trackWidth: track.width - 2 * inset,
			handleWidth: handle.width,
		};
	}

	private _onPointerDown(e: PointerEvent): void {
		if (this.isDisabled || this._confirmed || this._dragging || this._failed) return;
		if (e.pointerType === "mouse" && e.button !== 0) return;
		e.preventDefault();
		// preventDefault above also suppresses click-to-focus; keyboard users who click first still expect arrows to work.
		this._pointerFocus = true;
		this._handleEl.focus({ preventScroll: true });

		this._geometry = this._measure();
		this._pointerId = e.pointerId;
		try {
			this._handleEl.setPointerCapture(e.pointerId);
		} catch {
			// Synthetic events have no active pointer to capture; moves then
			// have to be delivered to the handle directly.
		}
		this._dragging = true;
		this._progress = progressFromPointer(e.clientX, this._geometry, this._view().direction);
	}

	private _onPointerMove(e: PointerEvent): void {
		if (!this._dragging || e.pointerId !== this._pointerId || !this._geometry) return;
		this._progress = progressFromPointer(e.clientX, this._geometry, this._view().direction);
	}

	private _onPointerUp(e: PointerEvent): void {
		if (!this._dragging || e.pointerId !== this._pointerId || !this._geometry) return;
		const progress = progressFromPointer(e.clientX, this._geometry, this._view().direction);
		this._endDrag();
		if (isConfirmed(progress, this._geometry)) {
			this._confirm();
		} else {
			this._progress = 0;
		}
	}

	private _onPointerCancel(e: PointerEvent): void {
		if (!this._dragging || e.pointerId !== this._pointerId) return;
		this._endDrag();
		this._progress = 0;
	}

	private _endDrag(): void {
		this._dragging = false;
		const id = this._pointerId;
		this._pointerId = undefined;
		if (id !== undefined) {
			try {
				this._handleEl.releasePointerCapture(id);
			} catch {
				// Nothing was captured.
			}
		}
	}

	private _onKeyDown(e: KeyboardEvent): void {
		if (this.isDisabled || this._confirmed || this._failed) return;
		const next = applyKey(this._progress, e.key, this._view().direction);
		if (next === null) return;
		e.preventDefault();
		this._pointerFocus = false;
		this._geometry = this._measure();
		this._progress = next;
		if (next >= 1 && isConfirmed(next, this._geometry)) {
			this._confirm();
		}
	}

	// ---- confirm / reset ----------------------------------------------------

	private _confirm(): void {
		// Nothing fires while disabled, whichever path got here (pointer, keyboard, or a
		// release that lands before the update that would have dropped the slide).
		if (this.isDisabled) {
			this._progress = 0;
			return;
		}
		// The view the user slid, captured before anything re-renders.
		const view = this._view();
		this._confirmedView = view;
		this._progress = 1;
		this._confirmed = true;
		this._stateAtConfirm = this._stateObj?.state;
		this._leftConfirmState = false;

		fireEvent<SlideConfirmedDetail>(this, SLIDE_CONFIRMED_EVENT, {
			action: view.confirm_action,
			config: this.config,
		});
		if (this.config.haptic) {
			// HA's own haptic event: the companion app vibrates this device;
			// browsers use navigator.vibrate when the user enabled it (PR #19).
			fireEvent(window, "haptic", "success");
		}
		this._scheduleReset();
	}

	private _scheduleReset(): void {
		this._clearResetTimer();
		const delay = this.config.reset_delay;
		if (delay > 0) {
			this._resetTimer = setTimeout(() => this._reset(), delay);
		} else if (this.config.entity) {
			this._resetTimer = setTimeout(
				() => this._onConfirmTimeout(),
				this.config.confirm_timeout ?? DEFAULTS.confirm_timeout,
			);
		} else {
			this._resetTimer = setTimeout(() => this._reset(), DEFAULTS.reset_delay);
		}
	}

	private _clearResetTimer(): void {
		if (this._resetTimer !== undefined) {
			clearTimeout(this._resetTimer);
			this._resetTimer = undefined;
		}
	}

	/**
	 * `confirm_timeout` ran out. An entity that left its starting state did respond (a slow
	 * door still "opening"), so that is not a failure, unless it got stuck: just reset.
	 */
	private _onConfirmTimeout(): void {
		if (this._leftConfirmState && this._stateObj?.state !== "jammed") this._reset();
		else this._fail();
	}

	/** Hold at the far end in the failed look, then glide home and rest. */
	private _fail(): void {
		// Keep showing the view that was confirmed. The entity may be in a state `states`
		// does not list, whose view has other texts and maybe the other direction.
		const view = this._confirmedView;
		this._reset();
		this._clearFailed();
		this._progress = 1;
		this._failed = true;
		this._confirmedView = view;
		this._failedHold = true;
		this._failedTimer = setTimeout(() => {
			this._failedHold = false;
			this._progress = 0;
			this._failedTimer = setTimeout(() => {
				this._failedTimer = undefined;
				this._failed = false;
				this._confirmedView = undefined;
			}, FAILED_RETURN_MS);
		}, FAILED_HOLD_MS);
		if (this.config.haptic) fireEvent(window, "haptic", "failure");
	}

	private _clearFailed(): void {
		if (this._failedTimer !== undefined) {
			clearTimeout(this._failedTimer);
			this._failedTimer = undefined;
		}
		this._failed = false;
		this._failedHold = false;
	}

	private _reset(): void {
		this._clearResetTimer();
		this._confirmed = false;
		this._dragging = false;
		this._pointerId = undefined;
		this._stateAtConfirm = undefined;
		this._leftConfirmState = false;
		this._confirmedView = undefined;
		this._progress = 0;
	}

	// ---- render -------------------------------------------------------------

	protected override render() {
		const c = this.config;
		if (!c) return nothing;

		const view = this._view();
		const disabled = this.isDisabled;
		const stateObj = this._stateObj;
		const name = c.name ?? (stateObj?.attributes.friendly_name as string | undefined);
		const prompt = view.unlisted ? this._stateText() : view.text_unconfirmed;
		const phase = this.phase;
		const shown =
			phase === "pending"
				? {
						text: view.text_pending ?? view.text_confirmed,
						icon: view.icon_pending ?? view.icon_confirmed,
					}
				: phase === "confirmed"
					? { text: view.text_confirmed, icon: view.icon_confirmed }
					: phase === "failed"
						? {
								text: view.text_failed ?? DEFAULTS.text_failed,
								icon: view.icon_failed ?? DEFAULTS.icon_failed,
							}
						: { text: prompt, icon: view.icon_unconfirmed };

		const vars: Record<string, string> = styleToCustomProperties(view.style);
		if (this._trackWidth > 0) vars["--_track-w"] = `${this._trackWidth}px`;
		if (this._geometry && (this._progress > 0 || this._confirmed || this._failed)) {
			vars["--_x"] = `${translateX(this._progress, this._geometry, view.direction)}px`;
			vars["--_p"] = `${this._progress}`;
			if (!this._confirmed) {
				vars["--_fill"] = `${fillWidth(this._progress, this._geometry)}px`;
			}
		}

		const icon = c.icon
			? html`<ha-icon part="icon" .icon=${c.icon}></ha-icon>`
			: stateObj
				? html`<ha-state-icon part="icon" .hass=${this.hass} .stateObj=${stateObj}></ha-state-icon>`
				: nothing;
		const hasHeader =
			c.show_header !== false && (icon !== nothing || name !== undefined || c.label !== undefined);

		return html`
			<div
				part="slider"
				class=${classMap({
					slider: true,
					rtl: view.direction === "rtl",
					[`theme-${c.theme}`]: !!c.theme,
					instant: this._instant,
					dragging: this._dragging,
					confirmed: this._confirmed,
					pending: phase === "pending",
					failed: phase === "failed",
					"failed-hold": this._failedHold,
					returning: this._failed && !this._failedHold,
					disabled,
				})}
				style=${styleMap(vars)}
			>
				${
					hasHeader
						? html`
								<div class="header" part="header">
									${icon}
									${name !== undefined ? html`<span class="name" part="name">${name}</span>` : nothing}
									${
										c.label !== undefined
											? html`<span class="label" part="label">${c.label}</span>`
											: nothing
									}
								</div>
							`
						: nothing
				}
				<div class="track" part="track">
					<div class="fill-clip"><div class="fill" part="fill"></div></div>
					<div class="text" part="text">${shown.text}</div>
					<div
						class=${classMap({ handle: true, "pointer-focus": this._pointerFocus })}
						part="handle"
						role="slider"
						tabindex=${disabled ? -1 : 0}
						aria-label=${name !== undefined ? `${name}: ${prompt}` : prompt}
						aria-orientation="horizontal"
						aria-valuemin="0"
						aria-valuemax="100"
						aria-valuenow=${Math.round(this._progress * 100)}
						aria-disabled=${disabled ? "true" : "false"}
						@pointerdown=${this._onPointerDown}
						@pointermove=${this._onPointerMove}
						@pointerup=${this._onPointerUp}
						@pointercancel=${this._onPointerCancel}
						@lostpointercapture=${this._onPointerCancel}
						@keydown=${this._onKeyDown}
						@blur=${() => (this._pointerFocus = false)}
					>
						<ha-icon .icon=${shown.icon}></ha-icon>
					</div>
				</div>
				<span class="sr-only" role="status" aria-live="polite"
					>${phase === "idle" || phase === "dragging" ? "" : shown.text}</span
				>
			</div>
		`;
	}
}
