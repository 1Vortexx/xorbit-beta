// Long Haul – are we running inside the Long Haul desktop app (longhaul-desktop/, Electron)?
// The app adds "LongHaulDesktop/<version>" to its user agent and opens the game with ?lhdesk=<key>: a random key it
// made for this launch, which names the row the game writes its Discord status to (js/presence.js). The key is kept
// for the tab's lifetime (a reload inside the app keeps it) and taken out of the address bar.
const PARAM = "lhdesk", STORE = "longhaul-desktop-key";
const valid = (k) => typeof k === "string" && /^[A-Za-z0-9_-]{22,64}$/.test(k);

function read() {
  let key = null;
  try {
    const url = new URL(location.href), q = url.searchParams.get(PARAM);
    if (valid(q)) {
      key = q;
      try { sessionStorage.setItem(STORE, q); } catch (e) {}
      url.searchParams.delete(PARAM);
      history.replaceState(history.state, "", url.pathname + url.search + url.hash);
    } else {
      const s = sessionStorage.getItem(STORE);
      if (valid(s)) key = s;
    }
  } catch (e) {}
  const app = typeof navigator !== "undefined" && /\bLongHaulDesktop\//.test(navigator.userAgent || "");
  return { app: app || !!key, key };
}

export const desktop = typeof location === "undefined" ? { app: false, key: null } : read();
