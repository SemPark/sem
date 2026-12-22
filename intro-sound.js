(() => {
  const effectsGain = 0.55;
  const ringApproachSeconds = 0.68;
  let context;
  let output;
  let generatedSamples;
  let enabled = false;
  const voices = new Set();

  function arm() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) return;
    try {
      context ??= new Audio();
      if (!output) {
        const effectsTone = context.createBiquadFilter();
        effectsTone.type = 'highshelf';
        effectsTone.frequency.value = 1250;
        effectsTone.gain.value = -10;
        effectsTone.connect(context.destination);
        output = context.createGain();
        output.gain.value = effectsGain;
        output.connect(effectsTone);
        generatedSamples = new Map([
          ['pixelSpark', createArcadeBounce(0.090, [784, 587, 392], [0.016, 0.040], 0.25, 0.146)],
          ['pixelFar', createArcadeBounce(0.074, [659, 494, 330], [0.014, 0.033], 0.50, 0.136)],
          ['ringPass', createFlybySample()],
        ]);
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
  }

  function createArcadeBounce(duration, notes, changes, duty, peakLevel) {
    const rate = context.sampleRate;
    const buffer = context.createBuffer(1, Math.ceil(duration * rate), rate);
    const samples = buffer.getChannelData(0);
    // A pulse wave with only its first few harmonics keeps the arcade tone soft.
    const harmonics = notes.map(frequency => Array.from({length: 6}, (_, index) => {
      const partial = index + 1;
      const rolloff = 1 / (1 + (frequency * partial / 1900) ** 4);
      return Math.sin(Math.PI * partial * duty) / partial * rolloff;
    }));
    let phase = 0;
    let note = 0;
    let peak = 0;

    for (let frame = 0; frame < samples.length; frame++) {
      const time = frame / rate;
      if (note < changes.length && time >= changes[note]) note++;
      phase += 2 * Math.PI * notes[note] / rate;
      let pulse = 0;
      for (let index = 0; index < harmonics[note].length; index++) {
        pulse += harmonics[note][index] * Math.sin(phase * (index + 1));
      }
      const attack = Math.min(1, time / 0.0015);
      const decay = Math.exp(-Math.max(0, time - 0.012) / (duration * 0.39));
      const release = Math.min(1, (duration - time) / 0.008);
      samples[frame] = attack * decay * release * pulse;
      peak = Math.max(peak, Math.abs(samples[frame]));
    }

    const gain = peakLevel / peak;
    for (let frame = 0; frame < samples.length; frame++) samples[frame] *= gain;
    return buffer;
  }

  function createFlybySample() {
    const rate = context.sampleRate;
    const departureSeconds = 1.60;
    const duration = ringApproachSeconds + departureSeconds;
    const buffer = context.createBuffer(1, Math.ceil(duration * rate), rate);
    const samples = buffer.getChannelData(0);
    const radiansPerSample = 2 * Math.PI / rate;
    const airUpper = 1 - Math.exp(-270 * radiansPerSample);
    const airLower = 1 - Math.exp(-90 * radiansPerSample);
    let seed = 913;
    let upperAir = 0;
    let lowerAir = 0;
    let phase = 0;
    let peak = 0;

    for (let frame = 0; frame < samples.length; frame++) {
      const time = frame / rate;
      const fromCrossing = time - ringApproachSeconds;
      const frequency = 65 + 45 / (1 + Math.exp(fromCrossing / 0.145));
      phase += frequency * radiansPerSample;
      const engine = Math.sin(phase) + 0.36 * Math.sin(2 * phase) + 0.12 * Math.sin(3 * phase);

      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const white = seed / 2 ** 31 - 1;
      upperAir += (white - upperAir) * airUpper;
      lowerAir += (white - lowerAir) * airLower;

      const travel = fromCrossing < 0
        ? time / ringApproachSeconds : (duration - time) / departureSeconds;
      const envelope = 0.5 * (1 - Math.cos(Math.PI * travel));
      samples[frame] = (engine + 1.3 * (upperAir - lowerAir)) * envelope;
      peak = Math.max(peak, Math.abs(samples[frame]));
    }

    const gain = 0.080 / peak;
    for (let frame = 0; frame < samples.length; frame++) samples[frame] *= gain;
    return buffer;
  }

  const variantRates = [0.96, 1.014, 0.99, 1.045, 0.973];

  function playSample(buffer, at, variant, pan, level) {
    const source = context.createBufferSource();
    source.buffer = buffer;
    if (variant !== undefined) source.playbackRate.value = variantRates[variant % variantRates.length];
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
    source.start(at, 0, buffer.duration);
    voices.add(source);
  }

  function play(name, variant, pan, level = 1) {
    if (!enabled || context?.state !== 'running' || document.hidden) return;
    const sample = generatedSamples.get(name);
    if (!sample) return;
    try {
      const sampleLevel = name === 'ringPass' && variant === 2 ? level * 0.78 : level;
      playSample(sample, context.currentTime, variant, pan, sampleLevel);
    } catch { stop(); }
  }

  globalThis.portfolioIntroSound = { arm, play, stop, connectMusic, ringApproachSeconds };
})();
