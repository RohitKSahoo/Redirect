import React, { useState, useEffect } from 'react';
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
import { NativeBridge, QuickTileSlotState } from '../services/nativeBridgeService';
import { TactileKey } from './TactileKey';

interface QuickTileAssignModalProps {
  visible: boolean;
  targetItem: SettingItem | null;
  onClose: () => void;
}

export const QuickTileAssignModal: React.FC<QuickTileAssignModalProps> = ({
  visible,
  targetItem,
  onClose,
}) => {
  const [slots, setSlots] = useState<QuickTileSlotState>({
    slot1: null,
    slot2: null,
    slot3: null,
  });

  const loadSlots = async () => {
    const current = await NativeBridge.getQuickTileSlots();
    setSlots(current);
  };

  useEffect(() => {
    let isMounted = true;
    if (visible) {
      NativeBridge.getQuickTileSlots().then(res => {
        if (isMounted) setSlots(res);
      });
    }
    return () => {
      isMounted = false;
    };
  }, [visible]);

  const handleAssignToSlot = async (slotNum: 1 | 2 | 3) => {
    if (!targetItem) return;
    const success = await NativeBridge.setQuickTileSlot(slotNum, targetItem);
    if (success) {
      await loadSlots();
      const addedViaSystem = await NativeBridge.requestAddTileToShade(slotNum);
      if (!addedViaSystem) {
        Alert.alert(
          'Quick Tile Assigned!',
          `"${targetItem.title}" is now set to Notification Tile Slot ${slotNum}.\n\nTo use it: Swipe down your notification shade, tap the pencil (edit) icon, and drag "Redirect Slot ${slotNum}" into your active tiles.`
        );
      }
      onClose();
    } else {
      Alert.alert('Error', 'Could not assign Quick Tile on this device.');
    }
  };

  const handleClearSlot = async (slotNum: 1 | 2 | 3) => {
    await NativeBridge.setQuickTileSlot(slotNum, null);
    await loadSlots();
  };

  const renderSlotCard = (slotNum: 1 | 2 | 3, item: SettingItem | null) => {
    const isTargetAssigned = Boolean(targetItem && item?.id === targetItem.id);

    return (
      <View key={slotNum} style={styles.slotRow}>
        <View style={[styles.slotBadge, isTargetAssigned && styles.slotBadgeActive]}>
          <Text style={[styles.slotBadgeText, isTargetAssigned && styles.slotBadgeTextActive]}>
            T-{slotNum}
          </Text>
        </View>

        <View style={styles.slotInfo}>
          <Text style={styles.slotTitle} numberOfLines={1}>
            {item ? item.title : 'Empty Slot'}
          </Text>
          <Text style={styles.slotSubtitle} numberOfLines={1}>
            {item ? item.intent.action : 'UNASSIGNED'}
          </Text>
        </View>

        <View style={styles.slotActions}>
          {targetItem && (
            <TactileKey
              onPress={() => handleAssignToSlot(slotNum)}
              faceColor={isTargetAssigned ? Colors.safetyOrange : Colors.charcoal}
              lipColor={Colors.borderDark}
              borderColor={Colors.borderDark}
              borderRadius={7}
              lipHeight={2}
              surfaceStyle={styles.assignBtn}
            >
              <Text style={[styles.assignBtnText, isTargetAssigned && { color: Colors.borderDark }]}>
                {isTargetAssigned ? 'ACTIVE' : 'SET'}
              </Text>
            </TactileKey>
          )}
          {item && (
            <TactileKey
              onPress={() => handleClearSlot(slotNum)}
              faceColor={Colors.keycap}
              lipColor={Colors.keycapLip}
              borderColor={Colors.keycapBorder}
              borderRadius={7}
              lipHeight={2}
              surfaceStyle={styles.clearBtn}
            >
              <MaterialCommunityIcons name="close" size={14} color={Colors.textPrimary} />
            </TactileKey>
          )}
        </View>
      </View>
    );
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
            <View style={styles.headerRow}>
              <View style={styles.headerTextCol}>
                <Text style={styles.headerCode}>SHADE CONTROLLER</Text>
                <Text style={styles.modalTitle}>QUICK TILES</Text>
                {targetItem && (
                  <Text style={styles.modalSubtitle} numberOfLines={1}>
                    Map &quot;{targetItem.title}&quot;
                  </Text>
                )}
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

            <View style={styles.slotsContainer}>
              {renderSlotCard(1, slots.slot1)}
              {renderSlotCard(2, slots.slot2)}
              {renderSlotCard(3, slots.slot3)}
            </View>

            <View style={styles.instructionsBox}>
              <View style={styles.ledGreen} />
              <Text style={styles.instructionsText}>
                PULL DOWN SHADE → EDIT → DRAG &quot;REDIRECT SLOT&quot; INTO ACTIVE TILES
              </Text>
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
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
    marginBottom: 12,
  },
  headerTextCol: {
    flex: 1,
    paddingRight: 10,
  },
  headerCode: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    color: Colors.textSecondary,
    letterSpacing: 0.9,
  },
  modalTitle: {
    fontFamily: Fonts.display,
    fontSize: 16,
    color: Colors.textPrimary,
    marginTop: 2,
  },
  modalSubtitle: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotsContainer: {
    gap: 8,
  },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.keycap,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
    gap: 8,
  },
  slotBadge: {
    backgroundColor: Colors.tray,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
    paddingHorizontal: 7,
    paddingVertical: 5,
    borderRadius: 6,
  },
  slotBadgeActive: {
    backgroundColor: Colors.safetyOrange,
    borderColor: Colors.borderDark,
  },
  slotBadgeText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.textPrimary,
    letterSpacing: 0.4,
  },
  slotBadgeTextActive: {
    color: Colors.borderDark,
  },
  slotInfo: {
    flex: 1,
  },
  slotTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: Colors.textPrimary,
  },
  slotSubtitle: {
    fontFamily: Fonts.mono,
    fontSize: 8.5,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  slotActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  assignBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  assignBtnText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.textWhite,
    letterSpacing: 0.5,
  },
  clearBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  instructionsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.tray,
    padding: 10,
    borderRadius: 8,
    marginTop: 12,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
  },
  ledGreen: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.ledGreen,
  },
  instructionsText: {
    flex: 1,
    fontFamily: Fonts.mono,
    fontSize: 8.5,
    color: Colors.textSecondary,
    lineHeight: 13,
    letterSpacing: 0.3,
  },
});
