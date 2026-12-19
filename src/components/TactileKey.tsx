import React, { useState } from 'react';
import {
  Animated,
  Pressable,
  View,
  StyleSheet,
  StyleProp,
  ViewStyle,
  Platform,
  GestureResponderEvent,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Colors } from '../theme/colors';
import { useSound } from '../context/SoundContext';

interface TactileKeyProps {
  children: React.ReactNode;
  onPress?: (e: GestureResponderEvent) => void;
  onLongPress?: (e: GestureResponderEvent) => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;          // Outer container style (flex, width, margin)
  surfaceStyle?: StyleProp<ViewStyle>;   // Top movable keycap face style (padding, layout)
  faceColor?: string;
  lipColor?: string;
  borderColor?: string;
  borderRadius?: number;
  lipHeight?: number;                    // Physical key travel height (default 3px)
  borderWidth?: number;
  haptic?: 'light' | 'medium' | 'heavy' | 'none';
  playSound?: boolean;                   // Plays selected keyboard sound via SoundContext
  soundRate?: number;                    // Optional pitch multiplier (0 = slight random jitter)
  accessibilityLabel?: string;
  testID?: string;
}

/**
 * Reusable mechanical keycap button/card.
 * Renders a solid bottom lip and springs the keycap face down on press
 * with synchronized haptic feedback and the active keyboard sound profile.
 */
export const TactileKey: React.FC<TactileKeyProps> = ({
  children,
  onPress,
  onLongPress,
  disabled = false,
  style,
  surfaceStyle,
  faceColor = Colors.keycap,
  lipColor = Colors.keycapLip,
  borderColor = Colors.keycapBorder,
  borderRadius = 10,
  lipHeight = 3,
  borderWidth = 1,
  haptic = 'light',
  playSound = true,
  soundRate = 0,
  accessibilityLabel,
  testID,
}) => {
  const [translateY] = useState(() => new Animated.Value(0));
  const { playKeyClick, hapticsEnabled } = useSound();

  const fireHaptic = () => {
    if (!hapticsEnabled || haptic === 'none' || (Platform.OS !== 'android' && Platform.OS !== 'ios')) return;
    const styleMap = {
      light: Haptics.ImpactFeedbackStyle.Light,
      medium: Haptics.ImpactFeedbackStyle.Medium,
      heavy: Haptics.ImpactFeedbackStyle.Heavy,
    } as const;
    Haptics.impactAsync(styleMap[haptic]).catch(() => {});
  };

  const handlePressIn = () => {
    fireHaptic();
    if (playSound) {
      playKeyClick(soundRate);
    }
    Animated.timing(translateY, {
      toValue: lipHeight,
      duration: 50,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(translateY, {
      toValue: 0,
      tension: 320,
      friction: 18,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={[
        styles.outer,
        { paddingBottom: lipHeight },
        disabled && styles.disabled,
        style,
      ]}
    >
      {/* Solid bottom base / mechanical lip */}
      <View
        style={[
          styles.lip,
          {
            top: lipHeight,
            borderRadius,
            backgroundColor: lipColor,
            borderColor,
            borderWidth,
          },
        ]}
      />

      {/* Movable keycap top face */}
      <Animated.View
        style={[
          styles.face,
          {
            backgroundColor: faceColor,
            borderColor,
            borderWidth,
            borderRadius,
            transform: [{ translateY }],
          },
          surfaceStyle,
        ]}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  outer: {
    position: 'relative',
  },
  lip: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  face: {
    overflow: 'hidden',
  },
  disabled: {
    opacity: 0.55,
  },
});
