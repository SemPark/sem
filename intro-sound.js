(() => {
  // Keep the synthesized fallback at the same quiet scale as the sampled effects.
  const cueGain = 0.73;
  const sampleGain = 0.55;
  let context;
  let output;
  let sampleOutput;
  let sampleBuffer;
  let decoding = false;
  let noise;
  const sampleRanges = {
    open: [0.150, 2.380],
    sand: [2.680, 1.600],
    network: [4.430, 1.180],
    play: [5.760, 0.920],
    grooves: [6.830, 1.800],
    film: [8.780, 1.860],
    filmTrail: [10.790, 1.250],
    textIn: [12.190, 0.790],
    textForm: [13.130, 0.830],
    textOut: [14.110, 1.030],
    ringPass: [15.290, 1.420],
    pixelSpark: [16.860, 0.500],
    pixelFar: [17.510, 0.430],
    sandTone: [18.090, 0.780],
    webNode: [19.020, 0.430],
    webLink: [19.600, 0.720],
    codeDigit: [20.470, 0.380],
    codePulse: [21.000, 0.660],
    filmTick: [21.810, 0.350],
    logoGrains: [22.310, 0.840],
    iconResolve: [23.300, 0.910],
    filmStretch: [24.360, 1.260],
    overhead: [25.770, 2.860],
    signature: [28.780, 2.700],
    logoName: [31.630, 1.060],
    logoLine: [32.840, 0.800],
    logoOut: [33.790, 1.560],
    fall: [35.500, 3.260],
    touch: [38.910, 1.260],
    edgeSpill: [40.320, 1.390],
    settle: [41.860, 2.110],
    ripple: [44.120, 1.520],
    gather: [45.790, 1.710],
    menu: [47.650, 1.370],
  };
  // Download in the background so the effect can start on its first visual frame.
  const sampleRequest = location.protocol === 'file:' ? null
    : fetch('assets/intro-space-detail-sfx.mp3', { priority: 'low' })
      .then(response => response.ok ? response.arrayBuffer() : null)
      .catch(() => null);
  let enabled = false;
  const voices = new Set();

  function arm() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) return;
    try {
      if (!context) {
        context = new Audio();
        output = context.createGain();
        output.gain.value = cueGain;
        output.connect(context.destination);
        sampleOutput = context.createGain();
        sampleOutput.gain.value = sampleGain;
        sampleOutput.connect(context.destination);
      }
      enabled = true;
      output.gain.setTargetAtTime(cueGain, context.currentTime, 0.015);
      sampleOutput.gain.setTargetAtTime(sampleGain, context.currentTime, 0.015);
      if (sampleRequest && !decoding) {
        decoding = true;
        sampleRequest.then(bytes => bytes && context.decodeAudioData(bytes)).then(buffer => {
          sampleBuffer = buffer;
        }).catch(() => {});
      }
      if (context.state !== 'running') context.resume().catch(() => {});
    } catch {
      enabled = false;
    }
  }

  function stop() {
    enabled = false;
    if (!output) return;
    const now = context.currentTime;
    output.gain.setTargetAtTime(0, now, 0.012);
    sampleOutput?.gain.setTargetAtTime(0, now, 0.012);
    for (const source of voices) source.stop(now + 0.05);
    voices.clear();
  }

  function shape(source, input, start, duration, level, attack) {
    const gain = context.createGain();
    input.connect(gain);
    gain.connect(output);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + duration * attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.onended = () => {
      source.disconnect();
      input.disconnect();
      gain.disconnect();
      voices.delete(source);
    };
    source.start(start);
    source.stop(start + duration);
    voices.add(source);
  }

  function air(start, duration, from, to, level, attack = 0.30) {
    if (!noise) {
      noise = context.createBuffer(1, Math.ceil(context.sampleRate * 3), context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
    }
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.72;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + duration);
    source.connect(filter);
    shape(source, filter, start, duration, level, attack);
  }

  function sine(start, duration, from, to, level, attack) {
    const tone = context.createOscillator();
    tone.frequency.setValueAtTime(from, start);
    tone.frequency.exponentialRampToValueAtTime(to, start + duration);
    shape(tone, tone, start, duration, level, attack);
  }

  function hum(start, duration, from, to, level, attack = 0.18) {
    sine(start, duration, from, to, level, attack);
    // A little upper resonance makes the lowest cues carry on phone speakers.
    if (Math.max(from, to) < 220) {
      sine(start, duration * 0.78, from * 3, to * 3, level * 0.23, attack);
    }
  }

  const cues = {
    open(at) {
      air(at, 1.13, 220, 780, 0.105);
      hum(at, 1.20, 92, 139, 0.047, 0.39);
    },
    sand(at) {
      air(at, 1.48, 1300, 430, 0.132);
    },
    network(at) {
      hum(at, 0.50, 296, 278, 0.041);
      hum(at + 0.22, 0.69, 402, 368, 0.035, 0.22);
    },
    play(at) {
      hum(at, 0.43, 148, 118, 0.048);
      hum(at + 0.21, 0.31, 208, 163, 0.030);
    },
    grooves(at) {
      air(at, 0.98, 720, 395, 0.084);
      hum(at + 0.12, 0.83, 116, 105, 0.030);
    },
    film(at) {
      air(at, 0.23, 1270, 640, 0.128, 0.12);
      air(at + 0.24, 0.66, 1080, 475, 0.096, 0.15);
      sine(at + 0.24, 0.36, 312, 249, 0.014, 0.12);
    },
    signature(at) {
      hum(at, 1.74, 138, 138, 0.048, 0.44);
      hum(at + 0.22, 1.55, 207, 207, 0.020, 0.37);
    },
    fall(at) {
      air(at, 1.91, 1180, 290, 0.119, 0.22);
      hum(at + 0.46, 1.27, 106, 65, 0.060, 0.28);
    },
    settle(at) {
      air(at, 1.09, 384, 210, 0.054);
      hum(at, 1.50, 78, 64, 0.053, 0.27);
    },
  };

  const fallback = {
    filmTrail: 'film', filmStretch: 'film', textIn: 'network', textForm: 'network', textOut: 'sand',
    ringPass: 'grooves', pixelSpark: 'network', overhead: 'open',
    logoName: 'network', logoLine: 'network', logoOut: 'grooves',
    touch: 'play', edgeSpill: 'sand', ripple: 'grooves', gather: 'grooves', menu: 'signature',
    pixelFar: 'network', sandTone: 'sand', webNode: 'network', webLink: 'network',
    codeDigit: 'network', codePulse: 'grooves', filmTick: 'film', logoGrains: 'network', iconResolve: 'grooves',
  };
  const textRates = [0.96, 1.014, 0.99, 1.045, 0.973];

  function playSample(range, at, variant, pan, level) {
    const source = context.createBufferSource();
    source.buffer = sampleBuffer;
    if (variant !== undefined) source.playbackRate.value = textRates[variant % textRates.length];
    const position = pan === undefined ? null : context.createStereoPanner?.();
    const levelNode = level === 1 ? null : context.createGain();
    const target = levelNode ?? sampleOutput;
    if (levelNode) {
      levelNode.gain.value = level;
      levelNode.connect(sampleOutput);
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
    source.start(at, range[0], range[1]);
    voices.add(source);
  }

  function play(name, variant, pan, level = 1) {
    if (!enabled || context?.state !== 'running' || document.hidden) return;
    try {
      const at = context.currentTime;
      const range = sampleRanges[name];
      // A slow or failed sample load never queues old sounds.
      if (sampleBuffer && range) playSample(range, at, variant, pan, level);
      else cues[fallback[name] ?? name]?.(at);
    } catch { stop(); }
  }

  globalThis.portfolioIntroSound = { arm, play, stop };
})();
