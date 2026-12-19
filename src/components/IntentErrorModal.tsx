import React from 'react';
import { View, Text, StyleSheet, Modal } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors, Fonts } from '../theme/colors';
import { TactileKey } from './TactileKey';

interface IntentErrorModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  errorMessage?: string;
  onOpenRootSettings: () => void;
}

export const IntentErrorModal: React.FC<IntentErrorModalProps> = ({
  visible,
  onClose,
  title,
  errorMessage,
  onOpenRootSettings,
}) => {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.panelOuter}>
          <View style={styles.panelLip} />
          <View style={styles.modalContent}>
            <View style={styles.badgeRow}>
              <View style={styles.ledOrange} />
              <Text style={styles.badgeText}>ERR • OEM ROUTE BLOCKED</Text>
            </View>

            <Text style={styles.modalTitle}>SCREEN MOVED</Text>
            <Text style={styles.modalBody}>
              Your device&apos;s custom skin (One UI / MIUI / ColorOS) may have moved &quot;{title}&quot; to a restricted location.
            </Text>

            {errorMessage && (
              <View style={styles.errorLog}>
                <Text style={styles.errorLogText}>{errorMessage}</Text>
              </View>
            )}

            <TactileKey
              style={styles.fullWidth}
              onPress={onOpenRootSettings}
              faceColor={Colors.safetyOrange}
              lipColor={Colors.borderDark}
              borderColor={Colors.borderDark}
              borderWidth={1.5}
              borderRadius={10}
              lipHeight={3}
              haptic="medium"
              surfaceStyle={styles.primaryBtnFace}
            >
              <MaterialCommunityIcons name="cog" size={16} color={Colors.borderDark} />
              <Text style={styles.primaryBtnText}>OPEN MAIN SETTINGS</Text>
            </TactileKey>

            <TactileKey
              style={[styles.fullWidth, { marginTop: 8 }]}
              onPress={onClose}
              faceColor={Colors.keycap}
              lipColor={Colors.keycapLip}
              borderColor={Colors.keycapBorder}
              borderRadius={10}
              lipHeight={2}
              surfaceStyle={styles.cancelBtnFace}
            >
              <Text style={styles.cancelBtnText}>DISMISS</Text>
            </TactileKey>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(20, 20, 20, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  panelOuter: {
    width: '100%',
    maxWidth: 360,
    paddingBottom: 4,
    position: 'relative',
  },
  panelLip: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 4,
    bottom: 0,
    borderRadius: 16,
    backgroundColor: Colors.keycapLip,
    borderWidth: 1.5,
    borderColor: Colors.borderDark,
  },
  modalContent: {
    backgroundColor: Colors.canvas,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1.5,
    borderColor: Colors.borderDark,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  ledOrange: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.safetyOrange,
  },
  badgeText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.orangeText,
    letterSpacing: 0.6,
  },
  modalTitle: {
    fontFamily: Fonts.display,
    fontSize: 16,
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  modalBody: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 18,
    marginBottom: 12,
  },
  errorLog: {
    backgroundColor: Colors.searchWell,
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
    marginBottom: 14,
  },
  errorLogText: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    color: Colors.textPrimary,
  },
  fullWidth: {
    width: '100%',
  },
  primaryBtnFace: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  primaryBtnText: {
    fontFamily: Fonts.monoBold,
    fontSize: 11,
    color: Colors.borderDark,
    letterSpacing: 0.5,
  },
  cancelBtnFace: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  cancelBtnText: {
    fontFamily: Fonts.monoBold,
    fontSize: 10.5,
    color: Colors.textPrimary,
    letterSpacing: 0.6,
  },
});
