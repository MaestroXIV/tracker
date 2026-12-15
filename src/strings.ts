/** Every text in the app, so a Slovenian version can be added as a second object. */
export const S = {
  locale: "en-GB",
  app: "G&H Track", gregor: "Gregor", hana: "Hana", none: "–", yes: "Yes", no: "No", save: "Save", cancel: "Cancel", done: "Done", close: "Close", back: "Back",
  ofFive: "of 5", daysInSeven: "days in 7", inSevenDays: "in 7 days", average: "average",
  unitInSevenDays: (u: string) => `${u} in 7 days`, unitADay: (u: string) => `${u} a day`,
  days: (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)} ${n === 1 ? "day" : "days"}`,
  noChange: "No change", vsBefore: "vs week before", nothingYet: "Nothing logged yet",
  nav: { home: "Home", compare: "Compare", log: "Log", review: "Review", goals: "Goals", settings: "Settings", main: "Main" },
  start: {
    title: "Who uses this phone?", intro: "Entries are saved on the device first. Connect Google Drive later to sync them.",
    demo: "Look around with sample data", privateTitle: "What should stay private?", privateIntro: (o: string) => `Private trackers are stored only in your own Google Drive. ${o} sees all the others. You can change this later in Settings.`, begin: "Start",
  },
  demo: { banner: "Sample data", leave: "Leave" },
  chip: { reconnect: "Reconnect Drive", offline: "Offline", failed: "Sync problem", storage: "Not saved on this device" },
  home: {
    fasting: "Fasting", eating: "Eating", overnight: "overnight fast", sofar: "fasting so far", usually: (x: string) => `usually ${x}`, since: (x: string) => `Since ${x}`, to: (a: string, b: string) => `${a} to ${b}`,
    dialEmpty: "Log your first and last meal to see your fast here.", dialLabel: (f: string) => `24-hour dial. ${f}. Thin rings show the eating windows of the last seven days.`, ratings: (n: string) => `${n} ratings`,
    todo: "Still to log today", allDone: "Everything for today is logged.", noTarget: "No target", empty: (n: string) => `${n} has not shared anything yet.`, toTarget: (x: string) => `${x} to target`, reached: "Target reached",
    sleepNote: "Hours a night, deep sleep at the base", target: "Target", limit: "Limit", today: "Today",
    level: (p: number) => `${p}% of target`,
  },
  log: {
    title: "Log", today: "Today", yesterday: "Yesterday", previous: "Previous day", next: "Next day", pick: "Choose a day", morning: "Morning", day: "During the day", evening: "Evening",
    optional: "optional", now: "Now", hours: "hours", minutes: "min", add: "Add", amount: "Amount", total: "Total", correct: "Correct total", clear: "Clear", saved: "Every change is saved straight away.", outside: (a: number, b: number) => `Enter a value from ${a} to ${b}.`, bad: "Enter a number.", onlyPrivate: "Private",
    plus: (n: number) => `+${n}`, rate: (n: number, max: number) => `${n} of ${max}`,
  },
  detail: {
    range: (n: number) => `${n} d`, rangeLabel: (n: number) => `${n} days`, rolling: "7-day average", rollingSum: "7-day total", target: "Target", limit: "Limit", weekly: "Weeks", monthly: "Months", mean: "Mean", min: "Min", max: "Max", total: "Total", logged: "Days", week: "Week", month: "Month", yesDays: "Yes days",
    perWeek: "Days per week", edit: "Edit this day", calendar: "Calendar", notFound: "This tracker is not available on this device.", drag: "Touch the chart to read a day.", lastValue: "Latest",
  },
  compare: {
    title: "Compare", first: "First", second: "Second", lag: "Shift by one day", lagNote: (a: string, b: string) => `${a} the day before, against ${b} on the day.`, together: "Over time", ownScale: "Each line uses its own scale, so compare shapes, not heights.",
    scatter: "Day by day", r: "Correlation", n: (n: number) => `${n} paired days`, small: (n: number) => `Only ${n} paired days. That is too few to read anything into it; wait for at least 20.`, undef: "One of the two never changes in this period, so there is no correlation to compute.",
    weak: "No clear link.", pos: "They tend to rise together.", neg: "When one rises, the other tends to fall.", cause: "A link does not show that one causes the other.", need: "Log two trackers to compare them.",
  },
  review: {
    title: "Weekly review", prev: "Previous week", next: "Next week", full: "Against the week before.", partial: (a: string) => `So far this week, against the same days last week (Monday to ${a}).`, partialOne: "So far this week, against last Monday.",
    last: "Last week", met: "On target", notMet: "Off target", soFar: "So far",
  },
  goals: {
    title: "Goals", set: "Set a goal", edit: "Edit", remove: "Remove goal", atLeast: "At least", atMost: "At most", by: "By (optional)", start: "Starting from", value: "Goal", none: "No goal yet",
    meaning: { weekSum: "total in 7 days", weekCount: "days in 7", mean: "7-day average" }, reach: (a: string, v: string) => `${a} ${v}`, byDate: (d: string) => `by ${d}`, now: (v: string) => `Now ${v}`,
  },
  settings: {
    title: "Settings", drive: "Google Drive", connect: "Connect Google Drive", connecting: "Waiting for Google…", reconnect: "Reconnect", syncNow: "Sync now", offNote: "Entries are saved only on this device until you connect.",
    state: { off: "Not connected", idle: "Up to date", syncing: "Syncing…", expired: "Access has expired. Reconnect to sync.", offline: "Offline. Changes are kept and sent later.", error: "Sync failed. Changes are kept and tried again." } as Record<string, string>,
    wrong: (a: string, b: string) => `This Google account holds ${a}'s data. Connect with ${b}'s account.`, account: (a: string) => `Connected as ${a}`, pending: (n: number) => `${n} ${n === 1 ? "change" : "changes"} not in Drive yet`, last: (t: string) => `Last synced ${t}`,
    openPrivate: "Open private sheet", openShared: "Open shared sheet",
    share: "Share with Hana", shareNote: "Google emails her a link. She opens it once on a computer and picks the shared sheet.", email: "Hana's Google address", send: "Share and send email", sent: "Shared. Google is sending the email.", shareMail: (l: string) => `Open this once on a computer to connect the shared tracker sheet: ${l}`, badEmail: "Enter an email address.",
    joinTitle: "Connect the shared sheet", joinNote: "Connect with your own Google account, then choose the one file Google shows you. You only do this once.", joinStep: "Choose the shared sheet", joined: "Connected. You can now use the app on your phone.", joinWait: "The shared sheet is not connected yet. Open the link from Gregor's email once on a computer.", joinFail: "The sheet was not chosen. Try again.",
    trackers: "Trackers", addTracker: "Add tracker", up: "Move up", down: "Move down", edit: "Edit", archive: "Archive", restore: "Restore", archived: "Archived", private: "Private", shared: "Shared",
    privateNote: "Making a tracker private moves its rows to your own sheet and removes it from the other phone at its next sync. Google keeps old versions of the shared sheet, so earlier values can still be found in its version history.",
    appearance: "Appearance", auto: "Automatic", light: "Light", dark: "Dark", data: "Data", csv: "Export everything as CSV", demo: "Open sample data", reset: "Remove data from this device", resetAsk: "Remove all entries from this device? What is already in Google Drive stays there.", resetPending: (n: number) => `${n} ${n === 1 ? "change has" : "changes have"} not reached Google Drive and would be lost.`, resetYes: "Remove",
    privacy: "Privacy policy", failConnect: "Google did not give access. Try again.", failScope: "Tracker needs the Drive permission. Connect again and tick the box.", failPopup: "The browser blocked Google's window. Allow pop-ups for this site and try again.", failLoad: "Google's sign-in did not load. Check the connection.",
  },
  form: {
    add: "New tracker", edit: "Edit tracker", name: "Name", colour: "Colour", fields: "Values to log", addField: "Add a value", fieldName: "Name", type: "Type", unit: "Unit", when: "Time of day", optional: "Optional", agg: "Over a week", aggMean: "Average", aggSum: "Total", remove: "Remove", needName: "Enter a name.", needField: "Every value needs a name.", primary: "Shown on Home", keep: "Existing values keep their type, so older entries stay readable.",
    types: { number: "Number", duration: "Duration (min)", time: "Time of day", rating: "Rating 1 to 5", yesno: "Yes or no" },
  },
};
