/* Time to Leave — a tiny offline PWA that pings you when your shift is done. */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const STORE = "ttl.session.v1";

  const els = {
    setup: $("setup"), running: $("running"), done: $("done"),
    startTime: $("startTime"), nowBtn: $("nowBtn"), hoursVal: $("hoursVal"), minsVal: $("minsVal"),
    leavePreview: $("leavePreview"), startBtn: $("startBtn"),
    countdown: $("countdown"), bar: $("bar"), leaveAtRunning: $("leaveAtRunning"),
    calBtn: $("calBtn"), notifBtn: $("notifBtn"), resetBtn: $("resetBtn"),
    hint: $("hint"), againBtn: $("againBtn"),
  };

  let cfg = { hours: 8, mins: 0 };   // shift length being configured
  let session = null;                // { startMs, endMs }
  let ticker = null;
  let fired = false;

  const pad = (n) => String(n).padStart(2, "0");
  const fmtClock = (d) =>
    d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  /* ---------- setup screen ---------- */

  // Current wall-clock time in Madrid (Europe/Madrid), as "HH:MM".
  function nowHHMM() {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Madrid",
      hourCycle: "h23",
      hour: "2-digit",
      minute: "2-digit",
    }).formatToParts(new Date());
    const get = (t) => parts.find((p) => p.type === t).value;
    return `${get("hour")}:${get("minute")}`;
  }

  function parseStart() {
    const [h, m] = (els.startTime.value || nowHHMM()).split(":").map(Number);
    const d = new Date();
    d.setHours(h, m, 0, 0);
    return d;
  }

  function updatePreview() {
    els.hoursVal.textContent = cfg.hours;
    els.minsVal.textContent = pad(cfg.mins);
    const end = new Date(parseStart().getTime() + (cfg.hours * 60 + cfg.mins) * 60000);
    els.leavePreview.textContent = fmtClock(end);
  }

  function adjust(kind, delta) {
    if (kind === "hours") cfg.hours = Math.min(16, Math.max(0, cfg.hours + delta));
    else {
      let total = cfg.hours * 60 + cfg.mins + delta;
      total = Math.min(16 * 60, Math.max(0, total));
      cfg.hours = Math.floor(total / 60);
      cfg.mins = total % 60;
    }
    if (cfg.hours === 0 && cfg.mins === 0) cfg.mins = 15;
    updatePreview();
  }

  document.querySelectorAll("[data-adj]").forEach((b) =>
    b.addEventListener("click", () =>
      adjust(b.dataset.adj, Number(b.dataset.delta))));

  els.startTime.addEventListener("change", updatePreview);

  els.nowBtn.addEventListener("click", () => {
    els.startTime.value = nowHHMM();
    updatePreview();
  });

  /* ---------- session lifecycle ---------- */

  function start() {
    const startMs = parseStart().getTime();
    const endMs = startMs + (cfg.hours * 60 + cfg.mins) * 60000;
    session = { startMs, endMs };
    localStorage.setItem(STORE, JSON.stringify(session));
    fired = false;
    show("running");
    tick();
    ticker = setInterval(tick, 1000);
    // Offer alerts right away — the reliable calendar option is one tap.
    els.hint.textContent = "For a ping even when your phone is locked, tap “Set a phone alarm”.";
  }

  function reset() {
    clearInterval(ticker);
    session = null;
    localStorage.removeItem(STORE);
    show("setup");
    updatePreview();
  }

  function tick() {
    if (!session) return;
    const left = session.endMs - Date.now();

    if (left <= 0) {
      clearInterval(ticker);
      els.countdown.textContent = "00:00:00";
      els.bar.style.width = "100%";
      if (!fired) { fired = true; celebrate(); }
      show("done");
      return;
    }

    const h = Math.floor(left / 3600000);
    const m = Math.floor((left % 3600000) / 60000);
    const s = Math.floor((left % 60000) / 1000);
    els.countdown.textContent = `${pad(h)}:${pad(m)}:${pad(s)}`;

    const total = session.endMs - session.startMs;
    els.bar.style.width = `${Math.min(100, (1 - left / total) * 100)}%`;
    els.leaveAtRunning.textContent = fmtClock(new Date(session.endMs));

    // near the end, warn
    if (left <= 5 * 60000) els.countdown.style.color = "var(--amber)";
    else els.countdown.style.color = "";
  }

  function celebrate() {
    // In-app notification (works while installed app is open/backgrounded).
    if ("Notification" in window && Notification.permission === "granted") {
      try {
        navigator.serviceWorker?.ready.then((reg) =>
          reg.showNotification("Time to leave! 🎉", {
            body: "Your shift is done. Go home.",
            icon: "icons/icon-192.png",
            badge: "icons/icon-192.png",
            vibrate: [200, 100, 200],
            tag: "ttl-leave",
          }));
      } catch (_) {}
    }
    if (navigator.vibrate) navigator.vibrate([300, 120, 300, 120, 300]);
  }

  /* ---------- reliable ping: calendar (.ics) ---------- */

  function downloadICS() {
    if (!session) return;
    const end = new Date(session.endMs);
    const dt = (d) =>
      d.getUTCFullYear() +
      pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + "T" +
      pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + "Z";
    const stamp = dt(new Date());
    const ics = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//TimeToLeave//EN",
      "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      `UID:ttl-${session.endMs}@timetoleave`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${dt(end)}`,
      `DTEND:${dt(new Date(session.endMs + 5 * 60000))}`,
      "SUMMARY:🏃 Time to leave work",
      "DESCRIPTION:Your shift is done. Go home.",
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Time to leave work",
      "TRIGGER:PT0M", "END:VALARM",
      "END:VEVENT", "END:VCALENDAR",
    ].join("\r\n");

    const blob = new Blob([ics], { type: "text/calendar" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "time-to-leave.ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    els.hint.textContent = "Open the downloaded file to add the alarm to your Calendar.";
  }

  /* ---------- in-app notification permission ---------- */

  async function enableNotifs() {
    if (!("Notification" in window)) {
      els.hint.textContent = "This browser can't show notifications. Use the phone alarm instead.";
      return;
    }
    const res = await Notification.requestPermission();
    els.hint.textContent = res === "granted"
      ? "In-app alerts on. Keep the app installed for these to fire."
      : "Alerts blocked — use the phone alarm for a guaranteed ping.";
  }

  /* ---------- view switching ---------- */

  function show(view) {
    els.setup.classList.toggle("hidden", view !== "setup");
    els.running.classList.toggle("hidden", view !== "running");
    els.done.classList.toggle("hidden", view !== "done");
  }

  /* ---------- wire up + restore ---------- */

  els.startBtn.addEventListener("click", start);
  els.calBtn.addEventListener("click", downloadICS);
  els.notifBtn.addEventListener("click", enableNotifs);
  els.resetBtn.addEventListener("click", reset);
  els.againBtn.addEventListener("click", reset);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });

  function restore() {
    const raw = localStorage.getItem(STORE);
    if (!raw) { els.startTime.value = nowHHMM(); updatePreview(); return; }
    try {
      session = JSON.parse(raw);
      if (session.endMs <= Date.now()) { fired = true; show("done"); return; }
      show("running");
      tick();
      ticker = setInterval(tick, 1000);
    } catch (_) {
      els.startTime.value = nowHHMM();
      updatePreview();
    }
  }

  restore();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
})();
