// Browser check against the built app and an in-memory Google. Usage: npm run build && node test/e2e.mjs [screenshot dir]
import { chromium } from "playwright-core";
import { preview } from "vite";
import { FakeGoogle } from "./fakeGoogle.ts";

const out = process.argv[2], g = new FakeGoogle(), errors = [];
const server = await preview({ preview: { port: 4173 }, logLevel: "error" }), A = "http://localhost:4173/tracker/";
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome" });
let failed = 0;
const ok = (what, cond, extra = "") => { if (!cond) failed++; console.log(cond ? "  ok " : "FAIL ", what, cond ? "" : extra); };

const GIS = (who) => `window.google={accounts:{oauth2:{hasGrantedAllScopes:()=>true,initTokenClient:c=>({requestAccessToken:()=>{
  if(!navigator.userActivation.isActive) return setTimeout(()=>c.error_callback({type:'popup_failed_to_open'}),20);
  setTimeout(()=>c.callback({access_token:${JSON.stringify(who)},expires_in:3599}),20)}})}}}`;
const PICKER = (who) => `window.gapi={load:(n,o)=>{google.picker={ViewId:{SPREADSHEETS:1},Action:{PICKED:'picked',CANCEL:'cancel'},DocsView:class{setFileIds(i){this.i=i;return this}},
  PickerBuilder:class{addView(v){this.v=v;return this}setAppId(a){window.__app=a;return this}setOAuthToken(t){this.t=t;return this}setOrigin(){return this}setCallback(f){this.f=f;return this}build(){return{setVisible:()=>fetch('https://www.googleapis.com/pick/'+this.v.i+'/'+this.t).then(()=>this.f({action:'picked',docs:[{id:this.v.i}]}))}}}};o.callback()}}`;
async function phone(who, opt = {}) {
  const c = await browser.newContext({ viewport: { width: 380, height: 800 }, deviceScaleFactor: 1.5, serviceWorkers: opt.sw ? "allow" : "block", timezoneId: "Europe/Ljubljana", ...opt });
  await c.route("https://accounts.google.com/**", (r) => r.fulfill({ body: GIS(who), contentType: "text/javascript" }));
  await c.route("https://apis.google.com/**", (r) => r.fulfill({ body: PICKER(who), contentType: "text/javascript" }));
  await c.route(/https:\/\/(www|sheets)\.googleapis\.com\/.*/, (r) => {
    const q = r.request(), headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (q.method() === "OPTIONS") return r.fulfill({ status: 200, headers });
    const pick = /\/pick\/([^/]+)\/(.+)$/.exec(q.url());
    if (pick) { g.pick(pick[1], pick[2]); return r.fulfill({ status: 200, headers, json: {} }); }
    const { status, data } = g.handle(q.url(), q.method(), q.postDataJSON?.() ?? undefined, (q.headers().authorization ?? "").replace("Bearer ", ""));
    return r.fulfill({ status, headers, json: data });
  });
  const p = await c.newPage();
  p.on("pageerror", (e) => errors.push(`${who}: ${e.message}`));
  p.on("console", (m) => m.type() === "error" && !/ERR_INTERNET_DISCONNECTED|Failed to load/.test(m.text()) && errors.push(`${who}: ${m.text()}`));
  return { c, p };
}
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const until = async (f, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await f()) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
const tap = (p, name, role = "button") => p.getByRole(role, { name, exact: true }).first().click();

try {
  console.log("Demo screens");
  for (const scheme of ["light", "dark"]) {
    const { c, p } = await phone("demo", { colorScheme: scheme });
    for (const [name, hash] of [["home", "#/"], ["log", "#/log"], ["sleep", "#/t/gregor.sleep"], ["workout", "#/t/gregor.workout"], ["eating", "#/t/gregor.eating"], ["bridge", "#/t/gregor.bridge"], ["compare", "#/compare"], ["review", "#/review"], ["goals", "#/goals"], ["settings", "#/settings"]]) {
      await p.goto(`${A}?demo${hash}`); await p.locator("main h1").waitFor(); await p.waitForTimeout(700);
      ok(`${name} ${scheme} fits 380 px`, (await wide(p)) <= 0, await wide(p));
      if (out) await p.screenshot({ path: `${out}/${name}-${scheme}.png`, fullPage: true });
    }
    await c.close();
  }
  const d = await phone("demo", { viewport: { width: 1280, height: 900 } });
  await d.p.goto(`${A}?demo#/`); await d.p.locator(".tile").first().waitFor(); await d.p.waitForTimeout(600);
  ok("desktop fits", (await wide(d.p)) <= 0); if (out) await d.p.screenshot({ path: `${out}/desktop.png`, fullPage: true });
  await d.c.close();

  console.log("Gregor, first day, not connected");
  const G = await phone("gregor", { sw: true });
  await G.p.goto(A); if (out) await G.p.screenshot({ path: `${out}/start.png` });
  await tap(G.p, "Gregor"); await G.p.locator(".tile").first().waitFor();
  if (out) { await G.p.waitForTimeout(300); await G.p.screenshot({ path: `${out}/empty.png`, fullPage: true }); }
  await G.p.goto(`${A}#/log`);
  await G.p.locator('[aria-labelledby="gregor.weight.kg-l"]').fill("82,7");
  await G.p.getByLabel("hours", { exact: true }).fill("7"); await G.p.locator('#log-gregor\\.sleep\\.morning').getByLabel("min", { exact: true }).fill("12");
  const work = G.p.locator("#log-gregor\\.workout\\.day"); await work.getByRole("button", { name: "+30" }).click(); await work.getByRole("button", { name: "+15" }).click();
  const food = G.p.locator("#log-gregor\\.spending\\.day"); const groc = food.locator('[aria-labelledby="gregor.spending.groceries-l"]');
  await groc.fill("12,50"); await food.getByRole("button", { name: "Add" }).nth(1).click(); await groc.fill("7.5"); await groc.press("Enter"); await groc.fill("3"); await groc.blur();
  await G.p.locator("#log-gregor\\.eating\\.day input").fill("12:05");
  await G.p.locator("#log-gregor\\.water\\.evening").getByRole("button", { name: "4 of 5" }).click();
  await G.p.locator("#log-gregor\\.bridge\\.evening").getByRole("button", { name: "Yes" }).click();
  ok("spending adds up", /€23/.test(await food.innerText()), await food.innerText());
  const weightBox = G.p.locator('[aria-labelledby="gregor.weight.kg-l"]'); await weightBox.fill("8270"); await weightBox.blur();
  ok("impossible weight is refused", /from 20 to 300/.test(await G.p.locator("#log-gregor\\.weight\\.morning").innerText()));
  await G.p.reload(); await G.p.locator("#log-gregor\\.workout\\.day").waitFor();
  ok("values survive a reload", (await weightBox.inputValue()) === "82.7" && (await work.locator("input").inputValue()) === "45" && (await G.p.getByLabel("hours", { exact: true }).inputValue()) === "7", await weightBox.inputValue());

  console.log("Connect and sync");
  await G.p.goto(`${A}#/settings`); await tap(G.p, "Connect Google Drive");
  ok("two sheets created", await until(() => g.files.length === 2)); ok("all rows arrive", await until(() => g.rows("shared", "gregor").length === 7), g.files.length && g.rows("shared", "gregor").length);
  const rows = g.rows("shared", "gregor").map((r) => r.slice(1, 4).join(" "));
  ok("sheet is readable", ["gregor.weight kg 82.7", "gregor.eating first 12:05", "gregor.bridge played yes", "gregor.spending groceries 23", "gregor.workout minutes 45"].every((x) => rows.includes(x)), rows);
  await G.p.getByText("Share with Hana").click(); await G.p.getByLabel("Hana's Google address").fill("hana@example.com"); await tap(G.p, "Share and send email"); await G.p.getByText("Shared. Google is sending").waitFor();

  console.log("Offline");
  await G.p.waitForFunction(() => navigator.serviceWorker.controller !== null); await G.c.setOffline(true); await G.p.goto(`${A}#/log`); await G.p.reload();
  await G.p.locator("#log-gregor\\.water\\.evening").getByRole("button", { name: "5 of 5" }).click(); await G.p.waitForTimeout(3500);
  ok("opens and logs offline", !g.rows("shared", "gregor").some((r) => r[1] === "gregor.water" && r[3] === 5)); await G.c.setOffline(false);
  ok("sent when back online", await until(() => g.rows("shared", "gregor").some((r) => r[1] === "gregor.water" && r[3] === 5)));

  console.log("Hana joins: once on a computer, then on her phone");
  const link = g.mails[0].split(": ")[1], J = await phone("hana", { viewport: { width: 1200, height: 800 } });
  await J.p.goto(link); await tap(J.p, "Connect Google Drive"); await tap(J.p, "Choose the shared sheet"); await J.p.getByText("Connected. You can now").waitFor();
  ok("computer keeps no access", (await J.p.evaluate(() => Object.keys(localStorage).join())) === ""); await J.c.close();
  const H = await phone("hana"); await H.p.goto(A); await tap(H.p, "Hana"); await H.p.getByRole("switch", { name: "Sex: Private" }).check(); if (out) await H.p.screenshot({ path: `${out}/private.png`, fullPage: true }); await tap(H.p, "Start");
  await H.p.goto(`${A}#/log`); await H.p.locator("#log-hana\\.sex\\.evening").getByRole("button", { name: "Yes" }).click(); await H.p.locator("#log-hana\\.water\\.evening").getByRole("button", { name: "2 of 5" }).click();
  await H.p.goto(`${A}#/settings`); await tap(H.p, "Connect Google Drive"); ok("third sheet created", await until(() => g.files.length === 3 && g.rows("private", "hana").length === 1));
  ok("private value is not in the shared sheet", await until(() => g.rows("shared", "gregor").some((r) => r[1] === "hana.water")) && !JSON.stringify(g.files.find((f) => f.props.role === "shared").tabs.get(1).rows).includes("hana.sex"));
  await H.p.goto(`${A}#/`); await tap(H.p, "Gregor"); ok("Hana sees Gregor's values", await until(async () => /82\.7/.test(await H.p.locator(".tiles").innerText())));
  await G.p.reload(); await G.p.goto(`${A}#/`); await tap(G.p, "Hana"); ok("Gregor sees Hana's water but not Sex", await until(async () => { const t = await G.p.locator("main").innerText(); return /Water/.test(t) && !/Sex/.test(t); }));

  console.log("Expired access");
  await G.p.evaluate(() => { const k = "household-tracker.token", t = JSON.parse(localStorage[k]); t.exp = Date.now() - 1; localStorage[k] = JSON.stringify(t); }); await G.p.goto(`${A}#/log`); await G.p.reload();
  await G.p.getByRole("button", { name: "Reconnect Drive" }).waitFor(); await G.p.locator("#log-gregor\\.water\\.evening").getByRole("button", { name: "3 of 5" }).click();
  if (out) await G.p.screenshot({ path: `${out}/chip.png` });
  ok("still logs while expired", (await G.p.locator("#log-gregor\\.water\\.evening").getByRole("button", { name: "3 of 5" }).getAttribute("aria-pressed")) === "true");
  await tap(G.p, "Reconnect Drive"); ok("one tap reconnects and sends", await until(() => g.rows("shared", "gregor").some((r) => r[1] === "gregor.water" && r[3] === 3)));

  console.log("Settings and goals");
  await G.p.goto(`${A}#/goals`); await G.p.locator(".goal").nth(0).getByRole("button", { name: "Set a goal" }).click(); await G.p.getByRole("textbox", { name: /^Goal/ }).fill("80"); await G.p.getByLabel(/^Starting from/).fill("85"); await tap(G.p, "Save");
  ok("goal saved", /At most 80 kg/.test(await G.p.locator(".goal").nth(0).innerText()), await G.p.locator(".goal").nth(0).innerText());
  await G.p.goto(`${A}#/settings`); await tap(G.p, "Add tracker"); await G.p.getByLabel("Name", { exact: true }).fill("Čitanje"); await G.p.getByLabel("Type").selectOption("duration"); await tap(G.p, "Save");
  await G.p.goto(`${A}#/log`); ok("new tracker can be logged", (await G.p.getByRole("heading", { name: "Čitanje" }).count()) === 1);
  const dl = G.p.waitForEvent("download"); await G.p.goto(`${A}#/settings`); await tap(G.p, "Export everything as CSV"); const fs = await import("node:fs"); const csv = fs.readFileSync(await (await dl).path(), "utf8");
  ok("CSV export", csv.includes("Gregor,Weight,Weight,82.7,kg,shared") && csv.includes("Hana,Water"), csv.slice(0, 300));

  console.log("Reminders");
  if (!process.env.VITE_VAPID_PUBLIC_KEY) throw new Error("Build with VITE_VAPID_PUBLIC_KEY set (any key from npx web-push generate-vapid-keys) to check reminders.");
  // Push needs a real profile: Chrome has no Push API in the throwaway contexts used above.
  const os = await import("node:os"), dir = fs.mkdtempSync(`${os.tmpdir()}/tracker-push-`);
  const R = await chromium.launchPersistentContext(dir, { executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", viewport: { width: 380, height: 800 }, timezoneId: "Europe/Ljubljana" });
  try {
    await R.grantPermissions(["notifications"], { origin: "http://localhost:4173" });
    // Subscribing asks Google's push service, which this check cannot reach, so the page gets a stand-in; the push itself goes through Chrome below.
    await R.addInitScript(() => { let sub = null; PushManager.prototype.getSubscription = async () => sub;
      PushManager.prototype.subscribe = async () => (sub = { endpoint: "https://fcm.googleapis.com/fcm/send/test", toJSON() { return { endpoint: this.endpoint, keys: { p256dh: "k", auth: "a" } }; }, unsubscribe: async () => { sub = null; return true; } }); });
    const p = R.pages()[0] ?? await R.newPage(); p.on("pageerror", (e) => errors.push(`push: ${e.message}`));
    await p.goto(A); await tap(p, "Gregor"); await p.locator(".tile").first().waitFor();
    await p.goto(`${A}#/log`); await p.locator('[aria-labelledby="gregor.weight.kg-l"]').fill("82"); await p.getByLabel("hours", { exact: true }).fill("7");
    await p.locator('[aria-labelledby="gregor.sleep.score-l"]').fill("80"); await p.locator('[aria-labelledby="gregor.sleep.score-l"]').blur();
    await p.goto(`${A}#/settings`); await p.locator("label.lab", { hasText: /^Evening/ }).locator("select").selectOption("22"); await tap(p, "Turn on reminders");
    const codeBox = p.getByLabel("This phone's code"), code = async () => { try { return JSON.parse(await codeBox.inputValue()); } catch { return null; } };
    ok("turning on shows the phone's code", await until(async () => (await code())?.evening === 22), await p.locator(".settings").innerText());
    ok("the code holds the push address and time zone", /^https:/.test((await code())?.sub?.endpoint) && (await code())?.tz === "Europe/Ljubljana", JSON.stringify(await code()));
    if (out) await p.locator("section", { hasText: "This phone's code" }).screenshot({ path: `${out}/reminders.png` });
    const cdp = await R.newCDPSession(p), ids = [];
    cdp.on("ServiceWorker.workerRegistrationUpdated", (e) => ids.push(...e.registrations.filter((r) => r.scopeURL === A).map((r) => r.registrationId)));
    await cdp.send("ServiceWorker.enable"); await until(() => ids.length > 0);
    const push = (slot) => cdp.send("ServiceWorker.deliverPushMessage", { origin: "http://localhost:4173", registrationId: ids[0], data: JSON.stringify({ slot }) });
    const shown = () => p.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => [n.title, n.body, n.data?.url]));
    await push("evening");
    ok("evening push lists what is still to log", await until(async () => (await shown()).some(([t, b]) => t === "Evening check-in" && /^Still to log: Workout, .* more\.$/.test(b) && !/Weight|Sleep/.test(b))), JSON.stringify(await shown()));
    ok("tapping it opens the log", (await shown()).some(([, , u]) => /#\/log\/\d{4}-\d\d-\d\d\/gregor\.workout\.day$/.test(u)), JSON.stringify(await shown()));
    await push("morning");
    ok("morning push knows the morning is logged", await until(async () => (await shown()).some(([t, b]) => t === "Good morning" && /morning is logged/.test(b))), JSON.stringify(await shown()));
    await tap(p, "Turn off"); ok("turning off removes the subscription", await until(async () => (await p.evaluate(async () => (await (await navigator.serviceWorker.ready).pushManager.getSubscription()) === null))));
  } finally { await R.close(); }
} catch (e) { failed++; console.log("FAIL  stopped:", e.message); }
ok("no errors in the page", errors.length === 0, errors.join("\n"));
await browser.close(); await server.close();
console.log(failed ? `${failed} failed` : "all passed"); process.exit(failed ? 1 : 0);
