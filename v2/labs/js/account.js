// Google sign-in for Genesis Blood Intelligence (Google Identity Services, popup flow).
// Identity only: Google tells this page your name, email and photo. Results and watch data are not sent anywhere.
// Sign-in stays switched off until the OAuth "Web application" client ID from Google Cloud is pasted below.
export const GOOGLE_CLIENT_ID = "";

const LS_ACCOUNT = "gbi-account";
// The only third-party script in the labs apps, loaded when someone opens sign-in (see verify_blood_mvp.py).
const GIS_SRC = "https://accounts.google.com/gsi/client";
const ISSUERS = new Set(["accounts.google.com", "https://accounts.google.com"]);

export const signInEnabled = () => /\.apps\.googleusercontent\.com$/.test(GOOGLE_CLIENT_ID);

/**
 * Profile from a Google ID token, or null. This is a sanity check, not security: a static page cannot verify
 * Google's signature, so nothing here may unlock data. It only labels this device's session.
 */
export function profileFromCredential(jwt, clientId = GOOGLE_CLIENT_ID, now = Date.now()) {
  try {
    const b64 = String(jwt).split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(b64 + "===".slice((b64.length + 3) % 4)), (c) => c.charCodeAt(0));
    const p = JSON.parse(new TextDecoder().decode(bytes));
    if (!clientId || p.aud !== clientId || !ISSUERS.has(p.iss) || !(Number(p.exp) * 1000 > now) || !p.sub) return null;
    let picture = "";
    try {
      const u = new URL(String(p.picture || ""));
      if (u.protocol === "https:" && /(^|\.)googleusercontent\.com$/.test(u.hostname)) picture = u.href;
    } catch (_) { /* no photo */ }
    const email = String(p.email || "");
    return {
      sub: String(p.sub),
      name: String(p.name || email || "Google account").slice(0, 80),
      givenName: String(p.given_name || "").slice(0, 40),
      email: email.slice(0, 120),
      picture,
    };
  } catch (_) {
    return null;
  }
}

function local() {
  try {
    return window.localStorage;
  } catch (_) {
    return null;
  }
}

export function getAccount() {
  try {
    const a = JSON.parse(local()?.getItem(LS_ACCOUNT) || "null");
    return a && typeof a.sub === "string" && typeof a.name === "string" ? a : null;
  } catch (_) {
    return null;
  }
}

function saveAccount(profile) {
  try {
    local()?.setItem(LS_ACCOUNT, JSON.stringify(profile));
  } catch (_) { /* storage blocked: stays signed in for this page only */ }
}

let gisPromise = null;
let initialised = false;
let onCredential = null;

function loadGis() {
  if (window.google?.accounts?.id) return Promise.resolve();
  gisPromise ||= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = GIS_SRC;
    s.async = true;
    s.addEventListener("load", () => resolve());
    s.addEventListener("error", () => {
      gisPromise = null;
      s.remove();
      reject(new Error("Google sign-in could not load. Check your connection and try again."));
    });
    document.head.append(s);
  });
  return gisPromise;
}

/** Draw Google's own button into host. Resolves false when sign-in is switched off. */
export async function renderGoogleButton(host, { onSignedIn, onError, dark = false, width = 260 } = {}) {
  if (!signInEnabled() || !host) return false;
  await loadGis();
  onCredential = (resp) => {
    const profile = profileFromCredential(resp?.credential);
    if (!profile) {
      onError?.(new Error("Google sign-in did not complete. Please try again."));
      return;
    }
    saveAccount(profile);
    onSignedIn?.(profile);
  };
  if (!initialised) {
    window.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: (resp) => onCredential?.(resp),
      ux_mode: "popup",
      auto_select: false,
      itp_support: true,
      context: "signin",
    });
    initialised = true;
  }
  host.replaceChildren();
  window.google.accounts.id.renderButton(host, {
    type: "standard",
    theme: dark ? "filled_black" : "outline",
    size: "large",
    text: "continue_with",
    shape: "pill",
    logo_alignment: "left",
    width,
  });
  return true;
}

export function signOutGoogle() {
  try {
    local()?.removeItem(LS_ACCOUNT);
  } catch (_) { /* nothing stored */ }
  try {
    window.google?.accounts?.id?.disableAutoSelect();
  } catch (_) { /* script never loaded */ }
}
