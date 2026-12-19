import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableWithoutFeedback,
  Alert,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors, Fonts } from '../theme/colors';
import { SettingItem } from '../types';
import { NativeBridge } from '../services/nativeBridgeService';
import { TactileKey } from './TactileKey';

interface CardActionsModalProps {
  visible: boolean;
  item: SettingItem | null;
  isPinned: boolean;
  onClose: () => void;
  onTogglePin: (id: string) => void;
  onOpenTileAssign: (item: SettingItem) => void;
  onDeleteCustom?: (item: SettingItem) => void;
  onToggleComplete?: () => void;
}

export const CardActionsModal: React.FC<CardActionsModalProps> = ({
  visible,
  item,
  isPinned,
  onClose,
  onTogglePin,
  onOpenTileAssign,
  onDeleteCustom,
  onToggleComplete,
}) => {
  if (!item) return null;

  const handlePinToHomeScreen = async () => {
    onClose();
    const res = await NativeBridge.pinToHomeScreen(item);
    if (res.success) {
      Alert.alert(
        'Pin Request Sent',
        `Confirm the system prompt to pin "${item.title}" to your home screen.\n\nNote: On Xiaomi/MIUI, ensure "Home screen shortcuts" permission is enabled for Redirect in App Info.`
      );
    } else {
      Alert.alert(
        'Launcher Note',
        res.error || 'Your device launcher did not accept the pin request. Try adding a Redirect Home Widget instead.'
      );
    }
  };

  const handleDirectToggle = async () => {
    const key = item.directToggleKey!;
    const table = item.directToggleTable || 'global';
    const hasPerm = await NativeBridge.hasWriteSecureSettingsPermission();
    if (!hasPerm) {
      Alert.alert(
        'Permission Required',
        'To toggle settings directly inside the app, grant WRITE_SECURE_SETTINGS via ADB on your PC:\n\nadb shell pm grant com.redirect.settings android.permission.WRITE_SECURE_SETTINGS'
      );
      return;
    }

    let ok = false;
    let nextState = false;
    if (table === 'global') {
      const current = await NativeBridge.getGlobalSetting(key, 0);
      const nextVal = current === 1 ? 0 : 1;
      ok = await NativeBridge.setGlobalSetting(key, nextVal);
      nextState = nextVal === 1;
    } else {
      const current = await NativeBridge.getSecureSetting(key);
      const nextVal = current === '1' ? '0' : '1';
      ok = await NativeBridge.setSecureSetting(key, nextVal);
      nextState = nextVal === '1';
    }

    if (ok) {
      onToggleComplete?.();
      Alert.alert(
        'Setting Toggled',
        `${item.title} has been switched ${nextState ? 'ON' : 'OFF'} directly!`
      );
      onClose();
    } else {
      Alert.alert('Toggle Failed', 'Could not update setting value.');
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.modalRoot}>
        <TouchableWithoutFeedback onPress={onClose}>
          <View style={[StyleSheet.absoluteFill, styles.backdrop]} />
        </TouchableWithoutFeedback>

        <View style={styles.panelOuter}>
          <View style={styles.panelLip} />
          <View style={styles.panelCard}>
            {/* Header */}
            <View style={styles.headerRow}>
              <View style={styles.iconBox}>
                <MaterialCommunityIcons name={item.icon as any} size={20} color={Colors.safetyOrange} />
              </View>
              <View style={styles.headerTextCol}>
                <Text style={styles.itemCode}>KEY ACTION MENU</Text>
                <Text style={styles.itemTitle} numberOfLines={1}>{item.title}</Text>
              </View>
              <TactileKey
                onPress={onClose}
                faceColor={Colors.keycap}
                lipColor={Colors.keycapLip}
                borderColor={Colors.keycapBorder}
                borderRadius={7}
                lipHeight={2}
                surfaceStyle={styles.closeBtn}
              >
                <MaterialCommunityIcons name="close" size={16} color={Colors.textPrimary} />
              </TactileKey>
            </View>

            <View style={styles.actionsStack}>
              {item.directToggleKey && (
                <TactileKey
                  onPress={handleDirectToggle}
                  faceColor={Colors.safetyOrange}
                  lipColor={Colors.borderDark}
                  borderColor={Colors.borderDark}
                  borderWidth={1.5}
                  borderRadius={10}
                  lipHeight={3}
                  haptic="medium"
                  surfaceStyle={styles.actionFace}
                >
                  <MaterialCommunityIcons name="toggle-switch" size={20} color={Colors.borderDark} />
                  <View style={styles.actionDetails}>
                    <Text style={[styles.actionTitle, { color: Colors.borderDark }]}>
                      Toggle Directly
                    </Text>
                    <Text style={[styles.actionSub, { color: Colors.borderDark }]}>
                      FLIP ON/OFF WITHOUT OPENING SETTINGS
                    </Text>
                  </View>
                  <Text style={[styles.goTag, { color: Colors.borderDark }]}>→</Text>
                </TactileKey>
              )}

              <TactileKey
                onPress={handlePinToHomeScreen}
                faceColor={Colors.keycap}
                lipColor={Colors.keycapLip}
                borderColor={Colors.keycapBorder}
                borderRadius={10}
                lipHeight={3}
                surfaceStyle={styles.actionFace}
              >
                <MaterialCommunityIcons name="home-plus-outline" size={19} color={Colors.textPrimary} />
                <View style={styles.actionDetails}>
                  <Text style={styles.actionTitle}>Add to Home Screen</Text>
                  <Text style={styles.actionSub}>1-TAP LAUNCHER KEYCAP</Text>
                </View>
                <Text style={styles.goTag}>GO →</Text>
              </TactileKey>

              <TactileKey
                onPress={() => {
                  onClose();
                  onOpenTileAssign(item);
                }}
                faceColor={Colors.keycap}
                lipColor={Colors.keycapLip}
                borderColor={Colors.keycapBorder}
                borderRadius={10}
                lipHeight={3}
                surfaceStyle={styles.actionFace}
              >
                <MaterialCommunityIcons name="view-dashboard-outline" size={19} color={Colors.textPrimary} />
                <View style={styles.actionDetails}>
                  <Text style={styles.actionTitle}>Assign Quick Tile</Text>
                  <Text style={styles.actionSub}>NOTIFICATION SHADE SLOT 1 / 2 / 3</Text>
                </View>
                <Text style={styles.goTag}>GO →</Text>
              </TactileKey>

              <TactileKey
                onPress={() => {
                  onTogglePin(item.id);
                  onClose();
                }}
                faceColor={isPinned ? Colors.charcoal : Colors.keycap}
                lipColor={isPinned ? Colors.charcoalLip : Colors.keycapLip}
                borderColor={isPinned ? Colors.borderDark : Colors.keycapBorder}
                borderRadius={10}
                lipHeight={3}
                surfaceStyle={styles.actionFace}
              >
                <MaterialCommunityIcons
                  name={isPinned ? 'star-off-outline' : 'star-outline'}
                  size={19}
                  color={isPinned ? Colors.safetyOrange : Colors.textPrimary}
                />
                <View style={styles.actionDetails}>
                  <Text style={[styles.actionTitle, isPinned && { color: Colors.textWhite }]}>
                    {isPinned ? 'Unpin from BANK-A' : 'Pin to BANK-A'}
                  </Text>
                  <Text style={[styles.actionSub, isPinned && { color: Colors.textOnDarkMuted }]}>
                    KEYCAPS & BENTO WIDGET
                  </Text>
                </View>
                <Text style={[styles.goTag, isPinned && { color: Colors.safetyOrange }]}>
                  {isPinned ? 'OFF' : 'PIN'}
                </Text>
              </TactileKey>

              {item.isCustom && onDeleteCustom && (
                <TactileKey
                  onPress={() => {
                    onClose();
                    onDeleteCustom(item);
                  }}
                  faceColor={Colors.keycap}
                  lipColor={Colors.keycapLip}
                  borderColor={Colors.safetyOrange}
                  borderRadius={10}
                  lipHeight={3}
                  surfaceStyle={styles.actionFace}
                >
                  <MaterialCommunityIcons name="trash-can-outline" size={19} color={Colors.orangeText} />
                  <View style={styles.actionDetails}>
                    <Text style={[styles.actionTitle, { color: Colors.orangeText }]}>
                      Delete Custom Key
                    </Text>
                    <Text style={styles.actionSub}>REMOVE FROM CATALOG</Text>
                  </View>
                  <Text style={styles.goTag}>DEL</Text>
                </TactileKey>
              )}
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  backdrop: {
    backgroundColor: 'rgba(20, 20, 20, 0.45)',
  },
  panelOuter: {
    width: '100%',
    maxWidth: 400,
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
  panelCard: {
    backgroundColor: Colors.canvas,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1.5,
    borderColor: Colors.borderDark,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: Colors.keycap,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextCol: {
    flex: 1,
    marginHorizontal: 10,
  },
  itemCode: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    color: Colors.textSecondary,
    letterSpacing: 0.8,
  },
  itemTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 15,
    color: Colors.textPrimary,
  },
  closeBtn: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionsStack: {
    gap: 8,
  },
  actionFace: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 10,
  },
  actionDetails: {
    flex: 1,
  },
  actionTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: Colors.textPrimary,
  },
  actionSub: {
    fontFamily: Fonts.mono,
    fontSize: 8.5,
    color: Colors.textSecondary,
    letterSpacing: 0.3,
    marginTop: 1,
  },
  goTag: {
    fontFamily: Fonts.monoBold,
    fontSize: 10.5,
    color: Colors.orangeText,
    letterSpacing: 0.4,
  },
});
