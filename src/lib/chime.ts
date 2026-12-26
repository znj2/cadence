let context: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioContextCtor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) return null;
  if (!context) {
    try {
      context = new AudioContextCtor();
    } catch {
      return null;
    }
  }
  return context;
}

/** Call from a click or tap so the browser lets the chime play later. */
export function primeCompletionChime(): void {
  const ctx = getContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => undefined);
  }
}

/** Play a short, gentle three-note chime. Uses the Web Audio API, so no files are needed. */
export function playCompletionChime(): void {
  const ctx = getContext();
  if (!ctx) return;

  const play = () => {
    const start = ctx.currentTime + 0.02;
    const master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);

    const notes = [
      { freq: 659.25, at: 0 },
      { freq: 783.99, at: 0.16 },
      { freq: 1046.5, at: 0.32 },
    ];

    notes.forEach((note, index) => {
      const tone = ctx.createOscillator();
      tone.type = 'sine';
      tone.frequency.value = note.freq;

      const shimmer = ctx.createOscillator();
      shimmer.type = 'triangle';
      shimmer.frequency.value = note.freq * 2;

      const shimmerGain = ctx.createGain();
      shimmerGain.gain.value = 0.1;

      const gain = ctx.createGain();
      const at = start + note.at;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.55, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.1);

      tone.connect(gain);
      shimmer.connect(shimmerGain);
      shimmerGain.connect(gain);
      gain.connect(master);

      tone.start(at);
      shimmer.start(at);
      tone.stop(at + 1.2);
      shimmer.stop(at + 1.2);
      tone.onended = () => {
        tone.disconnect();
        shimmer.disconnect();
        shimmerGain.disconnect();
        gain.disconnect();
        if (index === notes.length - 1) master.disconnect();
      };
    });
  };

  if (ctx.state === 'suspended') {
    ctx.resume().then(play).catch(() => undefined);
  } else {
    play();
  }
}
