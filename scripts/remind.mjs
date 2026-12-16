// Sends the morning and evening reminders. Run hourly by .github/workflows/remind.yml.
// Each phone is one repository secret named REMIND_<something>, holding the code the app shows in Settings.
// The push carries only "morning" or "evening"; the phone works out what is still to log from its own data.
import { pathToFileURL } from "node:url";

/** Which reminder, if any, is due for a phone at this moment, in the phone's own time zone. */
export function due(device, now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: device.tz || "Europe/Ljubljana", hour: "numeric", hourCycle: "h23" }).format(now));
  return hour === device.morning ? "morning" : hour === device.evening ? "evening" : null;
}

/** The phones in the secrets, with a readable error for a code that was pasted wrongly. */
export function devices(secrets) {
  return Object.entries(secrets).filter(([k]) => k.startsWith("REMIND_")).map(([name, v]) => {
    try { const d = JSON.parse(v); if (!d.sub?.endpoint || !Number.isInteger(d.morning) || !Number.isInteger(d.evening)) throw new Error(); return { name, ...d }; }
    catch { return { name, bad: true }; }
  });
}

async function main() {
  const webpush = await import("web-push");
  const secrets = JSON.parse(process.env.SECRETS || "{}"), force = process.env.SLOT === "morning" || process.env.SLOT === "evening" ? process.env.SLOT : null;
  if (!process.env.VAPID_PUBLIC_KEY || !secrets.VAPID_PRIVATE_KEY) throw new Error("Add the VAPID_PUBLIC_KEY variable and the VAPID_PRIVATE_KEY secret first (README, Reminders).");
  webpush.setVapidDetails("https://maestroxiv.github.io/tracker/", process.env.VAPID_PUBLIC_KEY, secrets.VAPID_PRIVATE_KEY);
  const list = devices(secrets), problems = [];
  if (!list.length) console.log("No REMIND_ secrets yet: nothing to send.");
  for (const d of list) {
    if (d.bad) { problems.push(`${d.name} does not hold a code from the app. Copy it again from Settings, Reminders.`); continue; }
    const slot = force ?? due(d);
    if (!slot) { console.log(`${d.name}: nothing due`); continue; }
    try { await webpush.sendNotification(d.sub, JSON.stringify({ slot }), { TTL: 3 * 3600, urgency: "normal" }); console.log(`${d.name}: sent ${slot}`); }
    catch (e) { problems.push(e.statusCode === 404 || e.statusCode === 410 ? `${d.name}: the phone no longer accepts reminders (turned off or reinstalled). Turn reminders on again in the app and replace the secret, or delete it.` : `${d.name}: ${e.statusCode ?? ""} ${e.body || e.message}`); }
  }
  for (const p of problems) console.log(`::error::${p}`);
  if (problems.length) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
