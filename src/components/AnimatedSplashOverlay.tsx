import React, { useEffect, useState } from 'react';
import {
  Animated,
  Image,
  Platform,
  Pressable,
  requireNativeComponent,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import { Colors } from '../theme/colors';

const SPLASH_GIF = require('../../assets/redirect_animated.gif');
const SPLASH_DURATION_MS = 3200;
const FADE_OUT_MS = 350;

const NativeAnimatedGifView =
  Platform.OS === 'android'
    ? requireNativeComponent<{ style?: ViewStyle }>('AnimatedGifView')
    : null;

interface AnimatedSplashOverlayProps {
  onFinish: () => void;
}

export const AnimatedSplashOverlay: React.FC<AnimatedSplashOverlayProps> = ({
  onFinish,
}) => {
  const [opacity] = useState(() => new Animated.Value(1));
  const [dismissed, setDismissed] = useState(false);

  const dismiss = () => {
    if (dismissed) return;
    setDismissed(true);
    Animated.timing(opacity, {
      toValue: 0,
      duration: FADE_OUT_MS,
      useNativeDriver: true,
    }).start(() => onFinish());
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      Animated.timing(opacity, {
        toValue: 0,
        duration: FADE_OUT_MS,
        useNativeDriver: true,
      }).start(() => onFinish());
    }, SPLASH_DURATION_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Animated.View style={[styles.overlay, { opacity }]}>
      <Pressable style={styles.pressArea} onPress={dismiss}>
        {NativeAnimatedGifView ? (
          <NativeAnimatedGifView style={styles.gif} />
        ) : (
          <Image
            source={SPLASH_GIF}
            style={styles.gif}
            resizeMode="contain"
          />
        )}
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: Colors.canvas, // #E6E6DE
    zIndex: 999,
    elevation: 999,
  },
  pressArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gif: {
    width: 240,
    height: 240,
  },
});
