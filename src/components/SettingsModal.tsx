import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TouchableOpacity,
  TouchableWithoutFeedback,
  TextInput,
  Linking,
  Platform,
  Alert,
  StatusBar as RNStatusBar,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors, Fonts } from '../theme/colors';
import { DeviceContext, KeySoundProfile, SettingItem } from '../types';
import { NativeBridge, QuickTileSlotState } from '../services/nativeBridgeService';
import { UpdaterService, UpdateInfo } from '../services/updaterService';
import { useSound } from '../context/SoundContext';
import { TactileKey } from './TactileKey';

interface SettingsModalProps {
  visible: boolean;
  onClose: () => void;
  deviceContext: DeviceContext;
  allAvailableSettings: SettingItem[];
  onUpdateAvailable?: (info: UpdateInfo) => void;
}

const SOUND_PROFILES: { id: KeySoundProfile; label: string }[] = [
  { id: 'thock', label: 'THOCK' },
  { id: 'clicky', label: 'CLICKY' },
  { id: 'beep', label: 'BEEP' },
  { id: 'mute', label: 'MUTE' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  visible,
  onClose,
  deviceContext,
  allAvailableSettings,
  onUpdateAvailable,
}) => {
  const topInset = Platform.OS === 'android' ? (RNStatusBar.currentHeight || 28) + 8 : 44;
  const { soundProfile, soundVolume, setSoundProfile, playKeyClick } = useSound();

  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [appVersion, setAppVersion] = useState('1.0.0');
  const [statusDialog, setStatusDialog] = useState<{
    visible: boolean;
    badge: string;
    title: string;
    message: string;
    isError?: boolean;
  }>({ visible: false, badge: '', title: '', message: '' });
  const [isTilesDropdownOpen, setIsTilesDropdownOpen] = useState(true);
  const [activeSlotPicker, setActiveSlotPicker] = useState<1 | 2 | 3 | null>(null);
  const [slotPickerSearch, setSlotPickerSearch] = useState('');
  const [slots, setSlots] = useState<QuickTileSlotState>({
    slot1: null,
    slot2: null,
    slot3: null,
  });

  useEffect(() => {
    let isMounted = true;
    if (visible) {
      NativeBridge.getQuickTileSlots().then(res => {
        if (isMounted) setSlots(res);
      });
      UpdaterService.getAppVersion().then(v => {
        if (isMounted && v?.versionName) setAppVersion(v.versionName);
      }).catch(() => {});
    }
    return () => {
      isMounted = false;
    };
  }, [visible]);

  const handleManualUpdateCheck = async () => {
    setCheckingUpdate(true);
    try {
      const info = await UpdaterService.checkForUpdates(true);
      if (info.hasUpdate) {
        onUpdateAvailable?.(info);
      } else {
        setStatusDialog({
          visible: true,
          badge: 'SYNC • LATEST BUILD',
          title: 'UP TO DATE',
          message: `You're on the latest version (v${info.currentVersion}).`,
          isError: false,
        });
      }
    } catch (e: any) {
      setStatusDialog({
        visible: true,
        badge: 'ERR • CHECK FAILED',
        title: 'CHECK FAILED',
        message: e?.message || 'Could not reach GitHub Releases. Please try again.',
        isError: true,
      });
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleLinkSlot = async (slotNum: 1 | 2 | 3, item: SettingItem) => {
    playKeyClick();
    const success = await NativeBridge.setQuickTileSlot(slotNum, item);
    if (success) {
      setSlots(prev => ({ ...prev, [`slot${slotNum}`]: item }));
      setActiveSlotPicker(null);
      setSlotPickerSearch('');
      const addedViaSystem = await NativeBridge.requestAddTileToShade(slotNum);
      if (!addedViaSystem) {
        Alert.alert(
          'Quick Tile Linked!',
          `"${item.title}" is now linked to Tile ${slotNum}.\n\nPull down your notification shade, tap edit, and drag "Redirect Slot ${slotNum}" into active tiles.`
        );
      }
    } else {
      Alert.alert('Error', 'Could not link Quick Tile on this device.');
    }
  };

  const handleClearSlot = async (slotNum: 1 | 2 | 3) => {
    await NativeBridge.setQuickTileSlot(slotNum, null);
    setSlots(prev => ({ ...prev, [`slot${slotNum}`]: null }));
    if (activeSlotPicker === slotNum) setActiveSlotPicker(null);
  };

  const handleOpenGithub = async () => {
    const url = 'https://github.com/RohitKSahoo';
    try {
      if (await Linking.canOpenURL(url)) await Linking.openURL(url);
    } catch {
      // Ignore link error
    }
  };

  const filteredPickerShortcuts = useMemo(() => {
    const q = slotPickerSearch.trim().toLowerCase();
    if (!q) return allAvailableSettings;
    return allAvailableSettings.filter(
      item =>
        item.title.toLowerCase().includes(q) ||
        item.shortDescription.toLowerCase().includes(q) ||
        item.keywords.some(k => k.toLowerCase().includes(q))
    );
  }, [allAvailableSettings, slotPickerSearch]);

  const renderSlotRow = (slotNum: 1 | 2 | 3, item: SettingItem | null) => {
    const isPickerOpen = activeSlotPicker === slotNum;

    return (
      <View key={slotNum} style={styles.slotWrapper}>
        <View style={styles.slotMainRow}>
          <View style={[styles.slotBadge, item && styles.slotBadgeActive]}>
            <Text style={[styles.slotBadgeText, item && styles.slotBadgeTextActive]}>
              T-{slotNum}
            </Text>
          </View>

          <View style={styles.slotInfo}>
            <Text style={styles.slotTitle} numberOfLines={1}>
              {item ? item.title : 'Empty Slot'}
            </Text>
            <Text style={styles.slotSub} numberOfLines={1}>
              {item ? 'LINKED • SHADE ACTIVE' : 'UNLINKED • GEAR ICON'}
            </Text>
          </View>

          <View style={styles.slotActions}>
            <TactileKey
              onPress={() => {
                setActiveSlotPicker(isPickerOpen ? null : slotNum);
                setSlotPickerSearch('');
              }}
              faceColor={item ? Colors.keycap : Colors.charcoal}
              lipColor={item ? Colors.keycapLip : Colors.charcoalLip}
              borderColor={item ? Colors.keycapBorder : Colors.borderDark}
              borderRadius={6}
              lipHeight={2}
              surfaceStyle={styles.smallKeyFace}
            >
              <Text style={[styles.smallKeyText, !item && { color: Colors.textWhite }]}>
                {isPickerOpen ? 'CLOSE' : item ? 'SWAP' : 'LINK'}
              </Text>
            </TactileKey>

            {item && (
              <TactileKey
                onPress={() => handleClearSlot(slotNum)}
                faceColor={Colors.keycap}
                lipColor={Colors.keycapLip}
                borderColor={Colors.keycapBorder}
                borderRadius={6}
                lipHeight={2}
                surfaceStyle={styles.clearKeyFace}
              >
                <MaterialCommunityIcons name="close" size={14} color={Colors.textPrimary} />
              </TactileKey>
            )}
          </View>
        </View>

        {isPickerOpen && (
          <View style={styles.pickerBox}>
            <View style={styles.pickerSearchWell}>
              <MaterialCommunityIcons name="magnify" size={15} color={Colors.textSecondary} />
              <TextInput
                style={styles.pickerSearchInput}
                placeholder="Query shortcuts..."
                placeholderTextColor={Colors.textMuted}
                value={slotPickerSearch}
                onChangeText={setSlotPickerSearch}
                autoCapitalize="none"
              />
              {slotPickerSearch.length > 0 && (
                <TouchableOpacity onPress={() => setSlotPickerSearch('')}>
                  <MaterialCommunityIcons name="close" size={14} color={Colors.textSecondary} />
                </TouchableOpacity>
              )}
            </View>

            <ScrollView
              style={styles.pickerScroll}
              nestedScrollEnabled
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {filteredPickerShortcuts.map((sc, idx) => (
                <TouchableOpacity
                  key={sc.id}
                  style={[
                    styles.pickerRow,
                    idx < filteredPickerShortcuts.length - 1 && styles.rowBorder,
                  ]}
                  onPress={() => handleLinkSlot(slotNum, sc)}
                  activeOpacity={0.7}
                >
                  <MaterialCommunityIcons
                    name={sc.icon as any}
                    size={16}
                    color={Colors.textPrimary}
                  />
                  <Text style={styles.pickerRowTitle} numberOfLines={1}>
                    {sc.title}
                  </Text>
                  <Text style={styles.goTag}>SET →</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={[styles.container, { paddingTop: topInset }]}>
        {/* Header */}
        <View style={styles.headerBar}>
          <View>
            <Text style={styles.modelLabel}>MODULE CONFIG</Text>
            <Text style={styles.headerTitle}>SETTINGS</Text>
          </View>
          <TactileKey
            onPress={onClose}
            faceColor={Colors.keycap}
            lipColor={Colors.keycapLip}
            borderColor={Colors.keycapBorder}
            borderRadius={8}
            lipHeight={2}
            surfaceStyle={styles.closeBtn}
          >
            <MaterialCommunityIcons name="close" size={18} color={Colors.textPrimary} />
          </TactileKey>
        </View>

        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* SECTION 1: SOUND ENGINE */}
          <Text style={styles.sectionLabel}>SWITCH AUDIO ENGINE</Text>
          <View style={styles.tray}>
            <View style={styles.soundHeaderRow}>
              <Text style={styles.soundMeta}>
                PROFILE: {soundProfile.toUpperCase()}
              </Text>
              <Text style={styles.soundMetaOrange}>
                VOL {Math.round(soundVolume * 100)}%
              </Text>
            </View>
            <View style={styles.soundGrid}>
              {SOUND_PROFILES.map(p => {
                const isActive = soundProfile === p.id;
                return (
                  <TactileKey
                    key={p.id}
                    style={{ flex: 1 }}
                    onPress={() => {
                      setSoundProfile(p.id);
                      if (p.id !== 'mute') {
                        NativeBridge.playKeySound(p.id, soundVolume, 0);
                      }
                    }}
                    playSound={false}
                    faceColor={isActive ? Colors.safetyOrange : Colors.keycap}
                    lipColor={isActive ? Colors.borderDark : Colors.keycapLip}
                    borderColor={isActive ? Colors.borderDark : Colors.keycapBorder}
                    borderWidth={isActive ? 1.5 : 1}
                    borderRadius={8}
                    lipHeight={2.5}
                    surfaceStyle={styles.soundBtnFace}
                  >
                    <Text
                      style={[
                        styles.soundBtnText,
                        isActive && { color: Colors.borderDark },
                      ]}
                    >
                      {p.label}
                    </Text>
                  </TactileKey>
                );
              })}
            </View>
          </View>

          {/* SECTION 2: DEVICE ENVIRONMENT */}
          <Text style={styles.sectionLabel}>DEVICE ENVIRONMENT</Text>
          <View style={styles.plateOuter}>
            <View style={styles.plateLip} />
            <View style={styles.plate}>
              <View style={[styles.dataRow, styles.rowBorder]}>
                <Text style={styles.dataLabel}>MANUFACTURER</Text>
                <Text style={styles.dataValue}>{deviceContext.brand}</Text>
              </View>
              <View style={[styles.dataRow, styles.rowBorder]}>
                <Text style={styles.dataLabel}>MODEL</Text>
                <Text style={styles.dataValue}>{deviceContext.modelName}</Text>
              </View>
              <View style={[styles.dataRow, styles.rowBorder]}>
                <Text style={styles.dataLabel}>ANDROID OS</Text>
                <Text style={styles.dataValue}>v{deviceContext.osVersion}</Text>
              </View>
              <View style={[styles.dataRow, styles.rowBorder]}>
                <Text style={styles.dataLabel}>API LEVEL</Text>
                <Text style={styles.dataValue}>{deviceContext.apiLevel}</Text>
              </View>
              <View style={styles.dataRow}>
                <Text style={styles.dataLabel}>INTENT ENGINE</Text>
                <View style={styles.ledPill}>
                  <View style={styles.ledGreen} />
                  <Text style={styles.ledPillText}>
                    {deviceContext.isSupportedOem ? 'OEM PROFILE' : 'AOSP STD'}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* SECTION 3: QUICK SETTINGS TILES */}
          <Text style={styles.sectionLabel}>QUICK SETTINGS TILES</Text>
          <View style={styles.tray}>
            <TouchableOpacity
              style={styles.tilesHeader}
              onPress={() => {
                playKeyClick();
                setIsTilesDropdownOpen(prev => !prev);
              }}
              activeOpacity={0.8}
            >
              <View>
                <Text style={styles.tilesTitle}>Notification Shade Slots</Text>
                <Text style={styles.tilesSub}>
                  {isTilesDropdownOpen ? 'CONFIGURE T-1 / T-2 / T-3 BELOW' : 'TAP TO EXPAND'}
                </Text>
              </View>
              <MaterialCommunityIcons
                name={isTilesDropdownOpen ? 'chevron-up' : 'chevron-down'}
                size={20}
                color={Colors.textPrimary}
              />
            </TouchableOpacity>

            {isTilesDropdownOpen && (
              <View style={styles.slotsStack}>
                {renderSlotRow(1, slots.slot1)}
                {renderSlotRow(2, slots.slot2)}
                {renderSlotRow(3, slots.slot3)}
              </View>
            )}
          </View>

          {/* SECTION 4: COMING SOON */}
          <Text style={styles.sectionLabel}>UPCOMING MODULES</Text>
          <View style={styles.plateOuter}>
            <View style={styles.plateLip} />
            <View style={styles.plate}>
              <View style={[styles.dataRow, styles.rowBorder]}>
                <View style={styles.upcomingLeft}>
                  <MaterialCommunityIcons name="shield-check-outline" size={18} color={Colors.textPrimary} />
                  <Text style={styles.dataValue}>Stealth Shield (UPI Cloak)</Text>
                </View>
                <Text style={styles.soonBadge}>SOON</Text>
              </View>
              <View style={styles.dataRow}>
                <View style={styles.upcomingLeft}>
                  <MaterialCommunityIcons name="radar" size={18} color={Colors.textPrimary} />
                  <Text style={styles.dataValue}>Live Screen Detect</Text>
                </View>
                <Text style={styles.soonBadge}>SOON</Text>
              </View>
            </View>
          </View>

          {/* SECTION 5: SOFTWARE UPDATE */}
          <Text style={styles.sectionLabel}>SOFTWARE UPDATE</Text>
          <View style={styles.plateOuter}>
            <View style={styles.plateLip} />
            <View style={styles.plate}>
              <View style={styles.dataRow}>
                <View>
                  <Text style={styles.dataValue}>Redirect v{appVersion}</Text>
                  <Text style={styles.dataLabel}>GITHUB RELEASES • ETAG CACHED</Text>
                </View>
                <TactileKey
                  onPress={handleManualUpdateCheck}
                  disabled={checkingUpdate}
                  faceColor={Colors.safetyOrange}
                  lipColor={Colors.borderDark}
                  borderColor={Colors.borderDark}
                  borderWidth={1.5}
                  borderRadius={7}
                  lipHeight={2}
                  surfaceStyle={styles.smallKeyFace}
                >
                  <Text style={[styles.smallKeyText, { color: Colors.borderDark }]}>
                    {checkingUpdate ? 'CHECKING...' : 'CHECK'}
                  </Text>
                </TactileKey>
              </View>
            </View>
          </View>

          {/* SECTION 6: DEVELOPER */}
          <Text style={styles.sectionLabel}>DEVELOPER</Text>
          <TactileKey
            onPress={handleOpenGithub}
            faceColor={Colors.charcoal}
            lipColor={Colors.charcoalLip}
            borderColor={Colors.borderDark}
            borderWidth={1.5}
            borderRadius={12}
            lipHeight={3}
            surfaceStyle={styles.githubFace}
          >
            <MaterialCommunityIcons name="github" size={24} color={Colors.safetyOrange} />
            <View style={{ flex: 1 }}>
              <Text style={styles.githubTitle}>RohitKSahoo</Text>
              <Text style={styles.githubSub}>GITHUB.COM/ROHITKSAHOO</Text>
            </View>
            <Text style={styles.githubGo}>GO →</Text>
          </TactileKey>
        </ScrollView>

        {/* Teenage Pocket In-App Status Dialog (replaces stock Android Alert) */}
        <Modal
          visible={statusDialog.visible}
          transparent
          animationType="fade"
          onRequestClose={() => setStatusDialog(prev => ({ ...prev, visible: false }))}
        >
          <View style={styles.dialogRoot}>
            <TouchableWithoutFeedback
              onPress={() => setStatusDialog(prev => ({ ...prev, visible: false }))}
            >
              <View style={[StyleSheet.absoluteFill, styles.dialogBackdrop]} />
            </TouchableWithoutFeedback>
            <View style={styles.dialogOuter}>
              <View style={styles.dialogLip} />
              <View style={styles.dialogCard}>
                <View style={styles.dialogBadgeRow}>
                  <View
                    style={[
                      styles.dialogLed,
                      {
                        backgroundColor: statusDialog.isError
                          ? Colors.safetyOrange
                          : Colors.ledGreen,
                      },
                    ]}
                  />
                  <Text style={styles.dialogBadge}>{statusDialog.badge}</Text>
                </View>
                <Text style={styles.dialogTitle}>{statusDialog.title}</Text>
                <Text style={styles.dialogMessage}>{statusDialog.message}</Text>
                <TactileKey
                  onPress={() => setStatusDialog(prev => ({ ...prev, visible: false }))}
                  faceColor={statusDialog.isError ? Colors.charcoal : Colors.safetyOrange}
                  lipColor={Colors.borderDark}
                  borderColor={Colors.borderDark}
                  borderWidth={1.5}
                  borderRadius={9}
                  lipHeight={3}
                  surfaceStyle={styles.dialogBtnFace}
                >
                  <Text
                    style={[
                      styles.dialogBtnText,
                      statusDialog.isError && { color: Colors.textWhite },
                    ]}
                  >
                    OK
                  </Text>
                </TactileKey>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.canvas,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
    backgroundColor: Colors.canvas,
  },
  modelLabel: {
    fontFamily: Fonts.mono,
    fontSize: 9.5,
    color: Colors.textSecondary,
    letterSpacing: 1.2,
  },
  headerTitle: {
    fontFamily: Fonts.display,
    fontSize: 20,
    color: Colors.textPrimary,
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 36,
  },
  sectionLabel: {
    fontFamily: Fonts.monoBold,
    fontSize: 10,
    color: Colors.textSecondary,
    letterSpacing: 1,
    marginBottom: 8,
    marginTop: 14,
  },
  tray: {
    backgroundColor: Colors.tray,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
    padding: 12,
  },
  soundHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  soundMeta: {
    fontFamily: Fonts.mono,
    fontSize: 9.5,
    color: Colors.textSecondary,
  },
  soundMetaOrange: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.orangeText,
  },
  soundGrid: {
    flexDirection: 'row',
    gap: 6,
  },
  soundBtnFace: {
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  soundBtnText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.textPrimary,
    letterSpacing: 0.4,
  },
  plateOuter: {
    paddingBottom: 3,
    position: 'relative',
  },
  plateLip: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 3,
    bottom: 0,
    borderRadius: 14,
    backgroundColor: Colors.keycapLip,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
  },
  plate: {
    backgroundColor: Colors.keycap,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
    overflow: 'hidden',
  },
  dataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  dataLabel: {
    fontFamily: Fonts.mono,
    fontSize: 9.5,
    color: Colors.textSecondary,
    letterSpacing: 0.5,
  },
  dataValue: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: Colors.textPrimary,
  },
  ledPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.tray,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  ledGreen: {
    width: 6.5,
    height: 6.5,
    borderRadius: 4,
    backgroundColor: Colors.ledGreen,
  },
  ledPillText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9,
    color: Colors.textPrimary,
    letterSpacing: 0.3,
  },
  tilesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tilesTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 14,
    color: Colors.textPrimary,
  },
  tilesSub: {
    fontFamily: Fonts.mono,
    fontSize: 8.5,
    color: Colors.textSecondary,
    marginTop: 2,
    letterSpacing: 0.4,
  },
  slotsStack: {
    marginTop: 12,
    gap: 8,
  },
  slotWrapper: {
    backgroundColor: Colors.keycap,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
    padding: 10,
  },
  slotMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  slotBadge: {
    backgroundColor: Colors.tray,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 5,
  },
  slotBadgeActive: {
    backgroundColor: Colors.safetyOrange,
    borderColor: Colors.borderDark,
  },
  slotBadgeText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.textPrimary,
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
  slotSub: {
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
  smallKeyFace: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  smallKeyText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.textPrimary,
    letterSpacing: 0.4,
  },
  clearKeyFace: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerBox: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  pickerSearchWell: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.searchWell,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
    paddingHorizontal: 10,
    height: 36,
    marginBottom: 6,
    gap: 6,
  },
  pickerSearchInput: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 12.5,
    color: Colors.textPrimary,
    paddingVertical: 0,
  },
  pickerScroll: {
    maxHeight: 200,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 9,
  },
  pickerRowTitle: {
    flex: 1,
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    color: Colors.textPrimary,
  },
  goTag: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.orangeText,
  },
  upcomingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  soonBadge: {
    fontFamily: Fonts.monoBold,
    fontSize: 9,
    color: Colors.orangeText,
    letterSpacing: 0.6,
  },
  githubFace: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 12,
  },
  githubTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 14.5,
    color: Colors.textWhite,
  },
  githubSub: {
    fontFamily: Fonts.mono,
    fontSize: 8.5,
    color: Colors.textOnDarkMuted,
    marginTop: 1,
  },
  githubGo: {
    fontFamily: Fonts.monoBold,
    fontSize: 11,
    color: Colors.safetyOrange,
  },
  dialogRoot: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 22,
  },
  dialogBackdrop: {
    backgroundColor: 'rgba(20, 20, 20, 0.5)',
  },
  dialogOuter: {
    width: '100%',
    maxWidth: 340,
    paddingBottom: 4,
    position: 'relative',
  },
  dialogLip: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 4,
    bottom: 0,
    borderRadius: 14,
    backgroundColor: Colors.keycapLip,
    borderWidth: 1.5,
    borderColor: Colors.borderDark,
  },
  dialogCard: {
    backgroundColor: Colors.canvas,
    borderRadius: 14,
    padding: 18,
    borderWidth: 1.5,
    borderColor: Colors.borderDark,
  },
  dialogBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  dialogLed: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  dialogBadge: {
    fontFamily: Fonts.monoBold,
    fontSize: 9,
    color: Colors.textSecondary,
    letterSpacing: 0.7,
  },
  dialogTitle: {
    fontFamily: Fonts.display,
    fontSize: 16,
    color: Colors.textPrimary,
    marginBottom: 6,
  },
  dialogMessage: {
    fontFamily: Fonts.sans,
    fontSize: 13.5,
    color: Colors.textPrimary,
    lineHeight: 19,
    marginBottom: 16,
  },
  dialogBtnFace: {
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialogBtnText: {
    fontFamily: Fonts.monoBold,
    fontSize: 11,
    color: Colors.borderDark,
    letterSpacing: 0.8,
  },
});
