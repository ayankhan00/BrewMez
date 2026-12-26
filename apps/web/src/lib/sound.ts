/**
 * Section 10.2: a new pending order or ticket plays a sound. Browsers block audio until a user
 * tap, so the staff layout keeps this locked until the Sound on toggle is used.
 */
let unlocked = false;
let context: AudioContext | null = null;

function audioContext(): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null;
  context ??= new AudioContext();
  return context;
}

export function unlockSound(): void {
  const audio = audioContext();
  if (!audio) return;
  void audio.resume();
  unlocked = true;
}

export function lockSound(): void {
  unlocked = false;
}

export function soundUnlocked(): boolean {
  return unlocked;
}

export function playChime(): void {
  const audio = audioContext();
  if (!audio || !unlocked) return;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.frequency.value = 880;
  gain.gain.setValueAtTime(0.15, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.4);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start();
  oscillator.stop(audio.currentTime + 0.4);
}
