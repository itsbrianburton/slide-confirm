// Records the README GIFs from the built card, so they can be regenerated after any change:
//
//   npm run build && node scripts/record-gifs.mjs
//
// Each scene renders the real card (dist/slide-confirm.js) against a small fake Home
// Assistant, drives it with scripted pointer gestures in Chromium (Playwright), and encodes
// the frames with gifenc. Output: img/<scene>.gif.
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import gifenc from "gifenc";
const { GIFEncoder, quantize, applyPalette } = gifenc;
import pngjs from "pngjs";
const { PNG } = pngjs;
import * as mdi from "@mdi/js";

const bundle = readFileSync("dist/slide-confirm.js", "utf8");
const WIDTH = 480; // CSS px; recorded at 1.5x for crisp text
const SCALE = 1.5;
const FRAME_MS = 50;

const icon = (name) =>
	mdi[
		"mdi" +
			name
				.split("-")
				.map((p) => p[0].toUpperCase() + p.slice(1))
				.join("")
	];
const ICONS = Object.fromEntries(
	[
		"lock",
		"lock-open-variant",
		"lock-alert",
		"lock-clock",
		"timer-sand",
		"garage",
		"garage-open",
		"garage-alert",
		"check",
		"alert-circle",
		"chevron-right",
		"chevron-left",
	].map((n) => [`mdi:${n}`, icon(n)]),
);

const THEMES = {
	light: {
		bg: "#fafafa",
		card: "#ffffff",
		ink: "#212121",
		muted: "#727272",
		divider: "rgba(0,0,0,.12)",
	},
	dark: {
		bg: "#111111",
		card: "#1c1c1c",
		ink: "#e1e1e1",
		muted: "#9b9b9b",
		divider: "rgba(225,225,225,.12)",
	},
};

const lockSlider = {
	entity: "lock.front_door",
	name: "Front door",
	reset_delay: 0,
	confirm_timeout: 3000,
	text_failed: "The lock didn't respond",
	icon_unconfirmed: "mdi:lock-alert",
	style: { fill_opacity: 0.4 },
	states: {
		locked: {
			text_unconfirmed: "Slide to unlock",
			text_pending: "Unlocking…",
			icon_pending: "mdi:lock-clock",
			icon_unconfirmed: "mdi:lock",
			style: {
				handle_color: "var(--state-lock-locked-color)",
				icon_color: "#1a1a1a",
				confirmed_text_color: "#1a1a1a",
				pending_color: "var(--state-lock-unlocking-color)",
				confirmed_color: "var(--state-lock-unlocking-color)",
				fill_color: "var(--state-lock-unlocking-color)",
			},
			confirm_action: {
				action: "perform-action",
				perform_action: "lock.unlock",
				target: { entity_id: "lock.front_door" },
			},
		},
		unlocked: {
			direction: "rtl",
			text_unconfirmed: "Slide to lock",
			text_pending: "Locking…",
			icon_pending: "mdi:lock-clock",
			icon_unconfirmed: "mdi:lock-open-variant",
			style: {
				handle_color: "var(--state-lock-unlocked-color)",
				icon_color: "#1a1a1a",
				confirmed_text_color: "#1a1a1a",
				pending_color: "var(--state-lock-locking-color)",
				confirmed_color: "var(--state-lock-locking-color)",
				fill_color: "var(--state-lock-locking-color)",
			},
			confirm_action: {
				action: "perform-action",
				perform_action: "lock.lock",
				target: { entity_id: "lock.front_door" },
			},
		},
	},
};

const garageSlider = {
	entity: "cover.garage_door",
	name: "Garage",
	reset_delay: 0,
	icon_unconfirmed: "mdi:garage-alert",
	style: {
		pending_color: "var(--state-cover-active-color)",
		confirmed_color: "var(--state-cover-active-color)",
		fill_color: "var(--state-cover-active-color)",
		fill_opacity: 0.4,
	},
	states: {
		closed: {
			text_unconfirmed: "Slide to open",
			text_pending: "Opening…",
			icon_pending: "mdi:timer-sand",
			icon_unconfirmed: "mdi:garage",
			style: {
				handle_color: "var(--state-inactive-color)",
				icon_color: "#1a1a1a",
				confirmed_text_color: "#1a1a1a",
			},
			confirm_action: {
				action: "perform-action",
				perform_action: "cover.open_cover",
				target: { entity_id: "cover.garage_door" },
			},
		},
		open: {
			direction: "rtl",
			text_unconfirmed: "Slide to close",
			text_pending: "Closing…",
			icon_pending: "mdi:timer-sand",
			icon_unconfirmed: "mdi:garage-open",
			style: {
				handle_color: "var(--state-cover-active-color)",
				icon_color: "#1a1a1a",
				confirmed_text_color: "#1a1a1a",
			},
			confirm_action: {
				action: "perform-action",
				perform_action: "cover.close_cover",
				target: { entity_id: "cover.garage_door" },
			},
		},
	},
};

// How the fake Home Assistant answers each service: [state, delay ms] steps.
const ANSWERS = {
	"lock.unlock": [["unlocked", 1200]],
	"lock.lock": [["locked", 1200]],
	"cover.open_cover": [
		["opening", 300],
		["open", 2200],
	],
	"cover.close_cover": [
		["closing", 300],
		["closed", 2200],
	],
};

const SCENES = {
	// One slider that unlocks, waits for the lock, then locks again.
	lock: {
		theme: "light",
		sliders: [lockSlider],
		states: { "lock.front_door": "locked" },
		steps: [
			["hold", 500],
			["slide", 0, "to-end"],
			["hold", 2000],
			["slide", 0, "to-end"],
			["hold", 2000],
		],
	},
	// The same on a dark dashboard, with a garage door that takes a while.
	garage: {
		theme: "dark",
		sliders: [garageSlider],
		states: { "cover.garage_door": "closed" },
		steps: [
			["hold", 500],
			["slide", 0, "to-end"],
			["hold", 3300],
			["slide", 0, "to-end"],
			["hold", 3300],
		],
	},
	// A lock that never answers: waiting, then the failure where the handle was left.
	failure: {
		theme: "light",
		sliders: [lockSlider],
		states: { "lock.front_door": "locked" },
		silent: true,
		steps: [
			["hold", 500],
			["slide", 0, "to-end"],
			["hold", 5600],
		],
	},
	// Let go too early: the handle springs back and nothing happens.
	"release-early": {
		theme: "dark",
		sliders: [lockSlider],
		states: { "lock.front_door": "locked" },
		steps: [
			["hold", 400],
			["slide", 0, 0.6],
			["hold", 1200],
		],
	},
};

const pageHtml = (t) => `<!doctype html><meta charset=utf-8>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500&display=swap">
<style>
	body { margin: 0; padding: 12px; background: ${t.bg}; font-family: Roboto, system-ui, sans-serif;
		--primary-background-color: ${t.bg}; --card-background-color: ${t.card}; --primary-text-color: ${t.ink};
		--secondary-text-color: ${t.muted}; --primary-color: #03a9f4; --divider-color: ${t.divider}; --error-color: #db4437;
			/* Home Assistant's state colours (src/resources/theme/color/color.globals.ts) */
			--state-lock-locked-color: #4caf50; --state-lock-unlocked-color: #f44336;
			--state-lock-locking-color: #ff9800; --state-lock-unlocking-color: #ff9800;
			--state-cover-active-color: #2196f3; --state-inactive-color: #9e9e9e; }
	ha-card { display: block; background: ${t.card}; border-radius: 12px; border: 1px solid ${t.divider}; }
	ha-card > .card-content { padding: 16px; }
</style>`;

async function recordScene(browser, name, scene) {
	const page = await browser.newPage({
		viewport: { width: WIDTH, height: 200 },
		deviceScaleFactor: SCALE,
	});
	await page.setContent(pageHtml(THEMES[scene.theme]));
	await page.evaluate((icons) => {
		customElements.define(
			"ha-icon",
			class extends HTMLElement {
				set icon(v) {
					this._icon = v;
					this.render();
				}
				get icon() {
					return this._icon;
				}
				connectedCallback() {
					if (Object.hasOwn(this, "icon")) {
						const v = this.icon;
						delete this.icon;
						this.icon = v;
					}
					this.render();
				}
				render() {
					const d = icons[this._icon];
					this.style.display = "inline-flex";
					this.innerHTML = d
						? `<svg viewBox="0 0 24 24" style="display:block;width:var(--mdc-icon-size,24px);height:var(--mdc-icon-size,24px);fill:currentColor"><path d="${d}"/></svg>`
						: "";
				}
			},
		);
		customElements.define("ha-card", class extends HTMLElement {});
		customElements.define("ha-state-icon", class extends HTMLElement {});
	}, ICONS);
	await page.addScriptTag({ content: bundle, type: "module" });
	await page.evaluate(
		async ({ scene, answers }) => {
			await document.fonts.ready;
			const states = { ...scene.states };
			const hass = () => ({
				states: Object.fromEntries(
					Object.entries(states).map(([id, state]) => [
						id,
						{ entity_id: id, state, attributes: {} },
					]),
				),
				formatEntityState: (s) => s.state[0].toUpperCase() + s.state.slice(1),
			});
			const card = document.createElement("slide-confirm-card");
			card.setConfig({ type: "custom:slide-confirm-card", sliders: scene.sliders });
			card.hass = hass();
			document.body.append(card);
			card.addEventListener("hass-action", (e) => {
				if (scene.silent) return;
				const a = e.detail.config.tap_action;
				for (const [state, delay] of answers[a.perform_action] ?? []) {
					setTimeout(() => {
						states[a.target.entity_id] = state;
						card.hass = hass();
					}, delay);
				}
			});
			window.__slider = () => card.shadowRoot.querySelector("slide-confirm-slider");
			await card.updateComplete;
		},
		{ scene, answers: ANSWERS },
	);
	const height = await page.evaluate(() => Math.ceil(document.body.getBoundingClientRect().height));
	await page.setViewportSize({ width: WIDTH, height });

	const frames = [];
	const snap = async () => frames.push(await page.screenshot());
	const holdFor = async (ms) => {
		const end = Date.now() + ms;
		while (Date.now() < end) {
			await snap();
			await page.waitForTimeout(FRAME_MS);
		}
	};
	// A human-paced slide: ease in and out over ~700 ms, in the slider's current direction.
	const slide = async (from, to) => {
		const steps = 14;
		for (let i = 0; i <= steps; i++) {
			const t = i / steps,
				eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
			const p = to === "to-end" ? from + (1 - from) * eased : from + (to - from) * eased;
			await page.evaluate(
				({ type, p }) => {
					const s = window.__slider(),
						h = s.shadowRoot.querySelector(".handle"),
						t = s.shadowRoot.querySelector(".track");
					const r = t.getBoundingClientRect(),
						w = h.getBoundingClientRect().width;
					const rtl = s.shadowRoot.querySelector(".slider").classList.contains("rtl");
					const x = r.left + w / 2 + (rtl ? 1 - p : p) * (r.width - w);
					h.dispatchEvent(
						new PointerEvent(type, {
							clientX: x,
							pointerId: 1,
							pointerType: "touch",
							bubbles: true,
							composed: true,
							cancelable: true,
						}),
					);
				},
				{ type: i === 0 ? "pointerdown" : "pointermove", p },
			);
			await snap();
		}
		const end = to === "to-end" ? 1 : to;
		await page.evaluate(
			({ p }) => {
				const s = window.__slider(),
					h = s.shadowRoot.querySelector(".handle"),
					t = s.shadowRoot.querySelector(".track");
				const r = t.getBoundingClientRect(),
					w = h.getBoundingClientRect().width;
				const rtl = s.shadowRoot.querySelector(".slider").classList.contains("rtl");
				h.dispatchEvent(
					new PointerEvent("pointerup", {
						clientX: r.left + w / 2 + (rtl ? 1 - p : p) * (r.width - w),
						pointerId: 1,
						pointerType: "touch",
						bubbles: true,
						composed: true,
						cancelable: true,
					}),
				);
			},
			{ p: end },
		);
		await snap();
	};
	for (const [kind, a, b] of scene.steps) {
		if (kind === "hold") await holdFor(a);
		if (kind === "slide") await slide(a, b);
	}
	await page.close();

	// Encode: one palette for the whole GIF, built from a sample of frames.
	const decoded = frames.map((buf) => PNG.sync.read(buf));
	const { width, height: h } = decoded[0];
	const sample = new Uint8Array(width * h * 4 * Math.min(8, decoded.length));
	decoded
		.filter((_, i) => i % Math.ceil(decoded.length / 8) === 0)
		.slice(0, 8)
		.forEach((png, i) => sample.set(png.data, i * width * h * 4));
	const palette = quantize(sample, 128);
	const gif = GIFEncoder();
	decoded.forEach((png, i) => {
		const last = i === decoded.length - 1;
		gif.writeFrame(applyPalette(png.data, palette), width, h, {
			palette,
			delay: last ? 1500 : FRAME_MS + 15,
		});
	});
	gif.finish();
	writeFileSync(`img/${name}.gif`, gif.bytes());
	return { name, frames: frames.length, kb: Math.round(gif.bytes().length / 1024) };
}

const browser = await chromium.launch();
const only = process.argv.slice(2);
for (const [name, scene] of Object.entries(SCENES)) {
	if (only.length && !only.includes(name)) continue;
	console.log(await recordScene(browser, name, scene));
}
await browser.close();
