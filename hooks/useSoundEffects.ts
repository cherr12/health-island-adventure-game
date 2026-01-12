
import { useState, useEffect, useCallback, useRef } from 'react';

type SoundMap = { [key: string]: string };
type AudioBuffers = { [key: string]: AudioBuffer };

let audioContext: AudioContext | null = null;
try {
  // Safari requires the webkit prefix
  audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
} catch (e) {
  console.error("Web Audio API is not supported in this browser.");
}

/**
 * Custom hook to manage and play sound effects.
 * It preloads all sounds from the provided map and offers a function to play them.
 * It also manages a single background music track.
 */
export const useSoundEffects = (soundMap: SoundMap) => {
  const [isLoaded, setIsLoaded] = useState(false);
  const audioBuffersRef = useRef<AudioBuffers>({});
  const backgroundMusicSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const backgroundMusicGainRef = useRef<GainNode | null>(null);
  const backgroundMusicNameRef = useRef<string | null>(null);

  useEffect(() => {
    if (!audioContext) {
        setIsLoaded(true); // Mark as loaded to not block, even though no sounds will play
        return;
    }
    let isCancelled = false;
    const loadSounds = async () => {
      try {
        const bufferEntries = await Promise.all(
          Object.entries(soundMap).map(async ([name, url]) => {
            try {
                const response = await fetch(url);
                if (!response.ok) {
                  // console.warn(`Failed to fetch sound: ${url} (${response.statusText})`);
                  return null; // Soft fail, don't warn too aggressively
                }
                const arrayBuffer = await response.arrayBuffer();
                const audioBuffer = await audioContext!.decodeAudioData(arrayBuffer);
                return [name, audioBuffer] as [string, AudioBuffer];
            } catch (e) {
                // console.warn(`Error loading sound ${name}:`, e);
                return null;
            }
          })
        );
        
        if (!isCancelled) {
          const validEntries = bufferEntries.filter((entry): entry is [string, AudioBuffer] => entry !== null);
          audioBuffersRef.current = Object.fromEntries(validEntries);
          setIsLoaded(true);
        }
      } catch (error) {
        console.error("Error loading sound effects:", error);
        if (!isCancelled) {
           setIsLoaded(true); // Proceed without sounds if loading fails
        }
      }
    };

    loadSounds();
    
    return () => {
      isCancelled = true;
    };
  }, [soundMap]);

  const playSound = useCallback((name: string, loop = false, volume = 1.0): AudioBufferSourceNode | null => {
    if (!isLoaded || !audioBuffersRef.current[name] || !audioContext) {
      return null;
    }

    if (audioContext.state === 'suspended') {
        audioContext.resume().catch(() => {});
    }

    try {
      const source = audioContext.createBufferSource();
      source.buffer = audioBuffersRef.current[name];
      source.loop = loop;
      
      const gainNode = audioContext.createGain();
      gainNode.gain.value = volume;

      source.connect(gainNode).connect(audioContext.destination);
      source.start();
      return source;
    } catch (e) {
      console.warn("Error playing sound:", e);
      return null;
    }
  }, [isLoaded]);

  const playBackgroundMusic = useCallback((name: string | null) => {
    if (!isLoaded || !audioContext) return;
    
    if (audioContext.state === 'suspended') {
        audioContext.resume().catch(() => {});
    }

    // Stop current music if it's different or if new music is null
    if (backgroundMusicSourceRef.current && backgroundMusicNameRef.current !== name) {
        try {
          backgroundMusicSourceRef.current.stop();
          backgroundMusicSourceRef.current.disconnect();
        } catch(e) { /* The source may have already been stopped */ }
        backgroundMusicSourceRef.current = null;
        backgroundMusicNameRef.current = null;
    }

    // Play new music if it's not already playing
    if (name && audioBuffersRef.current[name] && backgroundMusicNameRef.current !== name) {
        try {
          const source = audioContext.createBufferSource();
          source.buffer = audioBuffersRef.current[name];
          source.loop = true;

          const gainNode = audioContext.createGain();
          gainNode.gain.value = 0.3; // Lower volume for background music

          source.connect(gainNode).connect(audioContext.destination);
          source.start();

          backgroundMusicSourceRef.current = source;
          backgroundMusicGainRef.current = gainNode;
          backgroundMusicNameRef.current = name;
        } catch (e) {
          console.warn("Error playing background music:", e);
        }
    }
  }, [isLoaded]);

  return { playSound, playBackgroundMusic, isLoaded };
};
