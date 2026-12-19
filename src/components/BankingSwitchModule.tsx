import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, Fonts } from '../theme/colors';
import { SettingItem } from '../types';
import { TactileKey } from './TactileKey';
import { PocketKeyboard } from './PocketKeyboard';

interface BankingSwitchModuleProps {
  usbItem: SettingItem;
  accessibilityItem: SettingItem;
  usbArmed: boolean;
  onSliderActiveChange?: (active: boolean) => void;
  onPressUsb: () => void;
  onLongPressUsb: () => void;
  onPressAccessibility: () => void;
  onLongPressAccessibility: () => void;
}

export const BankingSwitchModule: React.FC<BankingSwitchModuleProps> = ({
  usbItem,
  accessibilityItem,
  usbArmed,
  onSliderActiveChange,
  onPressUsb,
  onLongPressUsb,
  onPressAccessibility,
  onLongPressAccessibility,
}) => {
  const armedCount = usbArmed ? 2 : 1;

  return (
    <View style={styles.tray}>
      {/* Interactive Teenage Pocket Mechanical Keyboard */}
      <PocketKeyboard onSliderActiveChange={onSliderActiveChange} />

      {/* Module label row */}
      <View style={styles.labelRow}>
        <Text style={styles.moduleTitle} numberOfLines={1}>
          BANKING BYPASS SWITCHES
        </Text>
        <Text style={styles.armedLabel}>{armedCount} ARMED</Text>
      </View>

      {/* Dual tactile mechanical switches */}
      <View style={styles.switchRow}>
        {/* SW-01: Signature Safety Orange mechanical switch */}
        <TactileKey
          style={styles.switchCol}
          onPress={onPressUsb}
          onLongPress={onLongPressUsb}
          faceColor={Colors.safetyOrange}
          lipColor={Colors.borderDark}
          borderColor={Colors.borderDark}
          borderWidth={1.5}
          borderRadius={10}
          lipHeight={4}
          haptic="medium"
          surfaceStyle={styles.switchFace}
          accessibilityLabel={usbItem.title}
        >
          <View style={styles.switchTop}>
            <Text style={styles.swCodeDark}>SW-01</Text>
            <View
              style={[
                styles.indicatorDot,
                { backgroundColor: usbArmed ? Colors.borderDark : 'rgba(20,20,20,0.35)' },
              ]}
            />
          </View>
          <Text style={styles.switchTitleDark} numberOfLines={1}>
            USB Debug
          </Text>
          <Text style={styles.switchHintDark} numberOfLines={1}>
            {usbArmed ? 'ACTIVE • TAP TO OFF' : 'TAP TO TOGGLE'}
          </Text>
        </TactileKey>

        {/* SW-02: Matte Charcoal mechanical switch */}
        <TactileKey
          style={styles.switchCol}
          onPress={onPressAccessibility}
          onLongPress={onLongPressAccessibility}
          faceColor={Colors.charcoal}
          lipColor={Colors.charcoalLip}
          borderColor={Colors.borderDark}
          borderWidth={1.5}
          borderRadius={10}
          lipHeight={4}
          haptic="medium"
          surfaceStyle={styles.switchFace}
          accessibilityLabel={accessibilityItem.title}
        >
          <View style={styles.switchTop}>
            <Text style={styles.swCodeOrange}>SW-02</Text>
            <View style={[styles.indicatorDot, { backgroundColor: Colors.safetyOrange }]} />
          </View>
          <Text style={styles.switchTitleLight} numberOfLines={1}>
            Accessibility
          </Text>
          <Text style={styles.switchHintLight} numberOfLines={1}>
            TAP TO TOGGLE
          </Text>
        </TactileKey>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  tray: {
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 16,
    padding: 12,
    borderRadius: 16,
    backgroundColor: Colors.tray,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  moduleTitle: {
    fontFamily: Fonts.display,
    fontSize: 10.5,
    color: Colors.textPrimary,
    letterSpacing: 0.2,
    flex: 1,
    paddingRight: 6,
  },
  armedLabel: {
    fontFamily: Fonts.monoBold,
    fontSize: 10,
    color: Colors.orangeText,
    letterSpacing: 0.4,
  },
  switchRow: {
    flexDirection: 'row',
    gap: 10,
  },
  switchCol: {
    flex: 1,
  },
  switchFace: {
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  switchTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  swCodeDark: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.borderDark,
    letterSpacing: 0.5,
  },
  swCodeOrange: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.safetyOrange,
    letterSpacing: 0.5,
  },
  indicatorDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  switchTitleDark: {
    fontFamily: Fonts.sansBold,
    fontSize: 15,
    color: Colors.borderDark,
    letterSpacing: -0.2,
  },
  switchHintDark: {
    fontFamily: Fonts.mono,
    fontSize: 8.5,
    color: Colors.borderDark,
    marginTop: 2,
    letterSpacing: 0.3,
  },
  switchTitleLight: {
    fontFamily: Fonts.sansBold,
    fontSize: 15,
    color: Colors.textWhite,
    letterSpacing: -0.2,
  },
  switchHintLight: {
    fontFamily: Fonts.mono,
    fontSize: 8.5,
    color: Colors.textOnDarkMuted,
    marginTop: 2,
    letterSpacing: 0.3,
  },
});
