const RADIO_SRC = '/audio/love-is-a-long-road.mp3';
const RADIO_MUTED_KEY = 'sharif_map_radio_muted';
const RADIO_VOLUME = 0.3;

let audioEl: HTMLAudioElement | null = null;
let unlockPending = false;
const listeners = new Set<() => void>();

function notify(): void {
  for (const cb of listeners) {
    try {
      cb();
    } catch {
      // ignore subscriber errors
    }
  }
}

function getOrCreateAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (audioEl) return audioEl;

  try {
    const audio = new Audio();
    audio.preload = 'none';
    audio.loop = true;
    audio.volume = RADIO_VOLUME;
    audio.src = RADIO_SRC;

    const handleStateChange = () => notify();
    audio.addEventListener('play', handleStateChange);
    audio.addEventListener('pause', handleStateChange);
    audio.addEventListener('ended', handleStateChange);
    audio.addEventListener('error', handleStateChange);

    audioEl = audio;
    return audioEl;
  } catch {
    return null;
  }
}

/** Returns true when the user has explicitly muted background radio in localStorage. */
export function isRadioMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(RADIO_MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

function setRadioMutedStorage(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RADIO_MUTED_KEY, muted ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

/** Returns true while the background radio audio element is actively playing. */
export function isRadioPlaying(): boolean {
  if (!audioEl || unlockPending) return false;
  return !audioEl.paused && !audioEl.ended && audioEl.error == null;
}

/** Subscribes to radio playback state updates and returns an unsubscribe function. */
export function subscribeRadio(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** Attempts to unlock and start background radio on first user gesture, silently ignoring blocks. */
export function unlockAndStartRadio(): void {
  if (typeof window === 'undefined') return;
  if (isRadioMuted() || isRadioPlaying() || unlockPending) return;

  const audio = getOrCreateAudio();
  if (!audio) return;

  try {
    unlockPending = true;
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          unlockPending = false;
          notify();
        })
        .catch(() => {
          unlockPending = false;
          notify();
        });
    } else {
      unlockPending = false;
      notify();
    }
  } catch {
    unlockPending = false;
    notify();
  }
}

/** Toggles background radio playback and persists the mute preference in localStorage. */
export function toggleRadio(): void {
  if (typeof window === 'undefined') return;

  if (isRadioPlaying()) {
    setRadioMutedStorage(true);
    try {
      audioEl?.pause();
    } catch {
      // ignore pause failures
    }
    notify();
    return;
  }

  setRadioMutedStorage(false);
  const audio = getOrCreateAudio();
  if (!audio) {
    notify();
    return;
  }

  try {
    const playPromise = audio.play();
    notify();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => notify())
        .catch(() => notify());
    }
  } catch {
    notify();
  }
}
