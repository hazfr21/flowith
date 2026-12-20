"use strict";

// Generate ambient layers locally and leave the timer alarm independent.
// No background audio is started until the listener chooses a track.
(() => {
  const dialog = byId("mixer");
  const layers = [
    { id: "rain", name: "Soft rain", icon: "M5 14a4 4 0 0 1 0-8 6 6 0 0 1 11-1 5 5 0 0 1 2 9M8 13l-1 3m6-3-1 3m-2 2-1 3m7-3-1 3" },
    { id: "sea", name: "Shoreline", icon: "M2 7q2.5 3 5 0t5 0 5 0 5 0M2 12q2.5 3 5 0t5 0 5 0 5 0M2 17q2.5 3 5 0t5 0 5 0 5 0" },
    { id: "brown", name: "Brown noise", icon: "M2 10v4m4-8v12m4-15v18m4-13v8m4-10v12m4-8v4" },
  ];
  const masterKey = "flowith.mix.v1";
  let audio;
  let volumes = {};
  try { volumes = JSON.parse(localStorage.getItem(masterKey)) ?? {}; } catch { /* Default volume */ }

  function createLayer(id) {
    const rate = audio.sampleRate;
    const duration = id === "sea" ? 17 : 8;
    const buffer = audio.createBuffer(2, rate * duration, rate);
    for (let channel = 0; channel < 2; channel++) {
      const samples = buffer.getChannelData(channel);
      let low = 0, body = 0;
      for (let i = 0; i < samples.length; i++) {
        const noise = Math.random() * 2 - 1;
        low += (noise - low) * .018;
        body += (noise - body) * .24;
        if (id === "brown") samples[i] = low * 2.4;
        if (id === "rain") samples[i] = (.55 * body + .072 * noise) * .78;
        if (id === "sea") {
          const t = i * Math.PI * 2 / samples.length;
          const swell = .5 + .27 * Math.sin(2 * t) + .16 * Math.sin(3 * t);
          samples[i] = (body + low * 1.4) * swell * .72;
        }
      }
      if (id === "rain") {
        // Scattered, damped droplets above a bed of steady rain.
        for (let n = 0; n < duration * 32; n++) {
          const first = Math.floor(Math.random() * (samples.length - rate * .06));
          const pitch = (850 + Math.random() * 2650) * 2 * Math.PI / rate;
          const gain = .025 + Math.random() * .09;
          for (let j = 0; j < rate * .05; j++) {
            samples[first + j] += gain * Math.sin(j * pitch) * Math.exp(-j * 110 / rate);
          }
        }
      }
      // Crossfade the tail into the head to avoid a click at the loop point.
      const overlap = Math.floor(rate * .04);
      for (let i = 0; i < overlap; i++) {
        const blend = i / overlap;
        samples[i] = samples[i] * blend + samples[samples.length - overlap + i] * (1 - blend);
      }
    }
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopEnd = duration - Math.floor(rate * .04) / rate;
    const gain = audio.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(audio.destination);
    source.start();
    return { source, gain };
  }

  function level(layer) {
    const volume = layer.slider.valueAsNumber;
    layer.output.textContent = volume + "%";
    layer.slider.setAttribute("aria-valuetext", volume + "%");
    const duck = byId("alarm").open ? .1 : 1;
    layer.player?.gain.gain.setTargetAtTime(duck * volume / 100, audio.currentTime, .04);
  }

  function display() {
    const playing = layers.filter(t => t.player);
    byId("silence-mix").disabled = !playing.length;
    byId("open-mixer").classList.toggle("playing", playing.length > 0);
    byId("open-mixer").querySelector("span").textContent = playing.length === 1 ? playing[0].name :
      playing.length ? playing.length + " sounds" : "Soundscapes";
    for (const layer of layers) {
      layer.button.ariaPressed = String(!!layer.player);
      layer.button.title = (layer.player ? "Stop " : "Play ") + layer.name;
    }
  }
  function stop(layer) {
    if (!layer.player) return;
    const { source, gain } = layer.player;
    gain.gain.setTargetAtTime(0, audio.currentTime, .02);
    source.stop(audio.currentTime + .15);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    layer.player = null;
    display();
  }
  async function toggle(layer) {
    if (layer.player) return stop(layer);
    byId("mix-status").textContent = "";
    layer.button.disabled = true;
    try {
      audio ??= new AudioContext();
      const ready = audio.resume();
      layer.player = createLayer(layer.id);
      level(layer);
      display();
      await ready;
    } catch {
      stop(layer);
      byId("mix-status").textContent = "Sound is unavailable. Check the audio permissions for this tab.";
    } finally {
      layer.button.disabled = false;
    }
  }
  for (const layer of layers) {
    const row = document.createElement("div");
    row.className = "track";
    const button = layer.button = document.createElement("button");
    button.id = "play-" + layer.id;
    button.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="' + layer.icon + '"/></svg>';
    button.append(layer.name);
    button.onclick = () => toggle(layer);
    const slider = layer.slider = document.createElement("input");
    slider.type = "range";
    slider.min = 0;
    slider.max = 100;
    slider.value = Number.isInteger(volumes[layer.id]) ? volumes[layer.id] : 35;
    slider.ariaLabel = layer.name + " volume";
    slider.oninput = () => {
      level(layer);
      try {
        volumes[layer.id] = slider.valueAsNumber;
        localStorage.setItem(masterKey, JSON.stringify(volumes));
      } catch { /* Volume remains available for this tab. */ }
    };
    layer.output = document.createElement("span");
    row.append(button, slider, layer.output);
    byId("tracks").append(row);
    level(layer);
  }
  new MutationObserver(() => layers.forEach(level)).observe(byId("alarm"), {
    attributes: true, attributeFilter: ["open"],
  });
  display();
  byId("silence-mix").onclick = () => layers.forEach(stop);
  byId("open-mixer").onclick = () => dialog.showModal();
  byId("close-mixer").onclick = () => dialog.close();
})();

byId("zen").onclick = () => {
  const active = document.body.classList.toggle("zen");
  const button = byId("zen");
  button.ariaPressed = String(active);
  button.querySelector("use").setAttribute("href", active ? "#fold-icon" : "#expand-icon");
  button.querySelector("span").textContent = active ? "Exit focus view" : "Focus view";
  button.title = active ? "Exit focus view (Esc)" : "Focus view (F)";
  button.blur();
};
