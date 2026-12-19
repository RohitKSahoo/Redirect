import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  Alert,
  Platform,
  StatusBar as RNStatusBar,
  Pressable,
  BackHandler,
  AppState,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import { useFonts } from 'expo-font';
import { Syncopate_700Bold } from '@expo-google-fonts/syncopate';
import { SpaceMono_400Regular, SpaceMono_700Bold } from '@expo-google-fonts/space-mono';
import { SpaceGrotesk_500Medium, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { Colors, Fonts } from './src/theme/colors';
import { SETTINGS_REGISTRY } from './src/data/settingsRegistry';
import { SettingCategory, SettingItem, DeviceContext, UserPreferences, KeySoundProfile } from './src/types';
import { SoundProvider } from './src/context/SoundContext';
import { Header } from './src/components/Header';
import { AnimatedSplashOverlay } from './src/components/AnimatedSplashOverlay';
import { BankingSwitchModule } from './src/components/BankingSwitchModule';
import { SearchBar } from './src/components/SearchBar';
import { StarredCarousel } from './src/components/StarredCarousel';
import { TactileKey } from './src/components/TactileKey';
import { SettingsModal } from './src/components/SettingsModal';
import { IntentErrorModal } from './src/components/IntentErrorModal';
import { AddCustomSettingModal } from './src/components/AddCustomSettingModal';
import { QuickTileAssignModal } from './src/components/QuickTileAssignModal';
import { CardActionsModal } from './src/components/CardActionsModal';
import { UpdateModal } from './src/components/UpdateModal';
import { StealthShieldScreen } from './src/screens/StealthShieldScreen';
import { launchSettingsIntent } from './src/services/intentService';
import { getDeviceContext } from './src/services/deviceService';
import { StorageService } from './src/services/storageService';
import { NativeBridge } from './src/services/nativeBridgeService';
import { UpdaterService, UpdateInfo } from './src/services/updaterService';

const FILTER_CHIPS: { key: SettingCategory; label: string }[] = [
  { key: 'all', label: 'ALL' },
  { key: 'banking', label: 'BANKING' },
  { key: 'developer', label: 'DEV' },
  { key: 'permissions', label: 'PERMS' },
  { key: 'privacy', label: 'PRIVACY' },
  { key: 'system', label: 'SYSTEM' },
];

function getRowSubtitle(item: SettingItem, deviceContext: DeviceContext): string {
  const brandTag = deviceContext.brand.toLowerCase().includes('samsung')
    ? 'ONE UI'
    : deviceContext.brand.toUpperCase().slice(0, 10);

  if (item.isCustom) return 'CUSTOM • INTENT';
  if (item.id === 'wireless_debugging') return 'ANDROID 11+';
  if (item.directToggleKey) return `${brandTag} • DIRECT TOGGLE`;
  if (item.intent.fallbackActions && item.intent.fallbackActions.length > 0) {
    return item.id === 'overlay_permission' ? `${brandTag} • DIRECT` : 'FALLBACK READY';
  }
  return `${brandTag} • DIRECT`;
}

export default function App() {
  const [fontsLoaded] = useFonts({
    Syncopate_700Bold,
    SpaceMono_400Regular,
    SpaceMono_700Bold,
    SpaceGrotesk_500Medium,
    SpaceGrotesk_700Bold,
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<SettingCategory>('all');
  const [pinnedIds, setPinnedIds] = useState<string[]>([
    'overlay_permission',
    'unknown_sources',
    'notification_access',
  ]);
  const [hasLoadedStorage, setHasLoadedStorage] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [hapticsEnabled, setHapticsEnabled] = useState(true);
  const [soundProfile, setSoundProfileState] = useState<KeySoundProfile>('thock');
  const [soundVolume, setSoundVolumeState] = useState(0.8);
  const [isSliderActive, setIsSliderActive] = useState(false);
  const [toggleRefreshTick, setToggleRefreshTick] = useState(0);
  const [usbArmed, setUsbArmed] = useState(false);

  const [customSettings, setCustomSettings] = useState<SettingItem[]>([]);
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [errorModalVisible, setErrorModalVisible] = useState(false);
  const [errorModalTarget, setErrorModalTarget] = useState<{ title: string; message?: string }>({
    title: '',
  });

  // Home Screen & Quick Settings Tile modal states
  const [currentScreen, setCurrentScreen] = useState<'home' | 'shield'>('home');
  const [quickTileModalVisible, setQuickTileModalVisible] = useState(false);
  const [quickTileTargetItem, setQuickTileTargetItem] = useState<SettingItem | null>(null);
  const [cardActionsModalVisible, setCardActionsModalVisible] = useState(false);
  const [cardActionsTargetItem, setCardActionsTargetItem] = useState<SettingItem | null>(null);
  const [updateModalVisible, setUpdateModalVisible] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);

  const deviceContext: DeviceContext = useMemo(() => getDeviceContext(), []);

  const topInset = useMemo(() => {
    if (Platform.OS === 'android') {
      return (RNStatusBar.currentHeight || 28) + 6;
    }
    return 44;
  }, []);

  // Load preferences and custom items from AsyncStorage on mount
  useEffect(() => {
    Promise.all([
      StorageService.getPreferences(),
      StorageService.getCustomSettings(),
    ]).then(([prefs, items]: [UserPreferences, SettingItem[]]) => {
      if (prefs.pinnedSettingIds) {
        setPinnedIds(prefs.pinnedSettingIds);
      }
      if (typeof prefs.enableHaptics === 'boolean') {
        setHapticsEnabled(prefs.enableHaptics);
      }
      if (prefs.soundProfile) {
        setSoundProfileState(prefs.soundProfile);
      }
      if (typeof prefs.soundVolume === 'number') {
        setSoundVolumeState(prefs.soundVolume);
      }
      setCustomSettings(items);
      setHasLoadedStorage(true);
    });
  }, []);

  // Refresh direct toggle states & auto-resume pending APK install on foreground resume
  useEffect(() => {
    const sub = AppState.addEventListener('change', nextState => {
      if (nextState === 'active') {
        setToggleRefreshTick(t => t + 1);
        UpdaterService.getPendingApkPath().then(async pendingPath => {
          if (!pendingPath) return;
          const canInstall = await UpdaterService.canRequestPackageInstalls();
          if (canInstall) {
            await UpdaterService.installApk(pendingPath);
          }
        }).catch(() => {});
      }
    });
    return () => sub.remove();
  }, []);

  // GitHub Releases updater: cleanup old APKs, schedule daily JobScheduler, startup & notification checks
  useEffect(() => {
    let mounted = true;
    const runStartupUpdateCheck = async () => {
      await UpdaterService.cleanupOldApks();
      await UpdaterService.scheduleBackgroundCheck();
      const triggered = await UpdaterService.consumeUpdateTrigger();
      try {
        const info = await UpdaterService.checkForUpdates(triggered);
        if (mounted && info.hasUpdate && (triggered || !info.skipped)) {
          setUpdateInfo(info);
          setUpdateModalVisible(true);
        }
      } catch {
        // Silent failure on startup/background checks
      }
    };
    runStartupUpdateCheck();

    const triggerSub = UpdaterService.subscribeUpdateTrigger(async () => {
      try {
        const info = await UpdaterService.checkForUpdates(true);
        if (mounted && info.hasUpdate) {
          setUpdateInfo(info);
          setUpdateModalVisible(true);
        }
      } catch {
        // Ignore
      }
    });

    return () => {
      mounted = false;
      triggerSub.remove();
    };
  }, []);

  // Query USB Debugging state for SW-01 switch LED
  useEffect(() => {
    let mounted = true;
    NativeBridge.getGlobalSetting('adb_enabled', 0).then(val => {
      if (mounted) setUsbArmed(val === 1);
    });
    return () => {
      mounted = false;
    };
  }, [toggleRefreshTick]);

  // Handle Android hardware back button when on Stealth Shield screen
  useEffect(() => {
    if (currentScreen !== 'shield') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setCurrentScreen('home');
      return true;
    });
    return () => sub.remove();
  }, [currentScreen]);

  const setSoundProfile = useCallback((next: KeySoundProfile) => {
    setSoundProfileState(next);
    StorageService.getPreferences().then(prefs =>
      StorageService.savePreferences({ ...prefs, soundProfile: next })
    );
  }, []);

  const volSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setSoundVolume = useCallback((next: number) => {
    setSoundVolumeState(next);
    if (volSaveTimerRef.current) clearTimeout(volSaveTimerRef.current);
    volSaveTimerRef.current = setTimeout(() => {
      StorageService.getPreferences().then(prefs =>
        StorageService.savePreferences({ ...prefs, soundVolume: next })
      );
    }, 250);
  }, []);

  useEffect(() => {
    return () => {
      if (volSaveTimerRef.current) clearTimeout(volSaveTimerRef.current);
    };
  }, []);

  const triggerHaptic = useCallback(async () => {
    if (!hapticsEnabled) return;
    if (Platform.OS === 'android' || Platform.OS === 'ios') {
      try {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch {
        // Ignore haptics errors on unsupported devices
      }
    }
  }, [hapticsEnabled]);

  const allAvailableSettings = useMemo(() => {
    return [...customSettings, ...SETTINGS_REGISTRY];
  }, [customSettings]);

  // Hero switch items
  const usbSwitchItem = useMemo(
    () => SETTINGS_REGISTRY.find(s => s.id === 'usb_debugging') || SETTINGS_REGISTRY[0],
    []
  );
  const accessibilitySwitchItem = useMemo(
    () => SETTINGS_REGISTRY.find(s => s.id === 'accessibility_settings') || SETTINGS_REGISTRY[1],
    []
  );

  const handleLaunchItem = useCallback(async (item: SettingItem) => {
    await triggerHaptic();
    await StorageService.recordUsage(item.id);

    const result = await launchSettingsIntent(item.intent);
    if (!result.success) {
      setErrorModalTarget({
        title: item.title,
        message: result.error,
      });
      setErrorModalVisible(true);
    }
  }, [triggerHaptic]);

  const handlePressUsbSwitch = useCallback(async () => {
    await triggerHaptic();
    const hasPerm = await NativeBridge.hasWriteSecureSettingsPermission();
    if (hasPerm) {
      const current = await NativeBridge.getGlobalSetting('adb_enabled', 0);
      const nextVal = current === 1 ? 0 : 1;
      const ok = await NativeBridge.setGlobalSetting('adb_enabled', nextVal);
      if (ok) {
        setUsbArmed(nextVal === 1);
        setToggleRefreshTick(t => t + 1);
        return;
      }
    }
    // Fallback: open Developer Options screen directly
    handleLaunchItem(usbSwitchItem);
  }, [triggerHaptic, handleLaunchItem, usbSwitchItem]);

  const handleTogglePin = useCallback(async (id: string) => {
    await triggerHaptic();
    const updated = await StorageService.togglePin(id);
    setPinnedIds(updated);
  }, [triggerHaptic]);

  const handleToggleHaptics = useCallback(async () => {
    const next = !hapticsEnabled;
    setHapticsEnabled(next);
    const prefs = await StorageService.getPreferences();
    await StorageService.savePreferences({ ...prefs, enableHaptics: next });
    if (next && (Platform.OS === 'android' || Platform.OS === 'ios')) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
  }, [hapticsEnabled]);

  const handleAddCustomItem = useCallback(async (item: SettingItem) => {
    await triggerHaptic();
    const updated = await StorageService.addCustomSetting(item);
    setCustomSettings(updated);
  }, [triggerHaptic]);

  const handleDeleteCustomItem = useCallback((item: SettingItem) => {
    Alert.alert(
      'Delete Shortcut',
      `Are you sure you want to remove "${item.title}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await triggerHaptic();
            const updated = await StorageService.deleteCustomSetting(item.id);
            setCustomSettings(updated);
            if (pinnedIds.includes(item.id)) {
              await handleTogglePin(item.id);
            }
            const slots = await NativeBridge.getQuickTileSlots();
            const slotNums: (1 | 2 | 3)[] = [1, 2, 3];
            for (const slotNum of slotNums) {
              const slotItem = slots[`slot${slotNum}`];
              if (slotItem?.id === item.id) {
                await NativeBridge.setQuickTileSlot(slotNum, null);
              }
            }
          },
        },
      ]
    );
  }, [pinnedIds, handleTogglePin, triggerHaptic]);

  // Automatically sync pinned items to Android Native SharedPreferences
  useEffect(() => {
    if (!hasLoadedStorage) return;
    if (Platform.OS === 'android') {
      const pinnedList = pinnedIds
        .map(id => allAvailableSettings.find(s => s.id === id))
        .filter((s): s is SettingItem => Boolean(s));
      NativeBridge.syncShortcutsToNative(pinnedList);
    }
  }, [hasLoadedStorage, pinnedIds, allAvailableSettings]);

  // Starred shortcuts list (preserves user's pin order)
  const starredSettings = useMemo(() => {
    return pinnedIds
      .map(id => allAvailableSettings.find(item => item.id === id))
      .filter((item): item is SettingItem => Boolean(item));
  }, [allAvailableSettings, pinnedIds]);

  // Filtered settings list for hardware plate
  const filteredSettings = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return allAvailableSettings.filter(item => {
      if (selectedCategory !== 'all') {
        if (selectedCategory === 'banking') {
          if (item.category !== 'banking' && !item.isBankingCritical) return false;
        } else if (item.category !== selectedCategory) {
          return false;
        }
      }

      if (!query) return true;
      const matchTitle = item.title.toLowerCase().includes(query);
      const matchDesc = item.shortDescription.toLowerCase().includes(query);
      const matchKeyword = item.keywords.some(k => k.toLowerCase().includes(query));
      return matchTitle || matchDesc || matchKeyword;
    });
  }, [allAvailableSettings, searchQuery, selectedCategory]);

  if (!fontsLoaded) {
    return <View style={styles.loadingCanvas} />;
  }

  if (currentScreen === 'shield') {
    return (
      <SoundProvider
        soundProfile={soundProfile}
        soundVolume={soundVolume}
        hapticsEnabled={hapticsEnabled}
        setSoundProfile={setSoundProfile}
        setSoundVolume={setSoundVolume}
      >
        <StealthShieldScreen onBack={() => setCurrentScreen('home')} />
      </SoundProvider>
    );
  }

  return (
    <SoundProvider
      soundProfile={soundProfile}
      soundVolume={soundVolume}
      hapticsEnabled={hapticsEnabled}
      setSoundProfile={setSoundProfile}
      setSoundVolume={setSoundVolume}
    >
      <View style={[styles.mainContainer, { paddingTop: topInset }]}>
      <StatusBar style="dark" />

      {/* Header */}
      <Header
        deviceContext={deviceContext}
        onOpenDiagnostics={() => setSettingsVisible(true)}
        onOpenAddModal={() => setAddModalVisible(true)}
      />

      {/* Main Scroll Area */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        scrollEnabled={!isSliderActive}
      >
        {/* Recessed Hardware Hero + Dual Mechanical Switches */}
        <BankingSwitchModule
          usbItem={usbSwitchItem}
          accessibilityItem={accessibilitySwitchItem}
          usbArmed={usbArmed}
          onSliderActiveChange={setIsSliderActive}
          onPressUsb={handlePressUsbSwitch}
          onLongPressUsb={() => {
            setCardActionsTargetItem(usbSwitchItem);
            setCardActionsModalVisible(true);
          }}
          onPressAccessibility={() => handleLaunchItem(accessibilitySwitchItem)}
          onLongPressAccessibility={() => {
            setCardActionsTargetItem(accessibilitySwitchItem);
            setCardActionsModalVisible(true);
          }}
        />

        {/* Pinned Mechanical Keycaps (BANK-A) */}
        <StarredCarousel
          starredItems={starredSettings}
          onLaunchItem={handleLaunchItem}
          onTogglePin={handleTogglePin}
          onOptionsPress={item => {
            setCardActionsTargetItem(item);
            setCardActionsModalVisible(true);
          }}
        />

        {/* Sunken Search Well */}
        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          onClear={() => setSearchQuery('')}
        />

        {/* Mechanical Filter Keycaps Row */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterChipsRow}
        >
          {FILTER_CHIPS.map(chip => {
            const isActive = selectedCategory === chip.key;
            return (
              <TactileKey
                key={chip.key}
                onPress={() => setSelectedCategory(chip.key)}
                faceColor={isActive ? Colors.charcoal : Colors.keycap}
                lipColor={isActive ? Colors.charcoalLip : Colors.keycapLip}
                borderColor={isActive ? Colors.borderDark : Colors.keycapBorder}
                borderRadius={7}
                lipHeight={2}
                haptic={hapticsEnabled ? 'light' : 'none'}
                surfaceStyle={styles.filterChipFace}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    isActive && styles.filterChipTextActive,
                  ]}
                >
                  {chip.label}
                </Text>
              </TactileKey>
            );
          })}
        </ScrollView>

        {/* Grouped Hardware Action List Plate */}
        {filteredSettings.length > 0 ? (
          <View style={styles.listPlateOuter}>
            <View style={styles.listPlateLip} />
            <View style={styles.listPlate}>
              {filteredSettings.map((item, idx) => {
                const isLast = idx === filteredSettings.length - 1;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => {
                      if (soundProfile !== 'mute') {
                        NativeBridge.playKeySound(soundProfile, soundVolume, 0);
                      }
                      handleLaunchItem(item);
                    }}
                    onLongPress={() => {
                      triggerHaptic();
                      setCardActionsTargetItem(item);
                      setCardActionsModalVisible(true);
                    }}
                    style={({ pressed }) => [
                      styles.listRow,
                      !isLast && styles.listRowBorder,
                      pressed && styles.listRowPressed,
                    ]}
                  >
                    <View style={styles.listRowLeft}>
                      <Text style={styles.listRowTitle} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Text style={styles.listRowSub} numberOfLines={1}>
                        {getRowSubtitle(item, deviceContext)}
                      </Text>
                    </View>
                    <Text style={styles.listRowGo}>GO →</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>NO MATCHING KEYS</Text>
            <Text style={styles.emptySubtitle}>
              Try another query or press + to map a custom intent.
            </Text>
          </View>
        )}
      </ScrollView>

      {/* Hardware Footer Status Bar */}
      <View style={styles.footerBar}>
        <Text style={styles.footerText}>ZERO PERMISSIONS • OFFLINE</Text>
        <Pressable onPress={handleToggleHaptics} hitSlop={8}>
          <Text
            style={[
              styles.footerText,
              !hapticsEnabled && styles.footerTextMuted,
            ]}
          >
            {hapticsEnabled ? 'TACTILE HAPTIC' : 'HAPTIC OFF'}
          </Text>
        </Pressable>
      </View>

      {/* Modals */}
      <AddCustomSettingModal
        visible={addModalVisible}
        onClose={() => setAddModalVisible(false)}
        onAddCustomItem={handleAddCustomItem}
        existingIds={allAvailableSettings.map(s => s.id)}
      />

      <SettingsModal
        visible={settingsVisible}
        onClose={() => setSettingsVisible(false)}
        deviceContext={deviceContext}
        allAvailableSettings={allAvailableSettings}
        onUpdateAvailable={info => {
          setSettingsVisible(false);
          setUpdateInfo(info);
          setUpdateModalVisible(true);
        }}
      />

      <IntentErrorModal
        visible={errorModalVisible}
        onClose={() => setErrorModalVisible(false)}
        title={errorModalTarget.title}
        errorMessage={errorModalTarget.message}
        onOpenRootSettings={() => {
          setErrorModalVisible(false);
          launchSettingsIntent({ action: 'android.settings.SETTINGS' });
        }}
      />

      <CardActionsModal
        visible={cardActionsModalVisible}
        item={cardActionsTargetItem}
        isPinned={cardActionsTargetItem ? pinnedIds.includes(cardActionsTargetItem.id) : false}
        onClose={() => setCardActionsModalVisible(false)}
        onTogglePin={id => {
          handleTogglePin(id);
        }}
        onOpenTileAssign={item => {
          setQuickTileTargetItem(item);
          setQuickTileModalVisible(true);
        }}
        onDeleteCustom={
          cardActionsTargetItem?.isCustom
            ? () => handleDeleteCustomItem(cardActionsTargetItem)
            : undefined
        }
        onToggleComplete={() => setToggleRefreshTick(t => t + 1)}
      />

      <QuickTileAssignModal
        visible={quickTileModalVisible}
        targetItem={quickTileTargetItem}
        onClose={() => {
          setQuickTileModalVisible(false);
          setQuickTileTargetItem(null);
        }}
      />

      <UpdateModal
        visible={updateModalVisible}
        updateInfo={updateInfo}
        onClose={() => setUpdateModalVisible(false)}
        onSkipped={() => setUpdateModalVisible(false)}
      />

      {showSplash && (
        <AnimatedSplashOverlay onFinish={() => setShowSplash(false)} />
      )}
      </View>
    </SoundProvider>
  );
}

const styles = StyleSheet.create({
  loadingCanvas: {
    flex: 1,
    backgroundColor: Colors.canvas,
  },
  mainContainer: {
    flex: 1,
    backgroundColor: Colors.canvas,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 24,
  },
  filterChipsRow: {
    paddingHorizontal: 16,
    gap: 8,
    paddingBottom: 12,
  },
  filterChipFace: {
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  filterChipText: {
    fontFamily: Fonts.monoBold,
    fontSize: 10,
    color: Colors.textPrimary,
    letterSpacing: 0.5,
  },
  filterChipTextActive: {
    color: Colors.textWhite,
  },
  listPlateOuter: {
    marginHorizontal: 16,
    paddingBottom: 3,
    position: 'relative',
  },
  listPlateLip: {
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
  listPlate: {
    backgroundColor: Colors.keycap,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
    overflow: 'hidden',
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 13,
    backgroundColor: Colors.keycap,
  },
  listRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  listRowPressed: {
    backgroundColor: Colors.tray,
    transform: [{ translateY: 1 }],
  },
  listRowLeft: {
    flex: 1,
    paddingRight: 12,
  },
  listRowTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 14.5,
    color: Colors.textPrimary,
    letterSpacing: -0.2,
  },
  listRowSub: {
    fontFamily: Fonts.mono,
    fontSize: 9.5,
    color: Colors.textSecondary,
    marginTop: 2,
    letterSpacing: 0.4,
  },
  listRowGo: {
    fontFamily: Fonts.monoBold,
    fontSize: 11,
    color: Colors.orangeText,
    letterSpacing: 0.5,
  },
  emptyCard: {
    marginHorizontal: 16,
    padding: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.keycapBorder,
    backgroundColor: Colors.tray,
    alignItems: 'center',
  },
  emptyTitle: {
    fontFamily: Fonts.monoBold,
    fontSize: 12,
    color: Colors.textPrimary,
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  emptySubtitle: {
    fontFamily: Fonts.sans,
    fontSize: 12.5,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  footerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
    backgroundColor: Colors.canvas,
  },
  footerText: {
    fontFamily: Fonts.mono,
    fontSize: 9.5,
    color: Colors.textSecondary,
    letterSpacing: 0.6,
  },
  footerTextMuted: {
    color: Colors.textMuted,
    textDecorationLine: 'line-through',
  },
});
