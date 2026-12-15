/** Google sign-in in the browser. There is no server, so a token lasts about an hour and a new one needs a tap. */
declare const google: any;
declare const gapi: any;

// Public identifier, not a secret: it only works from the site addresses listed in the Google Cloud project.
export const CLIENT_ID = "613230715332-e9g0neiqnp5d2tt0cfb86g36h06paccq.apps.googleusercontent.com";
const SCOPE = "https://www.googleapis.com/auth/drive.file";
const KEY = "household-tracker.token";
interface Token { value: string; exp: number }

const script = (src: string) => new Promise<void>((ok, no) => {
  const s = document.createElement("script");
  s.src = src; s.async = true;
  s.onload = () => ok();
  s.onerror = () => { s.remove(); no(new Error("load")); };
  document.head.append(s);
});

export class Google {
  private token: Token | null = null;
  /** Access for the one-time join step only. It is never stored and never used to sync. */
  private guest: Token | null = null;
  private asGuest = false;
  private client: any = null;
  private loading: Promise<void> | null = null;
  private waiting: { ok: () => void; no: (e: Error) => void } | null = null;
  constructor() { try { this.token = JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { /* storage blocked: sign in again */ } }

  valid = () => !!this.token && Date.now() < this.token.exp - 60000;
  value = () => (this.valid() ? this.token!.value : null);
  forget = () => { this.token = null; try { localStorage.removeItem(KEY); } catch { /* nothing stored */ } };

  /** Call early: connect() must open Google's window inside the tap itself, with nothing to wait for. */
  prepare() {
    return (this.loading ??= script("https://accounts.google.com/gsi/client").then(() => {
      this.client = google.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID, scope: SCOPE,
        callback: (r: any) => {
          if (r.error) return this.done(new Error(r.error));
          if (!google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return this.done(new Error("scope"));
          const token = { value: r.access_token, exp: Date.now() + Number(r.expires_in) * 1000 };
          if (this.asGuest) { this.guest = token; return this.done(); }
          this.token = token;
          try { localStorage.setItem(KEY, JSON.stringify(this.token)); } catch { /* kept in memory only */ }
          this.done();
        },
        error_callback: (e: any) => this.done(new Error(e.type ?? "unknown")),
      });
    }).catch((e) => { this.loading = null; throw e; }));
  }
  get ready() { return !!this.client; }
  private done(e?: Error) { const w = this.waiting; this.waiting = null; if (e) w?.no(e); else w?.ok(); }
  connect(account?: string, guest = false): Promise<void> {
    if (!this.client) return Promise.reject(new Error("load"));
    this.waiting?.no(new Error("replaced"));
    this.asGuest = guest;
    return new Promise((ok, no) => {
      this.waiting = { ok, no };
      this.client.requestAccessToken(account ? { prompt: "", login_hint: account } : { prompt: "select_account" });
    });
  }

  /** Google's file picker, showing only the shared sheet. Choosing it gives this account lasting access to it. */
  async pick(id: string): Promise<string | null> {
    await script("https://apis.google.com/js/api.js");
    await new Promise((ok, no) => gapi.load("picker", { callback: ok, onerror: no }));
    return new Promise((ok) => {
      const p = google.picker;
      new p.PickerBuilder().addView(new p.DocsView(p.ViewId.SPREADSHEETS).setFileIds(id)).setAppId(CLIENT_ID.split("-")[0])
        .setOAuthToken((this.guest ?? this.token)!.value).setOrigin(location.origin)
        .setCallback((d: any) => { if (d.action === p.Action.PICKED) ok(d.docs[0].id); if (d.action === p.Action.CANCEL) ok(null); })
        .build().setVisible(true);
    });
  }
}
