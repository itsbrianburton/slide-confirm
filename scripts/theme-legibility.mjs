// Prompt-text legibility of every theme on Home Assistant's default light and dark themes.
// Renders each slider with and without its text, takes the glyph pixels (those that differ
// most) and the background behind them, and reports their contrast. Text needs 4.5:1
// (WCAG 1.4.3). `arrows` draws arrow glyphs instead of text, so it reads low here by design.
//
//   npm run build && node scripts/theme-legibility.mjs [dist/slide-confirm.js]
//   PHASE=confirmed node scripts/theme-legibility.mjs   # the confirmed state instead
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
const js = readFileSync(process.argv[2] ?? "dist/slide-confirm.js", "utf8");
const THEMES = [
	undefined,
	"ios",
	"minimal",
	"glow",
	"glass",
	"tonal",
	"sunrise",
	"outline",
	"soft",
	"arrows",
	"mono",
	"hazard",
	"aurora",
	...(process.argv[3] ? process.argv[3].split(",") : []),
];
const HA = {
	light:
		"--primary-background-color:#fafafa;--card-background-color:#fff;--primary-text-color:#212121;--secondary-text-color:#727272;--primary-color:#03a9f4;--divider-color:rgba(0,0,0,.12)",
	dark: "--primary-background-color:#111;--card-background-color:#1c1c1c;--primary-text-color:#e1e1e1;--secondary-text-color:#9b9b9b;--primary-color:#03a9f4;--divider-color:rgba(225,225,225,.12)",
};
const lum = ([r, g, b]) => {
	const f = (c) => {
		c /= 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	};
	return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a, b) => {
	const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
	return (x + 0.05) / (y + 0.05);
};
const browser = await chromium.launch();
const rows = [];
for (const mode of ["light", "dark"])
	for (const theme of THEMES) {
		const page = await browser.newPage({
			viewport: { width: 520, height: 140 },
			deviceScaleFactor: 2,
		});
		await page.setContent(
			`<style>body{margin:0;padding:20px;background:var(--card-background-color);font-family:sans-serif;${HA[mode]}}</style>`,
		);
		await page.addScriptTag({ content: js, type: "module" });
		await page.evaluate((ph) => (window.__phase = ph), process.env.PHASE || "rest");
		const box = await page.evaluate(async (theme) => {
			const c = document.createElement("slide-confirm-card");
			c.setConfig({
				...(theme ? { theme } : {}),
				sliders: [
					{
						show_header: false,
						text_unconfirmed: "Slide to unlock",
						text_confirmed: "Unlocked",
						reset_delay: 1e9,
						confirm_action: { action: "none" },
					},
				],
			});
			document.body.append(c);
			await c.updateComplete;
			const s = c.shadowRoot.querySelector("slide-confirm-slider");
			await s.updateComplete;
			const st = document.createElement("style");
			st.textContent = "*,*::before,*::after{animation:none!important;transition:none!important}";
			s.shadowRoot.append(st);
			if (window.__phase === "confirmed") {
				const h = s.shadowRoot.querySelector(".handle");
				for (let i = 0; i < 12; i++)
					h.dispatchEvent(
						new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }),
					);
				await s.updateComplete;
				await new Promise((r) => setTimeout(r, 50));
			}
			const t = s.shadowRoot.querySelector(".text");
			const r = t.getBoundingClientRect();
			// The text's own colour, when it is a plain colour (not a gradient clipped to the
			// glyphs): measuring that against the pixels behind it gives the WCAG figure.
			// Averaging glyph pixels instead counts anti-aliased edges and understates it.
			const cs = getComputedStyle(t);
			const fill = cs.webkitTextFillColor || cs.color;
			const nums = (c) => (c.match(/-?\d*\.?\d+(e-?\d+)?/g) || []).map(Number);
			const v = nums(fill);
			const scale = fill.startsWith("color(") ? 255 : 1;
			const alpha = (v.length > 3 ? v[3] : 1) * Number(cs.opacity);
			window.__ink =
				cs.backgroundClip === "text" || alpha === 0
					? null
					: { rgb: v.slice(0, 3).map((x) => x * scale), alpha };
			const h = s.shadowRoot.querySelector(".handle").getBoundingClientRect();
			if (window.__phase === "confirmed") {
				const tr = s.shadowRoot.querySelector(".track").getBoundingClientRect();
				window.__text = t;
				return {
					x: tr.left + 12,
					y: tr.top + tr.height * 0.3,
					width: h.left - tr.left - 24,
					height: tr.height * 0.4,
				};
			}
			window.__text = t;
			const left = window.__phase === "confirmed" ? r.left + 8 : Math.max(r.left, h.right + 4);
			return {
				x: left,
				y: r.top + r.height * 0.3,
				width: r.right - left - 8,
				height: r.height * 0.4,
			};
		}, theme);
		const clip = {
			x: box.x,
			y: box.y,
			width: Math.max(10, box.width),
			height: Math.max(6, box.height),
		};
		const withText = await page.screenshot({ clip });
		await page.evaluate(() => {
			window.__text.style.visibility = "hidden";
		});
		const noText = await page.screenshot({ clip });
		const res = await page.evaluate(
			async ([a, b]) => {
				const load = async (b64) => {
					const i = new Image();
					i.src = "data:image/png;base64," + b64;
					await i.decode();
					const c = document.createElement("canvas");
					c.width = i.width;
					c.height = i.height;
					const x = c.getContext("2d");
					x.drawImage(i, 0, 0);
					return x.getImageData(0, 0, i.width, i.height).data;
				};
				const A = await load(a),
					B = await load(b);
				const px = [];
				for (let i = 0; i < A.length; i += 4) {
					const d =
						Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]);
					px.push([d, [A[i], A[i + 1], A[i + 2]], [B[i], B[i + 1], B[i + 2]]]);
				}
				px.sort((p, q) => q[0] - p[0]);
				const top = px.slice(0, Math.max(1, Math.floor(px.length * 0.04)));
				const avg = (k) => [0, 1, 2].map((j) => top.reduce((s, p) => s + p[k][j], 0) / top.length);
				return { glyph: avg(1), bg: avg(2) };
			},
			[withText.toString("base64"), noText.toString("base64")],
		);
		const ink = await page.evaluate(() => window.__ink);
		// Plain-colour text: its colour (composited by its alpha) over the measured background.
		if (ink) res.glyph = ink.rgb.map((c, i) => ink.alpha * c + (1 - ink.alpha) * res.bg[i]);
		rows.push({
			mode,
			theme: theme ?? "(classic)",
			contrast: +ratio(res.glyph, res.bg).toFixed(2),
			glyph: res.glyph.map(Math.round).join(","),
			behind: res.bg.map(Math.round).join(","),
		});
		await page.close();
	}
await browser.close();
for (const r of rows)
	console.log(
		`${r.mode.padEnd(5)} ${r.theme.padEnd(10)} ${String(r.contrast).padStart(5)}:1 ${r.contrast < 3 ? "ILLEGIBLE" : r.contrast < 4.5 ? "weak" : ""}` +
			(process.env.DEBUG ? `  glyph ${r.glyph} behind ${r.behind}` : ""),
	);
