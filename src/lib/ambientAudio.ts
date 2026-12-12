export type AmbientSoundKind = 'off' | 'brown_noise' | 'rain' | 'soft_static';

let audioCtx: AudioContext | null = null;
let sourceNode: AudioBufferSourceNode | null = null;
let gainNode: GainNode | null = null;
let activeKind: AmbientSoundKind = 'off';
let activeVolume = 0.5;

export function getAmbientState(): { kind: AmbientSoundKind; volume: number } {
  return { kind: activeKind, volume: activeVolume };
}

function createNoiseBuffer(ctx: AudioContext, kind: Exclude<AmbientSoundKind, 'off'>): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * 4;
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  if (kind === 'brown_noise') {
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = lastOut * 3.2;
    }
  } else if (kind === 'rain') {
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      const shimmer = Math.random() > 0.996 ? (Math.random() * 2 - 1) * 0.45 : 0;
      data[i] = (b0 + b1 + b2 + white * 0.18 + shimmer) * 0.14;
    }
  } else {
    // soft_static
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.25;
    }
  }

  return buffer;
}

export function stopAmbientSound(): void {
  try {
    sourceNode?.stop();
    sourceNode?.disconnect();
  } catch {
    // Ignore if already stopped
  }
  sourceNode = null;
  activeKind = 'off';
}

export function setAmbientSound(kind: AmbientSoundKind, volume: number): void {
  if (typeof window === 'undefined') return;
  const clampedVol = Math.max(0, Math.min(1, volume));
  activeVolume = clampedVol;

  if (kind === 'off') {
    stopAmbientSound();
    return;
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  if (!audioCtx) {
    audioCtx = new AudioCtx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }

  if (activeKind === kind && sourceNode && gainNode) {
    gainNode.gain.setTargetAtTime(clampedVol * 0.45, audioCtx.currentTime, 0.05);
    return;
  }

  stopAmbientSound();

  const buffer = createNoiseBuffer(audioCtx, kind);
  const src = audioCtx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;

  const filter = audioCtx.createBiquadFilter();
  if (kind === 'brown_noise') {
    filter.type = 'lowpass';
    filter.frequency.value = 420;
  } else if (kind === 'rain') {
    filter.type = 'lowpass';
    filter.frequency.value = 1800;
  } else {
    filter.type = 'lowpass';
    filter.frequency.value = 1400;
  }

  const gain = audioCtx.createGain();
  gain.gain.value = clampedVol * 0.45;

  src.connect(filter);
  filter.connect(gain);
  gain.connect(audioCtx.destination);
  src.start();

  sourceNode = src;
  gainNode = gain;
  activeKind = kind;
}
