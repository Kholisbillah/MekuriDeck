const SOUND_KEY = 'kado-sound-muted';
type AudioContextConstructor = new () => AudioContext;

type SoundApi = {
  isMuted: () => boolean;
  setMuted: (muted: boolean) => void;
  playFlip: () => void;
  playGot: () => void;
  playMissed: () => void;
  playComplete: () => void;
};

const sound: SoundApi = (() => {
  let audioContext: AudioContext | null = null;

  const isMuted = () => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(SOUND_KEY) === 'true';
  };

  const setMuted = (muted: boolean) => {
    window.localStorage.setItem(SOUND_KEY, String(muted));
  };

  const getContext = (): AudioContext | null => {
    if (typeof window === 'undefined' || isMuted()) return null;
    const browserWindow = window as typeof window & { webkitAudioContext?: AudioContextConstructor };
    const Context = window.AudioContext ?? browserWindow.webkitAudioContext;
    if (!Context) return null;
    audioContext ??= new Context();
    if (audioContext.state === 'suspended') void audioContext.resume();
    return audioContext;
  };

  const playTone = (frequency: number, start: number, duration: number, volume: number, type: OscillatorType) => {
    const context = getContext();
    if (!context) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  };

  const playFlip = () => {
    const context = getContext();
    if (!context) return;
    const duration = 0.06;
    const buffer = context.createBuffer(1, Math.max(1, Math.floor(context.sampleRate * duration)), context.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let index = 0; index < channel.length; index += 1) {
      channel[index] = (Math.random() * 2 - 1) * (1 - index / channel.length);
    }
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    const start = context.currentTime;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, start);
    filter.frequency.exponentialRampToValueAtTime(800, start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.045, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.buffer = buffer;
    source.connect(filter).connect(gain).connect(context.destination);
    source.start(start);
    source.stop(start + duration);
  };

  const playGot = () => {
    const context = getContext();
    if (!context) return;
    const start = context.currentTime;
    playTone(523.25, start, 0.18, 0.055, 'sine');
    playTone(659.25, start + 0.1, 0.22, 0.045, 'triangle');
  };

  const playMissed = () => {
    const context = getContext();
    if (!context) return;
    const start = context.currentTime;
    playTone(196, start, 0.2, 0.04, 'sine');
    playTone(164.81, start + 0.09, 0.24, 0.03, 'sine');
  };

  const playComplete = () => {
    const context = getContext();
    if (!context) return;
    const start = context.currentTime;
    playTone(523.25, start, 0.24, 0.045, 'sine');
    playTone(659.25, start + 0.12, 0.26, 0.045, 'triangle');
    playTone(783.99, start + 0.24, 0.34, 0.05, 'sine');
  };

  return { isMuted, setMuted, playFlip, playGot, playMissed, playComplete };
})();

export default sound;
