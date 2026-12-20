"use strict";

const alarms = (() => {
  const dialog = byId("alarm");
  const items = byId("alarm-items");
  const status = byId("alert-status");
  const soundKey = "flowith.sound.v1";
  const notifyKey = "flowith.notify.v1";
  const dismissedKey = "flowith.dismissed.v1";
  let sound = true;
  let notifications = false;
  let audio, buffer, source, registration;
  let releaseSound, waitingForSound = false;
  const pending = new Map();
  const notices = new Map();
  try {
    sound = localStorage.getItem(soundKey) !== "off";
    notifications = localStorage.getItem(notifyKey) === "on";
  } catch { /* Keep in-memory settings. */ }

  function save(key, value) {
    try { localStorage.setItem(key, value); } catch { /* Tab only. */ }
  }

  function readDismissed() {
    try {
      const ids = JSON.parse(localStorage.getItem(dismissedKey));
      if (Array.isArray(ids)) return ids;
    } catch { /* Tab only. */ }
    return [];
  }

  function checkAudio() {
    const needed = deadline !== null || !byId("upcoming").hidden || !byId("live-head").hidden;
    byId("enable-sound").hidden = !needed || !sound || audio?.state === "running";
  }

  function paintSettings() {
    checkAudio();
    const button = byId("sound");
    button.ariaPressed = byId("alarm-sound").ariaPressed = String(sound);
    button.title = sound ? "Mute alarm sound" : "Enable alarm sound";
    byId("waves").style.display = sound ? "" : "none";
    byId("silent").style.display = sound ? "none" : "";
    const supported = window.isSecureContext && "Notification" in window;
    const blocked = supported && Notification.permission === "denied";
    byId("notifications").disabled = !supported || blocked;
    byId("notifications").ariaPressed = String(supported && notifications && Notification.permission === "granted");
    status.textContent = !supported ? "Only in-app alerts are available here." :
      blocked ? "Notifications blocked. Allow them in your browser’s site settings." :
      sound && audio?.state !== "running" ? "Tap Test alarm to check your sound." : "";
  }

  // Unlock Web Audio from a user gesture. One buffer contains a rising chord
  // and a short silence. The audio device loops it even if JS timers slow down.
  function prepareAudio() {
    try {
      if (!audio) {
        audio = new AudioContext();
        audio.onstatechange = paintSettings;
      }
      if (audio.state !== "running") audio.resume().catch(audioError);
    } catch { audioError(); }
  }

  function audioError() {
    status.textContent = "Sound unavailable. In-app alerts will still appear.";
  }

  function chord() {
    const rate = audio.sampleRate;
    const result = audio.createBuffer(1, Math.floor(rate * 2.4), rate);
    const data = result.getChannelData(0);
    for (const [index, frequency] of [523.25, 659.25, 783.99].entries()) {
      const offset = Math.floor(rate * index * .16);
      for (let i = 0; i < rate * 1.4; i++) {
        const t = i / rate;
        const volume = .16 * Math.min(1, t / .012) * Math.exp(-5 * t);
        data[offset + i] += Math.sin(2 * Math.PI * frequency * t) * volume;
      }
    }
    return result;
  }

  function silence() {
    releaseSound?.();
    releaseSound = null;
    if (source) {
      source.stop();
      source.disconnect();
      source = null;
    }
  }

  function play(repeat) {
    if (!audio) return;
    silence();
    try {
      buffer ??= chord();
      source = audio.createBufferSource();
      source.buffer = buffer;
      source.loop = repeat;
      source.connect(audio.destination);
      source.start();
    } catch { audioError(); }
  }

  // Open tabs share scheduled alarms. If the sounding tab is closed, the next
  // tab can take over, unless a dismissal has already been saved.
  async function startRinging() {
    if (!sound || !audio || source?.loop || waitingForSound) return;
    if (!navigator.locks || location.protocol === "file:" || [...pending.keys()].every(id => id.startsWith("manual-"))) {
      play(true);
      return;
    }
    waitingForSound = true;
    try {
      await navigator.locks.request("flowith.calendar.sound", async () => {
        if (!sound || !pending.size) return;
        const dismissed = readDismissed();
        if ([...pending.keys()].every(id => dismissed.includes(id))) return;
        play(true);
        if (source) await new Promise(resolve => { releaseSound = resolve; });
      });
    } catch {
      if (sound && pending.size) play(true);
    } finally {
      waitingForSound = false;
    }
  }

  function unlock() {
    if (!sound) return;
    prepareAudio();
    if (dialog.open) startRinging();
  }
  // A refreshed tab may require a new gesture before browsers allow audio.
  byId("enable-sound").onclick = unlock;
  document.addEventListener("pointerdown", unlock);
  document.addEventListener("keydown", unlock);
  document.addEventListener("click", unlock);

  function toggleSound() {
    sound = !sound;
    save(soundKey, sound ? "on" : "off");
    if (sound) {
      prepareAudio();
      play(false);
    } else silence();
    paintSettings();
  }
  byId("alarm-sound").onclick = byId("sound").onclick = toggleSound;
  byId("test-alarm").onclick = () => {
    prepareAudio();
    play(false);
  };

  // The worker displays notifications, including on mobile. The open page
  // still owns the clock. Downloaded copies use the desktop API if available.
  function prepareWorker() {
    if (location.protocol === "file:" || !("serviceWorker" in navigator)) return;
    registration ??= navigator.serviceWorker.register("./notifications.js")
      .then(() => navigator.serviceWorker.ready).catch(() => null);
  }

  byId("notifications").onclick = async () => {
    try {
      const permission = Notification.permission === "default"
        ? await Notification.requestPermission() : Notification.permission;
      notifications = permission === "granted" && byId("notifications").ariaPressed !== "true";
      save(notifyKey, notifications ? "on" : "off");
      if (notifications) prepareWorker();
      paintSettings();
    } catch { status.textContent = "Browser notifications unavailable. In-app alerts are on."; }
  };

  async function notify(title, body, id) {
    if (!notifications || !("Notification" in window) || Notification.permission !== "granted") return;
    const tag = "flowith-" + id;
    const options = { body, tag, silent: true };
    try {
      const worker = await registration;
      if (worker) {
        await worker.showNotification(title, options);
      } else {
        const notice = new Notification(title, options);
        notice.onclick = () => { window.focus(); notice.close(); };
        notice.onclose = () => notices.delete(id);
        notices.set(id, notice);
      }
    } catch { status.textContent = "Browser notifications unavailable. In-app alerts are on."; }
  }

  async function closeNotice(id) {
    notices.get(id)?.close();
    notices.delete(id);
    try {
      const worker = await registration;
      if (worker) {
        const list = await worker.getNotifications({ tag: "flowith-" + id });
        for (const notice of list) notice.close();
      }
    } catch { /* OS may have already dismissed the notification. */ }
  }

  function renderAlarm() {
    if (!pending.size) {
      silence();
      dialog.close();
      items.replaceChildren();
      return;
    }
    items.replaceChildren();
    const group = pending.size > 1;
    byId("alarm-title").textContent = group ? "Timer updates" : pending.values().next().value.title;
    for (const [id, entry] of pending) {
      const row = document.createElement("div");
      const text = document.createElement("p");
      text.textContent = (group ? entry.title + " · " : "") + entry.body;
      row.append(text);
      if (entry.log) {
        const { end, minutes } = entry.log;
        const already = sessions.some(s => Date.parse(s.completed_at) === end);
        const button = document.createElement("button");
        button.className = "outline";
        button.textContent = already ? "Finish time already logged" : "Log " + minutes + " min";
        button.disabled = already;
        button.onclick = () => {
          recordSession(end, minutes, entry.log.subject);
          dismiss([id]);
        };
        row.append(button);
      }
      items.append(row);
    }
    const next = byId("next-phase");
    const nextMode = !group && pending.values().next().value.nextMode;
    next.hidden = !nextMode;
    if (nextMode) {
      next.textContent = "Start " + durations[nextMode] + (nextMode === "focus" ? " min focus" : " min break");
      next.onclick = () => {
        dismiss([...pending.keys()]);
        startNextPhase(nextMode);
      };
    }
    byId("dismiss").textContent = group ? "Dismiss all" : sound ? "Stop alarm" : "Dismiss";
    if (!dialog.open) {
      dialog.showModal();
      startRinging();
    }
  }

  function dismiss(ids, broadcast = true) {
    for (const id of ids) {
      if (pending.delete(id)) closeNotice(id);
    }
    if (broadcast) {
      const scheduled = ids.filter(id => !id.startsWith("manual-"));
      if (scheduled.length) {
        const dismissed = [...readDismissed(), ...scheduled].slice(-100);
        save(dismissedKey, JSON.stringify(dismissed));
      }
    }
    renderAlarm();
  }

  function ring(entry) {
    const id = entry.id ?? "manual-" + Date.now();
    if (pending.has(id) || (entry.id && readDismissed().includes(id))) return;
    pending.set(id, entry);
    renderAlarm();
    if (entry.planId) closeNotice(entry.planId);
    notify(entry.title, entry.body, id);
  }

  byId("dismiss").onclick = () => dismiss([...pending.keys()]);
  dialog.oncancel = event => {
    event.preventDefault();
    dismiss([...pending.keys()]);
  };

  window.addEventListener("storage", event => {
    if (event.key === dismissedKey) {
      if (pending.size) dismiss(readDismissed(), false);
    }
    if (event.key === soundKey) {
      sound = event.newValue !== "off";
      if (!sound) silence();
      else if (pending.size) startRinging();
      paintSettings();
    }
    if (event.key === notifyKey) {
      notifications = event.newValue === "on";
      if (notifications) prepareWorker();
      paintSettings();
    }
  });

  paintSettings();
  if (notifications) prepareWorker();
  return { ring, notify, checkAudio };
})();
