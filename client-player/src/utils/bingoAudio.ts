// client-player/src/utils/bingoAudio.ts
let lastBall: number | null = null;
let currentLetterAudio: HTMLAudioElement | null = null;
let currentNumberAudio: HTMLAudioElement | null = null;
let isAudioUnlocked = false;

const audioCache = new Map<string, HTMLAudioElement>();

function getAudio(src: string): HTMLAudioElement {
  if (!audioCache.has(src)) {
    const audio = new Audio(src);
    audio.preload = 'auto';
    audioCache.set(src, audio);
  }
  return audioCache.get(src)!;
}

export function unlockMobileAudio() {
  if (isAudioUnlocked) return;
  const silent = new Audio('/audio/B.mp3');
  silent.volume = 0;
  silent.play()
    .then(() => {
      silent.pause();
      isAudioUnlocked = true;
    })
    .catch(() => {});
}

export function announceBall(letter: string, ballNumber: number) {
  if (lastBall === ballNumber) return;
  lastBall = ballNumber;

  if (currentLetterAudio) {
    currentLetterAudio.pause();
    currentLetterAudio.currentTime = 0;
  }
  if (currentNumberAudio) {
    currentNumberAudio.pause();
    currentNumberAudio.currentTime = 0;
  }

  const letterAudio = getAudio(`/audio/${letter}.mp3`);
  const numberAudio = getAudio(`/audio/${ballNumber}.mp3`);

  currentLetterAudio = letterAudio;
  currentNumberAudio = numberAudio;

  letterAudio.volume = 1.0;
  numberAudio.volume = 1.0;
  letterAudio.currentTime = 0;
  numberAudio.currentTime = 0;

  letterAudio.onended = () => {
    numberAudio.play().catch((err) => console.warn('Number audio blocked:', err));
  };

  letterAudio.play().catch((err) => console.warn('Letter audio blocked:', err));
}

export function playWinCelebration() {
  if (currentLetterAudio) currentLetterAudio.pause();
  if (currentNumberAudio) currentNumberAudio.pause();

  const winAudio = getAudio('/audio/win.mp3');
  winAudio.currentTime = 0;
  winAudio.play().catch(() => {});
}

export function resetAudioCaller() {
  lastBall = null;
  if (currentLetterAudio) {
    currentLetterAudio.pause();
    currentLetterAudio.currentTime = 0;
  }
  if (currentNumberAudio) {
    currentNumberAudio.pause();
    currentNumberAudio.currentTime = 0;
  }
}
// Inside client-player/src/utils/bingoAudio.ts

export function stopAllAudio() {
    if (currentLetterAudio) {
      currentLetterAudio.onended = null;
      currentLetterAudio.pause();
      currentLetterAudio.currentTime = 0;
      currentLetterAudio = null;
    }
    if (currentNumberAudio) {
      currentNumberAudio.onended = null;
      currentNumberAudio.pause();
      currentNumberAudio.currentTime = 0;
      currentNumberAudio = null;
    }
  }