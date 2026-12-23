(() => {
  // Slow swells made from CC0 recordings (assets/intro-ambient-sfx-LICENSE.md) and tuned to the music by
  // scripts/make-intro-ambience.py, which also prints these places: start and length in the file, in seconds.
  const effectsGain = 1;
  const ringApproachSeconds = 2.1; // A ring's swell is fullest this long after it starts, as the ring passes.
  const restDelay = 1.22; // From the name's cue: just after the film's sound has stopped at the finished name.
  const ranges = {
    open: [0.15, 6.5],
    ring0: [6.80, 6.0],
    ring1: [12.95, 6.0],
    ring2: [19.10, 6.0],
    ring3: [25.25, 6.0],
    drop0: [31.40, 2.8],
    drop1: [34.35, 2.8],
    drop2: [37.30, 2.8],
    drop3: [40.25, 2.8],
    drop4: [43.20, 2.8],
    fall: [46.15, 5.0],
    touch: [51.30, 6.5],
    bed: [57.95, 16.0],
    net: [74.10, 6.0],
    film: [80.25, 12.7],
    rest: [93.10, 11.0],
  };
  // Each bounce of the balls takes the next note, so together they make a small tune.
  const dropNotes = [0, 2, 1, 3, 2, 4, 3, 1, 2, 0, 3, 4, 2];
  let drops = 0;
  let bed; // The faint breath under the whole intro, going round until the music takes over.
  // Fetched and decoded ahead of Enter, so the first swell starts with it.
  let ambience;
  const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (Offline && globalThis.fetch && globalThis.location?.protocol !== 'file:') {
    fetch('assets/intro-ambient-sfx.mp3', { priority: 'low' })
      .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error('missing'))))
      .then((data) => new Promise((resolve, reject) => new Offline(2, 1, 44100).decodeAudioData(data, resolve, reject)))
      .then((buffer) => { ambience = buffer; })
      .catch(() => {}); // The music plays on without them.
  }
  let context;
  let output;
  let enabled = false;
  let ended = false;
  const listeners = {};
  const voices = new Set();

  function arm() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) return;
    try {
      context ??= new Audio();
      if (!output) {
        output = context.createGain();
        output.gain.value = effectsGain;
        output.connect(context.destination);
      }
      enabled = true;
      output.gain.setTargetAtTime(effectsGain, context.currentTime, 0.015);
      if (context.state !== 'running') context.resume().catch(() => {});
    } catch {
      enabled = false;
    }
  }

  function connectMusic(element) {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio || location.protocol === 'file:') return null;
    try {
      context ??= new Audio();
      const gain = context.createGain();
      gain.gain.value = 0;
      gain.connect(context.destination);
      context.createMediaElementSource(element).connect(gain);
      context.resume().catch(() => {});
      return gain;
    } catch {
      return null;
    }
  }

  function stop() {
    enabled = false;
    if (!output) return;
    const now = context.currentTime;
    output.gain.setTargetAtTime(0, now, 0.012);
    for (const source of voices) source.stop(now + 0.05);
    voices.clear();
    bed = undefined;
  }

  function playRange([start, length], at, pan, level) {
    const source = context.createBufferSource();
    source.buffer = ambience;
    const position = pan === undefined ? null : context.createStereoPanner?.();
    const levelNode = level === 1 ? null : context.createGain();
    const target = levelNode ?? output;
    if (levelNode) {
      levelNode.gain.value = level;
      levelNode.connect(output);
    }
    if (position) {
      position.pan.value = pan;
      source.connect(position).connect(target);
    } else {
      source.connect(target);
    }
    source.onended = () => {
      source.disconnect();
      position?.disconnect();
      levelNode?.disconnect();
      voices.delete(source);
    };
    source.start(at, start, length);
    voices.add(source);
  }

  function startBed() {
    const [start, length] = ranges.bed;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = ambience;
    source.loop = true;
    source.loopStart = start;
    source.loopEnd = start + length;
    gain.gain.setValueAtTime(0, context.currentTime);
    gain.gain.linearRampToValueAtTime(1, context.currentTime + 2.5);
    source.connect(gain).connect(output);
    source.onended = () => { source.disconnect(); gain.disconnect(); voices.delete(source); };
    source.start(context.currentTime, start);
    voices.add(source);
    bed = { source, gain };
  }

  // The home scene has arrived: the breath gives way to the music.
  function endIntro(seconds) {
    ended = true;
    if (!bed) return;
    const now = context.currentTime;
    bed.gain.gain.cancelScheduledValues(now);
    bed.gain.gain.setTargetAtTime(0, now, seconds / 3);
    bed.source.stop(now + seconds * 1.6);
    bed = undefined;
  }

  function play(name, variant, pan, level = 1) {
    listeners[name]?.();
    if (!enabled || !ambience || context?.state !== 'running' || document.hidden) return;
    let range = ranges[name];
    if (name === 'open') drops = 0;
    if (!bed && !ended) startBed();
    if (name === 'film') endIntro(0.4); // The film's own sound holds the breath from here, stops it at the name and rings on.
    if (name === 'signature') range = ranges.rest; // The breath comes back under the dying reverb and leads into the sand.
    if (name === 'webNode' && variant === 0) {
      range = ranges.net; // The whole net at once, already spread from side to side.
      pan = undefined;
      level = 1;
    }
    if (name === 'ringPass') range = ranges[`ring${variant}`];
    if (name === 'pixelSpark' || name === 'pixelFar') {
      range = ranges[`drop${dropNotes[drops++ % dropNotes.length]}`];
      pan *= 0.8;
      if (name === 'pixelFar') level *= 0.75;
    }
    if (!range) return;
    try { playRange(range, context.currentTime + (name === 'signature' ? restDelay : 0), pan, level); } catch { stop(); }
  }

  globalThis.portfolioIntroSound = { arm, play, stop, endIntro, connectMusic, ringApproachSeconds,
    on: (name, action) => { listeners[name] = action; } };
})();
