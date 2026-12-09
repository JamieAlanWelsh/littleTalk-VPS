import { useCallback } from "react";
import { getTtsAudioUrl } from "../lib/getTtsAudioUrl";
import { playVoice, playVoiceSequenceStep } from "../lib/voiceAudioChannel";
import { useVoiceMuted } from "../contexts/VoiceMuteContext";

// Speaks exercise text via pre-generated ElevenLabs audio, falling back silently if not yet generated.
// All voice playback goes through the shared voice channel, so any new clip/sequence — from any
// component — cuts off whatever voice audio is currently playing, instead of overlapping with it.
export const useTts = () => {
    const isVoiceMuted = useVoiceMuted();

    const speak = useCallback(
        (text: string | null | undefined, options?: { isMuted?: boolean }) => {
            if (!text || isVoiceMuted || options?.isMuted) return;

            const audioUrl = getTtsAudioUrl(text);
            if (!audioUrl) return;

            playVoice(audioUrl);
        },
        [isVoiceMuted],
    );

    // Speaks a sequence of separately generated clips back-to-back, e.g. for sentences built at runtime.
    const speakSequence = useCallback(
        async (
            texts: Array<string | null | undefined>,
            options?: { isMuted?: boolean },
        ) => {
            if (isVoiceMuted || options?.isMuted) return;

            const audioUrls = texts
                .map((text) => (text ? getTtsAudioUrl(text) : null))
                .filter((url): url is string => Boolean(url));

            for (const audioUrl of audioUrls) {
                const completed = await playVoiceSequenceStep(audioUrl);
                // Interrupted by newer voice audio elsewhere — stop queuing the rest of this
                // now-stale sequence instead of letting it keep playing underneath the new clip.
                if (!completed) break;
            }
        },
        [isVoiceMuted],
    );

    return { speak, speakSequence };
};

export default useTts;
