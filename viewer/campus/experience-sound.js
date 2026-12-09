// Optional ambient soundscape, synthesized locally with Web Audio (no downloads).
// Off by default; the AudioContext is only created from an explicit user toggle.

export const SOUND_LAYERS = [
  // Wind through planting: filtered noise with a slow swell.
  { kind: 'noise', filter: 'lowpass', frequency: 520, q: .4, gain: .05, lfo: .06, depth: .025 },
  // Distant water: band-limited noise, quieter and brighter.
  { kind: 'noise', filter: 'bandpass', frequency: 1800, q: .7, gain: .012, lfo: .17, depth: .006 },
  // Low campus hum: an open fifth well under the wind.
  { kind: 'tone', frequency: 110, gain: .012, lfo: .03, depth: .006 },
  { kind: 'tone', frequency: 164.8, gain: .007, lfo: .045, depth: .004 },
];

export function createSoundscape({ AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext, layers = SOUND_LAYERS } = {}) {
  let context = null, master = null, enabled = false, noiseBuffer = null, lastStep = 0;
  const nodes = [];
  function smoothParam(param, value, tc = .35) {
    if (!param || !context) return;
    if (typeof param.setTargetAtTime === 'function') param.setTargetAtTime(value, context.currentTime, tc);
    else param.value = value;
  }
  function build() {
    context = new AudioContextClass();
    master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
    const length = context.sampleRate * 4;
    noiseBuffer = context.createBuffer(1, length, context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    // Brown-ish noise: integrated white noise reads as air rather than hiss.
    let last = 0;
    for (let i = 0; i < length; i++) { last = (last + .02 * (Math.random() * 2 - 1)) / 1.02; data[i] = last * 3.5; }
    for (const layer of layers) {
      let source, filter = null;
      if (layer.kind === 'noise') {
        source = context.createBufferSource(); source.buffer = noiseBuffer; source.loop = true;
      } else {
        source = context.createOscillator(); source.type = 'sine'; source.frequency.value = layer.frequency;
      }
      const gain = context.createGain(); gain.gain.value = layer.gain;
      const lfo = context.createOscillator(); lfo.frequency.value = layer.lfo;
      const depth = context.createGain(); depth.gain.value = layer.depth;
      lfo.connect(depth).connect(gain.gain);
      if (layer.kind === 'noise') {
        filter = context.createBiquadFilter(); filter.type = layer.filter;
        filter.frequency.value = layer.frequency; filter.Q.value = layer.q;
        source.connect(filter).connect(gain);
      } else source.connect(gain);
      gain.connect(master);
      source.start(); lfo.start();
      nodes.push({ layer, source, gain, filter });
    }
  }
  function ramp(value, seconds) {
    const now = context.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(value, now + seconds);
  }
  return {
    get available() { return typeof AudioContextClass === 'function'; },
    get enabled() { return enabled; },
    async set(on) {
      if (!this.available) return false;
      if (on && !context) build();
      if (!context) return false;
      enabled = !!on;
      if (enabled) { await context.resume?.(); ramp(.9, 1.6); }
      else { ramp(0, .4); }
      return enabled;
    },
    toggle() { return this.set(!enabled); },
    /** Adapts outdoor wind, water presence and interior room acoustics to the live camera. */
    updateScene({ altitude = 680, waterFactor = 0, interior = false, roomKind = 'corridor', dusk = 0 } = {}) {
      if (!enabled || !context || nodes.length < 4) return;
      const [windNode, waterNode, rootTone, fifthTone] = nodes;
      if (interior) {
        const technical = ['servers', 'lab', 'electrical', 'process', 'fabrication', 'industrial', 'aerospace'].includes(roomKind);
        const quiet = ['library', 'meeting', 'clinical', 'accessible-home'].includes(roomKind);
        smoothParam(windNode.gain.gain, technical ? .022 : quiet ? .005 : .010);
        if (windNode.filter) smoothParam(windNode.filter.frequency, technical ? 340 : 220);
        smoothParam(waterNode.gain.gain, roomKind === 'algae' ? .018 : .002);
        smoothParam(rootTone.gain.gain, technical ? .018 : quiet ? .006 : .010);
        smoothParam(fifthTone.gain.gain, technical ? .010 : .005);
      } else {
        const altNorm = Math.max(0, Math.min(1, altitude / 650));
        const water = Math.max(0, Math.min(1, waterFactor));
        smoothParam(windNode.gain.gain, .026 + .024 * altNorm - .006 * dusk);
        if (windNode.filter) smoothParam(windNode.filter.frequency, 400 + 260 * altNorm);
        smoothParam(waterNode.gain.gain, .008 + .028 * water * (1 - altNorm * .7));
        if (waterNode.filter) smoothParam(waterNode.filter.frequency, 1550 + 650 * water);
        smoothParam(rootTone.gain.gain, .010 + .005 * dusk);
        smoothParam(fifthTone.gain.gain, .006 + .004 * dusk);
      }
    },
    /** Soft muffled architectural footstep tap during interior walking; silent when off. */
    step() {
      if (!enabled || !context || !noiseBuffer) return;
      const now = context.currentTime;
      if (now - lastStep < .48) return;
      lastStep = now;
      const src = context.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass'; filter.frequency.value = 185 + (Math.random() - .5) * 35; filter.Q.value = 1.6;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(.016, now + .012);
      gain.gain.exponentialRampToValueAtTime(.0001, now + .11);
      src.connect(filter).connect(gain).connect(master);
      src.start(now, Math.random() * 2, .14);
    },
    /** A short, quiet two-note cue for selections and tour stops; silent when off. */
    cue(pitch = 660) {
      if (!enabled || !context) return;
      const now = context.currentTime;
      for (const [offset, freq] of [[0, pitch], [.09, pitch * 1.5]]) {
        const osc = context.createOscillator(), gain = context.createGain();
        osc.type = 'sine'; osc.frequency.value = freq;
        gain.gain.setValueAtTime(0, now + offset);
        gain.gain.linearRampToValueAtTime(.035, now + offset + .02);
        gain.gain.exponentialRampToValueAtTime(.0001, now + offset + .5);
        osc.connect(gain).connect(master);
        osc.start(now + offset); osc.stop(now + offset + .55);
      }
    },
  };
}
