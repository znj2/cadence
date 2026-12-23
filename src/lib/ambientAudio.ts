export type AmbientSoundKey = 'white' | 'brown' | 'pink' | 'binaural' | 'drone';

export const AMBIENT_SOUNDS: { key: AmbientSoundKey; label: string; hint?: string }[] = [
  { key: 'white', label: 'White Noise' },
  { key: 'brown', label: 'Brown Noise' },
  { key: 'pink', label: 'Pink Noise' },
  { key: 'binaural', label: '40Hz Binaural Focus Tone', hint: 'Headphones' },
  { key: 'drone', label: 'Ambient Drone' },
];

const CHANNEL_LEVELS: Record<AmbientSoundKey, number> = {
  white: 0.18,
  brown: 0.42,
  pink: 0.32,
  binaural: 0.16,
  drone: 0.3,
};

function clampSample(value: number): number {
  return Math.max(-1, Math.min(1, value));
}

function createNoiseBuffer(context: AudioContext, kind: 'white' | 'pink' | 'brown'): AudioBuffer {
  const length = Math.floor(context.sampleRate * 4);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);

  if (kind === 'white') {
    for (let index = 0; index < length; index += 1) {
      data[index] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  if (kind === 'pink') {
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let index = 0; index < length; index += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
      b6 = white * 0.115926;
      data[index] = clampSample(pink * 0.11);
    }
    return buffer;
  }

  let last = 0;
  for (let index = 0; index < length; index += 1) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[index] = clampSample(last * 3.5);
  }
  return buffer;
}

/**
 * Generates all five ambient beds live with the Web Audio API.
 * Sources start once and sit behind per-channel gains, so volume moves are click-free.
 */
export class AmbientEngine {
  private context: AudioContext | null = null;
  private channels = new Map<AmbientSoundKey, GainNode>();
  private sources: AudioScheduledSourceNode[] = [];
  private volumes: Record<AmbientSoundKey, number> = {
    white: 0,
    brown: 0,
    pink: 0,
    binaural: 0,
    drone: 0,
  };

  private build(): AudioContext {
    if (this.context) return this.context;
    const AudioContextCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) throw new Error('Audio is not supported in this browser.');

    const context = new AudioContextCtor();
    this.context = context;
    const master = context.createGain();
    master.gain.value = 0.85;
    master.connect(context.destination);

    const makeChannel = (key: AmbientSoundKey): GainNode => {
      const gain = context.createGain();
      gain.gain.value = this.volumes[key] * CHANNEL_LEVELS[key];
      gain.connect(master);
      this.channels.set(key, gain);
      return gain;
    };

    // Noise beds.
    for (const kind of ['white', 'pink', 'brown'] as const) {
      const source = context.createBufferSource();
      source.buffer = createNoiseBuffer(context, kind);
      source.loop = true;
      source.connect(makeChannel(kind));
      source.start();
      this.sources.push(source);
    }

    // Binaural beat: 200 Hz left, 240 Hz right, a 40 Hz difference.
    const binauralGain = makeChannel('binaural');
    const binauralPairs: [number, number][] = [
      [200, -1],
      [240, 1],
    ];
    for (const [frequency, pan] of binauralPairs) {
      const oscillator = context.createOscillator();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      const panner = context.createStereoPanner();
      panner.pan.value = pan;
      oscillator.connect(panner);
      panner.connect(binauralGain);
      oscillator.start();
      this.sources.push(oscillator);
    }

    // Ambient drone: low stacked oscillators with a slow filter sweep.
    const droneGain = makeChannel('drone');
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.6;
    filter.connect(droneGain);
    const droneVoices: [number, OscillatorType, number][] = [
      [55, 'sine', 0.6],
      [82.41, 'sine', 0.32],
      [110, 'triangle', 0.18],
      [164.81, 'sine', 0.08],
    ];
    for (const [frequency, type, level] of droneVoices) {
      const oscillator = context.createOscillator();
      oscillator.type = type;
      oscillator.frequency.value = frequency;
      const gain = context.createGain();
      gain.gain.value = level;
      oscillator.connect(gain);
      gain.connect(filter);
      oscillator.start();
      this.sources.push(oscillator);
    }
    const lfo = context.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoDepth = context.createGain();
    lfoDepth.gain.value = 160;
    lfo.connect(lfoDepth);
    lfoDepth.connect(filter.frequency);
    lfo.start();
    this.sources.push(lfo);

    return context;
  }

  async setVolume(key: AmbientSoundKey, value: number): Promise<void> {
    const level = Math.max(0, Math.min(1, value));
    this.volumes[key] = level;
    // Do not create an audio context just to set a channel to zero.
    if (!this.context && level <= 0) return;
    const context = this.build();
    if (context.state === 'suspended') {
      try {
        await context.resume();
      } catch {
        // The browser can refuse to resume outside a gesture; the next change will retry.
      }
    }
    const gain = this.channels.get(key);
    if (!gain) return;
    gain.gain.cancelScheduledValues(context.currentTime);
    gain.gain.setTargetAtTime(level * CHANNEL_LEVELS[key], context.currentTime, 0.06);
  }

  dispose(): void {
    for (const source of this.sources) {
      try {
        source.stop();
      } catch {
        // A source that already stopped is fine.
      }
    }
    this.sources = [];
    this.channels.clear();
    const context = this.context;
    this.context = null;
    if (context) {
      void context.close().catch(() => undefined);
    }
  }
}
