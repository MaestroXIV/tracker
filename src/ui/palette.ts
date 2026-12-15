/** One colour per tracker. Each has a filled and an unfilled tile shade, text that reads on both, and a chart colour. */
export interface Tone { fill: string; pale: string; ink: string; mark: string; chart: string }
const mix = (a: string, b: string, t: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b);
  return "#" + A.map((x, i) => Math.round(x + (B[i] - x) * t).toString(16).padStart(2, "0")).join("");
};
const LIGHT: Record<string, [string, string, string, string, string?]> = {
  blue: ["#9dbdff", "#d5e3ff", "#0f2a66", "#1f4fc0"], violet: ["#c6b0ff", "#e8dfff", "#321a74", "#5f38c4"], red: ["#ff9fae", "#ffdde2", "#6a0e22", "#be2040"],
  yellow: ["#ffd35c", "#ffefc0", "#4d3500", "#8a5c00"], orange: ["#ffb27a", "#ffe3cd", "#5e2600", "#b04705", "#d96a10"], cyan: ["#7fdcf2", "#d0f3fb", "#07414f", "#0a7793"],
  lime: ["#cfe07a", "#eef5cb", "#333d05", "#5f6f0c"], green: ["#83dcb3", "#cff3e2", "#0a4630", "#14744f"], pink: ["#f7a8e2", "#fde0f6", "#5c1052", "#a52f8a"],
  sand: ["#dcc3a1", "#f3e8d8", "#44300f", "#80602f"], slate: ["#b3c2d1", "#e2e9f0", "#1f3143", "#48617a"], teal: ["#7fd3cb", "#d2f1ee", "#073f3a", "#13716a"],
};
const DARK: Record<string, string> = {
  blue: "#86b1ff", violet: "#b6a2ff", red: "#ff8f9d", yellow: "#ffd058", orange: "#ffac66", cyan: "#62d3ef", lime: "#c3d966", green: "#66d9a9", pink: "#f59adf", sand: "#e2c69e", slate: "#b0c4d8", teal: "#72d6cc",
};
export const COLOURS = Object.keys(LIGHT);
const NIGHT = "#0b1c2e";
export function tone(colour: string, dark: boolean): Tone {
  const key = colour in LIGHT ? colour : "blue";
  if (dark) { const f = DARK[key]; return { fill: f, pale: mix(f, NIGHT, 0.27), ink: NIGHT, mark: mix(f, NIGHT, 0.72), chart: f }; }
  const [fill, pale, ink, mark, chart] = LIGHT[key];
  return { fill, pale, ink, mark, chart: chart ?? mark };
}
/** Five steps of one hue for ratings, from faint to full. */
export const step = (t: Tone, v: number, track: string) => mix(track, t.chart, [0, 0.14, 0.34, 0.56, 0.79, 1][Math.max(0, Math.min(5, Math.round(v)))]);
export const half = (t: Tone, card: string, dark: boolean) => (dark ? mix(t.fill, card, 0.5) : t.fill);
export const NEUTRAL = { light: { bg: "#dfe9ef", card: "#f9fcfd", track: "#cbdae3" }, dark: { bg: NIGHT, card: "#13293f", track: "#1b354e" } };
