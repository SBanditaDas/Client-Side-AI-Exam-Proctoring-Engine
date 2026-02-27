import { useRef, useState, useCallback, useEffect } from 'react';

/**
 * Custom hook for zero-MB voice recognition using the native
 * Web Speech API (SpeechRecognition / webkitSpeechRecognition).
 *
 * Continuously listens for any speech and flags "Unauthorized Talking".
 */
export function useSpeechRecognition() {
    const recognitionRef = useRef(null);
    const [isTalking, setIsTalking] = useState(false);
    const [transcript, setTranscript] = useState('');
    const [isListening, setIsListening] = useState(false);
    const [isSupported, setIsSupported] = useState(true);
    const talkingTimeoutRef = useRef(null);
    const shouldRestartRef = useRef(false);

    const clearTalkingFlag = useCallback(() => {
        if (talkingTimeoutRef.current) {
            clearTimeout(talkingTimeoutRef.current);
        }
        // Keep the flag active for 3 seconds after last detected speech
        talkingTimeoutRef.current = setTimeout(() => {
            setIsTalking(false);
        }, 3000);
    }, []);

    const startListening = useCallback(() => {
        const SpeechRecognition =
            window.SpeechRecognition || window.webkitSpeechRecognition;

        if (!SpeechRecognition) {
            console.warn('[SpeechRecognition] Not supported in this browser');
            setIsSupported(false);
            return;
        }

        if (recognitionRef.current) {
            try { recognitionRef.current.abort(); } catch (_) { /* no-op */ }
        }

        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';
        recognition.maxAlternatives = 1;

        recognition.onstart = () => {
            setIsListening(true);
        };

        recognition.onresult = (event) => {
            const lastResult = event.results[event.results.length - 1];
            const text = lastResult[0].transcript.trim();

            if (text.length > 0) {
                setIsTalking(true);
                setTranscript(text);
                clearTalkingFlag();
            }
        };

        recognition.onerror = (event) => {
            // 'no-speech' and 'aborted' are non-fatal, onend will auto-restart
            if (event.error === 'no-speech' || event.error === 'aborted') return;
            console.warn("[SpeechRecognition] Error:", event.error);
            // Don't restart here — onend always fires after onerror
            // and handles the restart to avoid "already started" race condition
        };

        recognition.onend = () => {
            setIsListening(false);
            // Chrome stops listening after silence or errors.
            // Only restart if we're still supposed to be listening.
            if (shouldRestartRef.current) {
                setTimeout(() => {
                    try {
                        recognition.start();
                    } catch (e) {
                        // Ignore — already started or disposed
                    }
                }, 300);
            }
        };

        recognitionRef.current = recognition;
        shouldRestartRef.current = true;

        try {
            recognition.start();
        } catch (err) {
            console.error('[SpeechRecognition] Failed to start:', err);
        }
    }, [clearTalkingFlag]);

    const stopListening = useCallback(() => {
        shouldRestartRef.current = false;
        if (recognitionRef.current) {
            try {
                recognitionRef.current.abort();
            } catch (_) { /* no-op */ }
            recognitionRef.current = null;
        }
        setIsListening(false);
        setIsTalking(false);
        if (talkingTimeoutRef.current) {
            clearTimeout(talkingTimeoutRef.current);
        }
    }, []);

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            stopListening();
        };
    }, [stopListening]);

    return {
        isTalking,
        transcript,
        isListening,
        isSupported,
        startListening,
        stopListening,
    };
}
