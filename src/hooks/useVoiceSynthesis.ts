import { useState, useEffect, useCallback, useRef } from 'react';

interface VoiceConfig {
  voiceName: string;
  pitch: number;
  rate: number;
  volume: number;
}

interface VoicePreset {
  id: string;
  name: string;
  config: VoiceConfig;
  description: string;
}

export const VOICE_PRESETS: VoicePreset[] = [
  {
    id: 'aoede',
    name: 'Aoede (Natural)',
    config: { voiceName: 'Aoede', pitch: 1.0, rate: 1.0, volume: 1.0 },
    description: 'Natural conversational voice'
  },
  {
    id: 'charon',
    name: 'Charon (Deep)',
    config: { voiceName: 'Charon', pitch: 0.8, rate: 0.9, volume: 1.0 },
    description: 'Deep, authoritative voice'
  },
  {
    id: 'fenrir',
    name: 'Fenrir (Energetic)',
    config: { voiceName: 'Fenrir', pitch: 1.1, rate: 1.1, volume: 1.0 },
    description: 'Energetic and enthusiastic voice'
  },
  {
    id: 'kore',
    name: 'Kore (Soft)',
    config: { voiceName: 'Kore', pitch: 1.2, rate: 0.95, volume: 0.9 },
    description: 'Soft and gentle voice'
  },
  {
    id: 'puck',
    name: 'Puck (Playful)',
    config: { voiceName: 'Puck', pitch: 1.15, rate: 1.05, volume: 1.0 },
    description: 'Playful and animated voice'
  }
];

export function useVoiceSynthesis() {
  const [isSupported, setIsSupported] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoice, setSelectedVoice] = useState<VoicePreset>(VOICE_PRESETS[0]);
  const [audioQueue, setAudioQueue] = useState<string[]>([]);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    // Check browser support
    if ('speechSynthesis' in window) {
      setIsSupported(true);

      // Load available voices
      const loadVoices = () => {
        const availableVoices = speechSynthesis.getVoices();
        setVoices(availableVoices);
      };

      loadVoices();
      speechSynthesis.onvoiceschanged = loadVoices;
    }
  }, []);

  // Speak text with selected voice configuration
  const speak = useCallback((text: string, config?: Partial<VoiceConfig>) => {
    if (!isSupported || !text) return;

    // Cancel current speech
    speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    const voiceConfig = { ...selectedVoice.config, ...config };

    // Apply voice configuration
    utterance.pitch = voiceConfig.pitch;
    utterance.rate = voiceConfig.rate;
    utterance.volume = voiceConfig.volume;

    // Try to find matching voice
    const matchingVoice = voices.find(v =>
      v.name.toLowerCase().includes(voiceConfig.voiceName.toLowerCase())
    );

    if (matchingVoice) {
      utterance.voice = matchingVoice;
    }

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => {
      setIsSpeaking(false);
      processAudioQueue();
    };
    utterance.onerror = (event) => {
      console.error('Speech synthesis error:', event);
      setIsSpeaking(false);
    };

    utteranceRef.current = utterance;
    speechSynthesis.speak(utterance);
  }, [isSupported, selectedVoice, voices]);

  // Queue management for sequential playback
  const queueSpeech = useCallback((text: string) => {
    setAudioQueue(prev => [...prev, text]);
    if (!isSpeaking) {
      processAudioQueue();
    }
  }, [isSpeaking]);

  const processAudioQueue = useCallback(() => {
    setAudioQueue(prev => {
      if (prev.length > 0) {
        const [next, ...rest] = prev;
        speak(next);
        return rest;
      }
      return prev;
    });
  }, [speak]);

  // Stop speech
  const stop = useCallback(() => {
    speechSynthesis.cancel();
    setIsSpeaking(false);
    setAudioQueue([]);
  }, []);

  // Pause/Resume
  const pause = useCallback(() => speechSynthesis.pause(), []);
  const resume = useCallback(() => speechSynthesis.resume(), []);

  return {
    isSupported,
    isSpeaking,
    voices,
    selectedVoice,
    setSelectedVoice,
    speak,
    queueSpeech,
    stop,
    pause,
    resume,
    VOICE_PRESETS
  };
}
