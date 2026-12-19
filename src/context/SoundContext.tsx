import React, { createContext, useContext } from 'react';
import { KeySoundProfile } from '../types';
import { NativeBridge } from '../services/nativeBridgeService';

interface SoundContextValue {
  soundProfile: KeySoundProfile;
  soundVolume: number;
  hapticsEnabled: boolean;
  setSoundProfile: (profile: KeySoundProfile) => void;
  setSoundVolume: (volume: number) => void;
  playKeyClick: (rateOverride?: number) => void;
}

const SoundContext = createContext<SoundContextValue>({
  soundProfile: 'thock',
  soundVolume: 0.8,
  hapticsEnabled: true,
  setSoundProfile: () => {},
  setSoundVolume: () => {},
  playKeyClick: (rateOverride = 0) => {
    NativeBridge.playKeySound('thock', 0.8, rateOverride);
  },
});

export const SoundProvider: React.FC<{
  soundProfile: KeySoundProfile;
  soundVolume: number;
  hapticsEnabled: boolean;
  setSoundProfile: (profile: KeySoundProfile) => void;
  setSoundVolume: (volume: number) => void;
  children: React.ReactNode;
}> = ({
  soundProfile,
  soundVolume,
  hapticsEnabled,
  setSoundProfile,
  setSoundVolume,
  children,
}) => {
  const playKeyClick = (rateOverride = 0) => {
    if (soundProfile === 'mute') return;
    NativeBridge.playKeySound(soundProfile, soundVolume, rateOverride);
  };

  return (
    <SoundContext.Provider
      value={{
        soundProfile,
        soundVolume,
        hapticsEnabled,
        setSoundProfile,
        setSoundVolume,
        playKeyClick,
      }}
    >
      {children}
    </SoundContext.Provider>
  );
};

export const useSound = () => useContext(SoundContext);
