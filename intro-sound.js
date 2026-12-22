(() => {
  // Keep the short visual cues audible beside At First Light without raising the music.
  const cueGain = 2.65;
  let context;
  let output;
  let sampleOutput;
  let sampleBuffer;
  let decoding = false;
  let noise;
  const sampleRanges = {
    open: [0.150, 2.060],
    sand: [2.360, 1.360],
    network: [3.870, 0.740],
    play: [4.760, 0.840],
    grooves: [5.750, 1.370],
    film: [7.270, 1.160],
    filmTrail: [8.580, 0.770],
    textIn: [9.500, 0.610],
    textOut: [10.260, 0.590],
    overhead: [11.000, 1.400],
    signature: [12.550, 2.380],
    logoName: [15.080, 0.680],
    logoLine: [15.910, 0.620],
    logoOut: [16.680, 0.980],
    fall: [17.810, 2.770],
    touch: [20.730, 1.060],
    settle: [21.940, 2.140],
    gather: [24.230, 1.190],
    menu: [25.570, 1.110],
  };
  // Download in the background so the effect can start on its first visual frame.
  const sampleRequest = location.protocol === 'file:' ? null
    : fetch('assets/intro-cinematic-sfx.mp3', { priority: 'low' })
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
        sampleOutput.connect(context.destination);
      }
      enabled = true;
      output.gain.setTargetAtTime(cueGain, context.currentTime, 0.015);
      sampleOutput.gain.setTargetAtTime(1, context.currentTime, 0.015);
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
    filmTrail: 'film', textIn: 'network', textOut: 'sand', overhead: 'open',
    logoName: 'network', logoLine: 'network', logoOut: 'grooves',
    touch: 'play', gather: 'grooves', menu: 'signature',
  };
  const textRates = [0.92, 1.04, 0.98, 1.12, 0.95];

  function playSample(range, at, variant) {
    const source = context.createBufferSource();
    source.buffer = sampleBuffer;
    if (variant !== undefined) source.playbackRate.value = textRates[variant % textRates.length];
    source.connect(sampleOutput);
    source.onended = () => {
      source.disconnect();
      voices.delete(source);
    };
    source.start(at, range[0], range[1]);
    voices.add(source);
  }

  function play(name, variant) {
    if (!enabled || context?.state !== 'running' || document.hidden) return;
    try {
      const at = context.currentTime;
      const range = sampleRanges[name];
      // A slow or failed sample load never queues old sounds.
      if (sampleBuffer && range) playSample(range, at, variant);
      else cues[fallback[name] ?? name]?.(at);
    } catch { stop(); }
  }

  globalThis.portfolioIntroSound = { arm, play, stop };
})();
