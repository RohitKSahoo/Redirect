import React, { ComponentRef, useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  LayoutChangeEvent,
  GestureResponderEvent,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Colors, Fonts } from '../theme/colors';
import { KeySoundProfile } from '../types';
import { NativeBridge } from '../services/nativeBridgeService';
import { useSound } from '../context/SoundContext';
import { TactileKey } from './TactileKey';

const MODE_BUTTONS: { id: KeySoundProfile; label: string }[] = [
  { id: 'thock', label: 'THK' },
  { id: 'clicky', label: 'CLK' },
  { id: 'beep', label: 'BP' },
  { id: 'mute', label: 'MUT' },
];

// Pentatonic pitch multipliers for Pocket Operator 'BP' synth mode (base = 880Hz)
const PENTATONIC_RATES = [
  0.50, 0.59, 0.67, 0.75, 0.89, 1.00, 1.19,
  0.67, 0.75, 0.89, 1.00, 1.19, 1.33,
  0.89, 1.00, 1.19, 1.33, 1.50, 1.78, 2.00,
];

const ROWS: { prefix: string; count: number; offset: number; wideEnds?: boolean }[] = [
  { prefix: 'A', count: 7, offset: 0 },
  { prefix: 'B', count: 6, offset: 7, wideEnds: true },
  { prefix: 'C', count: 7, offset: 13 },
];

const KNOB_LABELS = ['ATK', 'BDY', 'TON', 'VOL'];
const FADER_THUMB_W = 22;
const FADER_NOTCHES = 10; // 11 detent ticks: 0, 10, ..., 100%

interface PocketKeyboardProps {
  onSliderActiveChange?: (active: boolean) => void;
}

export const PocketKeyboard: React.FC<PocketKeyboardProps> = ({
  onSliderActiveChange,
}) => {
  const {
    soundProfile: profile,
    soundVolume: volume,
    hapticsEnabled,
    setSoundProfile,
    setSoundVolume,
  } = useSound();

  const [activeKeyIdx, setActiveKeyIdx] = useState<number | null>(null);
  const [activeLedCol, setActiveLedCol] = useState<number>(0);
  const [oledText, setOledText] = useState('RD-01 READY');
  const [bars, setBars] = useState<number[]>([2, 5, 8, 5, 3, 6, 9, 4]);
  const [knobAngles, setKnobAngles] = useState<number[]>([-35, 20, 65, 110]);
  const [trackWidth, setTrackWidth] = useState(118);
  const [isDraggingFader, setIsDraggingFader] = useState(false);

  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const faderRef = useRef<ComponentRef<typeof View>>(null);
  const trackMetricsRef = useRef({ pageX: 0, width: 118 });
  const lastNotchRef = useRef(Math.round(volume * FADER_NOTCHES));

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    };
  }, []);

  const syncTrackWidth = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    setTrackWidth(w);
    trackMetricsRef.current.width = w;
    faderRef.current?.measureInWindow((px: number) => {
      trackMetricsRef.current.pageX = px;
    });
  };

  const triggerOledPulse = (label: string, keyIdx: number) => {
    setOledText(label);
    setActiveKeyIdx(keyIdx);
    setActiveLedCol(keyIdx % 8);
    setBars(
      Array.from({ length: 8 }, (_, i) => {
        const dist = Math.abs(i - (keyIdx % 8));
        return Math.max(2, Math.min(10, 10 - dist * 2 + ((keyIdx + i) % 3)));
      })
    );
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => {
      setActiveKeyIdx(null);
      setBars([2, 4, 6, 4, 2, 4, 6, 3]);
    }, 150);
  };

  const handleKeyPress = (globalIdx: number, code: string) => {
    const rate = profile === 'beep' ? PENTATONIC_RATES[globalIdx % PENTATONIC_RATES.length] : 0;
    triggerOledPulse(
      profile === 'mute' ? `${code} • MUTE` : `${code} • ${profile.toUpperCase()}`,
      globalIdx
    );
    // Sound plays via TactileKey -> SoundContext, except beep needs pentatonic rateOverride
    if (profile === 'beep') {
      NativeBridge.playKeySound('beep', volume, rate);
    }
  };

  const handleModePress = (nextProfile: KeySoundProfile) => {
    setSoundProfile(nextProfile);
    if (nextProfile !== 'mute') {
      NativeBridge.playKeySound(nextProfile, volume, 0);
    }
    setOledText(
      nextProfile === 'mute'
        ? 'SFX • MUTED'
        : `SFX • ${nextProfile.toUpperCase()} ${Math.round(volume * 100)}%`
    );
  };

  const handleKnobPress = (idx: number) => {
    const nextAngle = (knobAngles[idx] + 45) % 360;
    setKnobAngles(prev => {
      const next = [...prev];
      next[idx] = nextAngle;
      return next;
    });
    setActiveLedCol(idx * 2 + 1);
    setOledText(`${KNOB_LABELS[idx]} • ${Math.round(nextAngle / 3.6)}%`);
  };

  const applyFaderPosition = (pageX: number, isInitial: boolean) => {
    const { pageX: trackX, width } = trackMetricsRef.current;
    const paddingX = 4;
    const usable = Math.max(1, width - FADER_THUMB_W - paddingX * 2);
    const localCenter = pageX - trackX - paddingX - FADER_THUMB_W / 2;
    const next = Math.max(0, Math.min(1, localCenter / usable));

    setSoundVolume(next);
    const notch = Math.round(next * FADER_NOTCHES);
    const pct = notch * 10;
    setOledText(profile === 'mute' ? `MUTE • ${pct}%` : `VOL • ${pct}%`);

    // Update OLED bar graph height with slider level
    setBars(
      Array.from({ length: 8 }, (_, i) =>
        i / 7 <= next ? Math.max(3, Math.round(2 + (i / 7) * 8)) : 2
      )
    );
    setActiveLedCol(Math.min(7, Math.floor(next * 8)));

    // Fire tactile detent click sound + haptic every time the slider crosses a notch
    if (isInitial || notch !== lastNotchRef.current) {
      lastNotchRef.current = notch;
      if (profile !== 'mute') {
        const clickVol = Math.max(0.22, next);
        const risingPitch = 0.85 + next * 0.40;
        NativeBridge.playKeySound(profile, clickVol, risingPitch);
      }
      if (hapticsEnabled && (Platform.OS === 'android' || Platform.OS === 'ios')) {
        Haptics.selectionAsync().catch(() => {});
      }
    }
  };

  const handleFaderGrant = (evt: GestureResponderEvent) => {
    const pressPageX = evt.nativeEvent.pageX;
    setIsDraggingFader(true);
    onSliderActiveChange?.(true);
    // Measure fresh pageX before calculating position (handles scroll offset accurately)
    if (faderRef.current) {
      faderRef.current.measureInWindow((px: number, _py: number, w: number) => {
        trackMetricsRef.current = { pageX: px, width: w };
        applyFaderPosition(pressPageX, true);
      });
    } else {
      applyFaderPosition(pressPageX, true);
    }
  };

  const handleFaderMove = (evt: GestureResponderEvent) => {
    applyFaderPosition(evt.nativeEvent.pageX, false);
  };

  const handleFaderEnd = () => {
    setIsDraggingFader(false);
    onSliderActiveChange?.(false);
  };

  const usableTrack = Math.max(1, trackWidth - FADER_THUMB_W - 8);
  const thumbLeft = 4 + Math.max(0, Math.min(usableTrack, volume * usableTrack));
  const fillWidth = thumbLeft + FADER_THUMB_W / 2 - 8;

  return (
    <View style={styles.chassisOuter}>
      <View style={styles.chassisLip} />
      <View style={styles.chassis}>
        {/* 4 Corner Screws */}
        <View style={[styles.screw, styles.screwTL]}><View style={styles.screwSlot} /></View>
        <View style={[styles.screw, styles.screwTR]}><View style={styles.screwSlot} /></View>
        <View style={[styles.screw, styles.screwBL]}><View style={styles.screwSlot} /></View>
        <View style={[styles.screw, styles.screwBR]}><View style={styles.screwSlot} /></View>

        {/* Top Toggle Pin + LED Strip */}
        <View style={styles.topLedStrip}>
          {Array.from({ length: 8 }, (_, idx) => {
            const isLit = idx === activeLedCol;
            return (
              <View key={idx} style={styles.pinLedPair}>
                <View style={styles.metalPin}>
                  <View style={styles.metalPinTip} />
                </View>
                <View style={[styles.ledDot, isLit && styles.ledDotActive]} />
              </View>
            );
          })}
        </View>

        {/* OLED Display + 4 Safety Orange Rotary Knobs */}
        <View style={styles.upperDeck}>
          <View style={styles.oledBezel}>
            <View style={styles.oledScreen}>
              <View style={styles.waveRow}>
                {bars.map((h, i) => (
                  <View
                    key={i}
                    style={[
                      styles.waveBar,
                      {
                        height: h * 2.1,
                        backgroundColor:
                          (activeKeyIdx !== null || isDraggingFader) && i === activeLedCol
                            ? Colors.safetyOrange
                            : '#E8ECEF',
                      },
                    ]}
                  />
                ))}
              </View>
              <Text style={styles.oledText} numberOfLines={1}>
                {oledText}
              </Text>
            </View>
          </View>

          <View style={styles.knobsRow}>
            {KNOB_LABELS.map((lbl, idx) => (
              <TactileKey
                key={lbl}
                onPress={() => handleKnobPress(idx)}
                faceColor={Colors.safetyOrange}
                lipColor={Colors.safetyOrangeDark}
                borderColor="#8F2600"
                borderWidth={1}
                borderRadius={16}
                lipHeight={2}
                soundRate={0.9 + idx * 0.08}
                surfaceStyle={styles.knobFace}
                accessibilityLabel={`Knob ${lbl}`}
              >
                <View
                  style={[
                    styles.knobDial,
                    { transform: [{ rotate: `${knobAngles[idx]}deg` }] },
                  ]}
                >
                  <View style={styles.knobTick} />
                </View>
              </TactileKey>
            ))}
          </View>
        </View>

        {/* 3-Row Interactive Charcoal Mechanical Keybed */}
        <View style={styles.keybed}>
          {ROWS.map(row => (
            <View key={row.prefix} style={styles.keyRow}>
              {Array.from({ length: row.count }, (_, colIdx) => {
                const globalIdx = row.offset + colIdx;
                const code = `${row.prefix}${colIdx + 1}`;
                const isWide = row.wideEnds && (colIdx === 0 || colIdx === row.count - 1);
                const isFlashing = activeKeyIdx === globalIdx;
                return (
                  <TactileKey
                    key={code}
                    style={isWide ? styles.keyWide : styles.keyStd}
                    onPress={() => handleKeyPress(globalIdx, code)}
                    faceColor={isFlashing ? '#34383F' : '#25282D'}
                    lipColor="#0E1013"
                    borderColor="#121417"
                    borderWidth={1}
                    borderRadius={5}
                    lipHeight={2.5}
                    playSound={profile !== 'beep'}
                    surfaceStyle={styles.keyFace}
                    accessibilityLabel={`Mechanical key ${code}`}
                  >
                    <View
                      style={[
                        styles.keyDot,
                        isFlashing && styles.keyDotActive,
                      ]}
                    />
                  </TactileKey>
                );
              })}
            </View>
          ))}
        </View>

        {/* Bottom Deck: 4 Orange Mode Keys + Interactive Notched Volume Fader */}
        <View style={styles.bottomDeck}>
          <View style={styles.modeBtnsRow}>
            {MODE_BUTTONS.map(btn => {
              const isSelected = profile === btn.id;
              return (
                <TactileKey
                  key={btn.id}
                  onPress={() => handleModePress(btn.id)}
                  faceColor={isSelected ? Colors.safetyOrange : '#E85A24'}
                  lipColor={isSelected ? Colors.borderDark : Colors.safetyOrangeDark}
                  borderColor={isSelected ? Colors.borderDark : '#9E2A00'}
                  borderWidth={1}
                  borderRadius={5}
                  lipHeight={2}
                  playSound={false}
                  surfaceStyle={styles.modeBtnFace}
                  accessibilityLabel={`Sound mode ${btn.label}`}
                >
                  <Text style={styles.modeBtnText}>{btn.label}</Text>
                </TactileKey>
              );
            })}
          </View>

          {/* True Sliding Horizontal Fader with Detent Notches & Clicks */}
          <View
            ref={faderRef}
            collapsable={false}
            style={[styles.faderHousing, isDraggingFader && styles.faderHousingActive]}
            onLayout={syncTrackWidth}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onStartShouldSetResponderCapture={() => true}
            onMoveShouldSetResponderCapture={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={handleFaderGrant}
            onResponderMove={handleFaderMove}
            onResponderRelease={handleFaderEnd}
            onResponderTerminate={handleFaderEnd}
          >
            {/* Background groove & notches (pointerEvents="none" so touches stay on housing) */}
            <View pointerEvents="none" style={styles.faderNotchesRow}>
              {Array.from({ length: FADER_NOTCHES + 1 }, (_, i) => (
                <View key={i} style={styles.faderNotch} />
              ))}
            </View>
            <View pointerEvents="none" style={styles.faderTrack} />
            <View
              pointerEvents="none"
              style={[
                styles.faderFill,
                { width: Math.max(0, fillWidth) },
              ]}
            />
            <View
              pointerEvents="none"
              style={[
                styles.faderThumb,
                isDraggingFader && styles.faderThumbActive,
                { left: thumbLeft },
              ]}
            >
              <View style={styles.faderThumbLine} />
            </View>
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  chassisOuter: {
    marginBottom: 12,
    paddingBottom: 3,
    position: 'relative',
  },
  chassisLip: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 3,
    bottom: 0,
    borderRadius: 11,
    backgroundColor: '#A6A69E',
    borderWidth: 1,
    borderColor: '#8E8E86',
  },
  chassis: {
    backgroundColor: '#D6D6D0',
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: '#F0F0EC',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 11,
    position: 'relative',
  },
  screw: {
    position: 'absolute',
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#A8A8A0',
    borderWidth: 0.75,
    borderColor: '#787870',
    alignItems: 'center',
    justifyContent: 'center',
  },
  screwSlot: {
    width: 4.5,
    height: 1,
    backgroundColor: '#585852',
    transform: [{ rotate: '-35deg' }],
  },
  screwTL: { top: 5, left: 5 },
  screwTR: { top: 5, right: 5 },
  screwBL: { bottom: 5, left: 5 },
  screwBR: { bottom: 5, right: 5 },

  topLedStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    marginBottom: 9,
  },
  pinLedPair: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  metalPin: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#909088',
    borderWidth: 0.75,
    borderColor: '#6E6E66',
    alignItems: 'center',
    justifyContent: 'center',
  },
  metalPinTip: {
    width: 3.5,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: '#E8E8E2',
  },
  ledDot: {
    width: 4.5,
    height: 4.5,
    borderRadius: 2.5,
    backgroundColor: '#9E3A1E',
  },
  ledDotActive: {
    backgroundColor: Colors.safetyOrange,
    shadowColor: Colors.safetyOrange,
    shadowOpacity: 0.9,
    shadowRadius: 4,
    elevation: 3,
  },

  upperDeck: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
  },
  oledBezel: {
    width: 86,
    padding: 2,
    borderRadius: 6,
    backgroundColor: '#9C9C94',
    borderWidth: 1,
    borderColor: '#B8B8B0',
  },
  oledScreen: {
    height: 38,
    borderRadius: 4,
    backgroundColor: '#12161A',
    paddingHorizontal: 6,
    paddingVertical: 4,
    justifyContent: 'space-between',
  },
  waveRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 20,
    gap: 2,
  },
  waveBar: {
    flex: 1,
    borderRadius: 1,
  },
  oledText: {
    fontFamily: Fonts.monoBold,
    fontSize: 6.8,
    color: '#D8E2E8',
    letterSpacing: 0.3,
  },

  knobsRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 4,
  },
  knobFace: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  knobDial: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FF5719',
    borderWidth: 1,
    borderColor: '#D63B00',
    alignItems: 'center',
    paddingTop: 2,
  },
  knobTick: {
    width: 2,
    height: 7,
    borderRadius: 1,
    backgroundColor: '#F6F6F2',
  },

  keybed: {
    gap: 5,
    marginBottom: 10,
  },
  keyRow: {
    flexDirection: 'row',
    gap: 5,
  },
  keyStd: {
    flex: 1,
  },
  keyWide: {
    flex: 1.5,
  },
  keyFace: {
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyDot: {
    width: 3.5,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: '#484D56',
  },
  keyDotActive: {
    backgroundColor: Colors.safetyOrange,
  },

  bottomDeck: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  modeBtnsRow: {
    flexDirection: 'row',
    gap: 5,
  },
  modeBtnFace: {
    width: 32,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeBtnText: {
    fontFamily: Fonts.monoBold,
    fontSize: 8,
    color: Colors.borderDark,
    letterSpacing: 0.2,
  },
  faderHousing: {
    flex: 1,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#BEBEB6',
    borderWidth: 1,
    borderColor: '#989890',
    justifyContent: 'center',
    position: 'relative',
  },
  faderHousingActive: {
    borderColor: Colors.borderDark,
    backgroundColor: '#B5B5AD',
  },
  faderNotchesRow: {
    position: 'absolute',
    left: 10,
    right: 10,
    top: 3,
    bottom: 3,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  faderNotch: {
    width: 1,
    height: 16,
    backgroundColor: 'rgba(20, 20, 20, 0.22)',
  },
  faderTrack: {
    height: 5,
    marginHorizontal: 8,
    borderRadius: 3,
    backgroundColor: '#181B1F',
  },
  faderFill: {
    position: 'absolute',
    left: 8,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.safetyOrange,
  },
  faderThumb: {
    position: 'absolute',
    top: 4,
    width: FADER_THUMB_W,
    height: 18,
    borderRadius: 3,
    backgroundColor: Colors.safetyOrange,
    borderWidth: 1,
    borderColor: '#8F2600',
    alignItems: 'center',
    justifyContent: 'center',
  },
  faderThumbActive: {
    borderColor: Colors.borderDark,
    backgroundColor: '#FF5A1F',
    transform: [{ scale: 1.06 }],
  },
  faderThumbLine: {
    width: 2.5,
    height: 11,
    backgroundColor: '#F6F6F2',
    borderRadius: 1,
  },
});
