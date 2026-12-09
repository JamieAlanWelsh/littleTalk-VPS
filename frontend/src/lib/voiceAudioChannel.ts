// A single, app-wide channel for "voice" audio (TTS word/prompt clips, recorded name
// pronunciations, etc.). Every caller — regardless of which component or hook instance
// triggered it — shares this module-level state, so starting new voice audio always cuts off
// whatever voice audio is currently playing anywhere else in the exercise. This is deliberately
// separate from `useAudio`, which exercises use per-instance for check/incorrect/completion sound
// effects that should NOT be interrupted by voice playback.
let currentAudio: HTMLAudioElement | null = null;
let currentSettle: (() => void) | null = null;
let generation = 0;

const stopCurrentClip = () => {
    currentSettle?.();
    currentSettle = null;

    if (currentAudio) {
        currentAudio.pause();
        currentAudio.currentTime = 0;
        currentAudio = null;
    }
};

// Bumps the generation and stops whatever voice clip is currently playing/pending, so any
// in-flight sequence step can detect it's been superseded and stop advancing.
const claimVoiceChannel = (): number => {
    generation += 1;
    stopCurrentClip();
    return generation;
};

/** Stops any voice audio currently playing, without starting new audio. */
export const stopVoice = (): void => {
    claimVoiceChannel();
};

/** Plays a single voice clip, cutting off any other voice audio in progress. Fire-and-forget. */
export const playVoice = (src: string): void => {
    claimVoiceChannel();

    const audio = new Audio(src);
    currentAudio = audio;
    audio.play().catch(() => {
        // Autoplay may be blocked before user interaction — fail silently
    });
};

/**
 * Plays one clip of a voice sequence, cutting off any other voice audio first. Resolves `true`
 * once the clip finishes playing normally, or `false` immediately if it's interrupted by newer
 * voice audio before finishing — callers should stop queuing further clips when `false` is
 * returned, rather than keep playing a now-stale sequence.
 */
export const playVoiceSequenceStep = (src: string): Promise<boolean> =>
    new Promise((resolve) => {
        const myGeneration = claimVoiceChannel();
        const audio = new Audio(src);
        currentAudio = audio;

        const settle = (completed: boolean) => {
            currentSettle = null;
            resolve(completed && myGeneration === generation);
        };

        currentSettle = () => settle(false);
        audio.addEventListener("ended", () => settle(true));
        audio.addEventListener("error", () => settle(false));
        audio.play().catch(() => settle(false));
    });
