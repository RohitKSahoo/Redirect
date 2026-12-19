import React, { useState, useMemo, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Platform,
  Alert,
  StatusBar as RNStatusBar,
  KeyboardAvoidingView,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors, Fonts } from '../theme/colors';
import { SettingCategory, SettingItem } from '../types';
import { PRESET_LIBRARY } from '../data/presetLibrary';
import { INTENT_DICTIONARY } from '../data/intentDictionary';
import { launchSettingsIntent } from '../services/intentService';
import { ScreenDetector, CapturedScreen } from '../services/screenDetectorService';
import { useSound } from '../context/SoundContext';
import { TactileKey } from './TactileKey';

interface AddCustomSettingModalProps {
  visible: boolean;
  onClose: () => void;
  onAddCustomItem: (item: SettingItem) => void;
  existingIds: string[];
}

interface CatalogEntry {
  id: string;
  title: string;
  shortDescription: string;
  category: SettingCategory;
  icon: string;
  accentColor: string;
  action: string;
  packageName?: string;
  className?: string;
  fallbackActions?: string[];
  keywords: string[];
  isPreset: boolean;
}

const CATEGORIES: { id: SettingCategory; label: string }[] = [
  { id: 'all', label: 'ALL' },
  { id: 'system', label: 'SYSTEM' },
  { id: 'developer', label: 'DEV' },
  { id: 'privacy', label: 'PRIVACY' },
  { id: 'permissions', label: 'PERMS' },
  { id: 'banking', label: 'BANKING' },
];

const ACCENT_COLORS = ['#FF4500', '#1A1A1A', '#2D9E38', '#C84310', '#54544E', '#8C5E3C'];

const POPULAR_INTENT_ACTIONS = [
  { label: 'Dev Opts', action: 'android.settings.APPLICATION_DEVELOPMENT_SETTINGS' },
  { label: '5G / Net', action: 'android.settings.NETWORK_OPERATOR_SETTINGS' },
  { label: 'Notif Log', action: 'android.settings.NOTIFICATION_HISTORY' },
  { label: 'Battery', action: 'android.settings.BATTERY_SAVER_SETTINGS' },
  { label: 'All Apps', action: 'android.settings.MANAGE_ALL_APPLICATIONS_SETTINGS' },
];

function getIconForIntent(action: string, title: string, category: SettingCategory): string {
  const t = (title + ' ' + action).toLowerCase();
  if (t.includes('battery') || t.includes('power')) return 'battery-charging';
  if (t.includes('wifi') || t.includes('tether')) return 'wifi';
  if (t.includes('bluetooth')) return 'bluetooth';
  if (t.includes('network') || t.includes('operator') || t.includes('5g') || t.includes('sim')) return 'cellphone-wireless';
  if (t.includes('sound') || t.includes('volume') || t.includes('audio')) return 'volume-high';
  if (t.includes('display') || t.includes('night') || t.includes('screen')) return 'brightness-6';
  if (t.includes('storage') || t.includes('memory')) return 'harddisk';
  if (t.includes('fingerprint') || t.includes('biometric') || t.includes('face')) return 'fingerprint';
  if (t.includes('location') || t.includes('gps')) return 'crosshairs-gps';
  if (t.includes('developer') || t.includes('adb')) return 'code-tags';
  if (t.includes('update')) return 'cellphone-arrow-down';
  if (t.includes('permission')) return 'layers-outline';
  if (t.includes('dns')) return 'dns-outline';
  if (t.includes('nfc') || t.includes('pay')) return 'nfc';
  if (category === 'banking') return 'shield-check-outline';
  if (category === 'privacy') return 'shield-lock-outline';
  return 'cog-outline';
}

function getColorForCategory(category: SettingCategory): string {
  switch (category) {
    case 'banking': return '#FF4500';
    case 'developer': return '#1A1A1A';
    case 'privacy': return '#54544E';
    case 'permissions': return '#2D9E38';
    case 'system':
    default:
      return '#C84310';
  }
}

const STATIC_CATALOG: CatalogEntry[] = (() => {
  const list: CatalogEntry[] = [];
  const seenActions = new Set<string>();

  PRESET_LIBRARY.forEach((p, idx) => {
    seenActions.add(p.intent.action);
    list.push({
      id: `preset_${idx}`,
      title: p.title,
      shortDescription: p.shortDescription,
      category: p.category,
      icon: p.icon,
      accentColor: p.accentColor,
      action: p.intent.action,
      fallbackActions: p.intent.fallbackActions,
      keywords: p.keywords,
      isPreset: true,
    });
  });

  INTENT_DICTIONARY.forEach((d, idx) => {
    if (!seenActions.has(d.action)) {
      seenActions.add(d.action);
      list.push({
        id: `dict_${idx}`,
        title: d.title,
        shortDescription: d.shortDescription,
        category: d.category,
        icon: getIconForIntent(d.action, d.title, d.category),
        accentColor: getColorForCategory(d.category),
        action: d.action,
        packageName: d.packageName,
        className: d.className,
        fallbackActions: d.fallbackActions,
        keywords: d.keywords,
        isPreset: false,
      });
    }
  });

  return list;
})();

export const AddCustomSettingModal: React.FC<AddCustomSettingModalProps> = ({
  visible,
  onClose,
  onAddCustomItem,
}) => {
  const topInset = Platform.OS === 'android' ? (RNStatusBar.currentHeight || 28) + 8 : 44;
  const { playKeyClick } = useSound();

  const [viewMode, setViewMode] = useState<'catalog' | 'raw'>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilterCategory, setSelectedFilterCategory] = useState<SettingCategory>('all');
  const [showAllPresets, setShowAllPresets] = useState(false);

  const [customTitle, setCustomTitle] = useState('');
  const [customDescription, setCustomDescription] = useState('');
  const [customAction, setCustomAction] = useState('android.settings.SETTINGS');
  const [customPackage, setCustomPackage] = useState('');
  const [customClass, setCustomClass] = useState('');
  const [customCategory, setCustomCategory] = useState<SettingCategory>('system');
  const [customAccentColor, setCustomAccentColor] = useState(ACCENT_COLORS[0]);
  const [showAdvancedFields, setShowAdvancedFields] = useState(false);

  const [inspectorEnabled, setInspectorEnabled] = useState(false);
  const [capturedScreen, setCapturedScreen] = useState<CapturedScreen | null>(null);

  useEffect(() => {
    if (!visible || viewMode !== 'raw') return;
    let mounted = true;
    ScreenDetector.isServiceEnabled().then(enabled => {
      if (mounted) setInspectorEnabled(enabled);
    });
    ScreenDetector.getLastCapturedScreen().then(screen => {
      if (mounted && screen) setCapturedScreen(screen);
    });
    const sub = ScreenDetector.subscribe(screen => {
      if (mounted) setCapturedScreen(screen);
    });
    return () => {
      mounted = false;
      sub.remove();
    };
  }, [visible, viewMode]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return STATIC_CATALOG.filter(item => {
      if (selectedFilterCategory !== 'all' && item.category !== selectedFilterCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.shortDescription.toLowerCase().includes(q) ||
        item.action.toLowerCase().includes(q) ||
        item.keywords.some(k => k.toLowerCase().includes(q))
      );
    });
  }, [searchQuery, selectedFilterCategory]);

  const displayedCatalog = useMemo(() => {
    const isFiltered = searchQuery.trim().length > 0 || selectedFilterCategory !== 'all';
    if (isFiltered || showAllPresets) return filteredCatalog;
    return filteredCatalog.slice(0, 7);
  }, [filteredCatalog, searchQuery, selectedFilterCategory, showAllPresets]);

  const handleTestIntent = useCallback(async (action: string, pkg?: string, cls?: string) => {
    if (!action.trim() && !pkg?.trim()) {
      Alert.alert('Required', 'Please enter or select an intent action to test.');
      return;
    }
    const result = await launchSettingsIntent(
      {
        action: action.trim() || 'android.intent.action.MAIN',
        packageName: pkg?.trim() || undefined,
        className: cls?.trim() || undefined,
      },
      { noRootFallback: true }
    );
    if (!result.success) {
      Alert.alert(
        'Intent Test Failed',
        result.error || 'This activity could not be launched on your device skin.'
      );
    }
  }, []);

  const handleQuickAddEntry = useCallback((entry: CatalogEntry) => {
    const newItem: SettingItem = {
      id: `custom_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      title: entry.title,
      shortDescription: entry.shortDescription,
      category: entry.category,
      icon: entry.icon,
      accentColor: entry.accentColor,
      isBankingCritical: entry.category === 'banking',
      isCustom: true,
      createdAt: Date.now(),
      intent: {
        action: entry.action,
        packageName: entry.packageName,
        className: entry.className,
        fallbackActions: entry.fallbackActions || ['android.settings.SETTINGS'],
      },
      keywords: [entry.title.toLowerCase(), 'custom', ...entry.keywords],
    };
    onAddCustomItem(newItem);
    onClose();
  }, [onAddCustomItem, onClose]);

  const handleLoadIntoCustomizer = (entry: CatalogEntry) => {
    setCustomTitle(entry.title);
    setCustomDescription(entry.shortDescription);
    setCustomAction(entry.action);
    setCustomPackage(entry.packageName || '');
    setCustomClass(entry.className || '');
    setCustomCategory(entry.category);
    setCustomAccentColor(entry.accentColor);
    if (entry.packageName || entry.className) setShowAdvancedFields(true);
    setViewMode('raw');
  };

  const handleSaveCustom = () => {
    if (!customTitle.trim()) {
      Alert.alert('Required', 'Please enter a shortcut title.');
      return;
    }
    const newItem: SettingItem = {
      id: `custom_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      title: customTitle.trim(),
      shortDescription: customDescription.trim() || 'Custom system shortcut',
      category: customCategory,
      icon: getIconForIntent(customAction, customTitle, customCategory),
      accentColor: customAccentColor,
      isBankingCritical: customCategory === 'banking',
      isCustom: true,
      createdAt: Date.now(),
      intent: {
        action: customAction.trim() || 'android.settings.SETTINGS',
        packageName: customPackage.trim() || undefined,
        className: customClass.trim() || undefined,
        fallbackActions: ['android.settings.SETTINGS'],
      },
      keywords: [customTitle.toLowerCase(), 'custom'],
    };

    onAddCustomItem(newItem);
    setCustomTitle('');
    setCustomDescription('');
    setCustomAction('android.settings.SETTINGS');
    setCustomPackage('');
    setCustomClass('');
    setViewMode('catalog');
    onClose();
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
          <TactileKey
            onPress={() => {
              if (viewMode === 'raw') setViewMode('catalog');
              else onClose();
            }}
            faceColor={Colors.keycap}
            lipColor={Colors.keycapLip}
            borderColor={Colors.keycapBorder}
            borderRadius={8}
            lipHeight={2}
            surfaceStyle={styles.iconKey}
          >
            <MaterialCommunityIcons name="arrow-left" size={18} color={Colors.textPrimary} />
          </TactileKey>

          <View style={styles.headerTextCol}>
            <Text style={styles.modelLabel}>
              {viewMode === 'raw' ? 'INTENT BUILDER' : 'PRESET CATALOG'}
            </Text>
            <Text style={styles.headerTitle}>
              {viewMode === 'raw' ? 'RAW INTENT' : 'ADD KEY'}
            </Text>
          </View>

          <TactileKey
            onPress={() => setViewMode(prev => (prev === 'raw' ? 'catalog' : 'raw'))}
            faceColor={viewMode === 'raw' ? Colors.charcoal : Colors.safetyOrange}
            lipColor={Colors.borderDark}
            borderColor={Colors.borderDark}
            borderRadius={8}
            lipHeight={2}
            surfaceStyle={styles.modeToggleFace}
          >
            <Text
              style={[
                styles.modeToggleText,
                viewMode === 'raw' && { color: Colors.textWhite },
              ]}
            >
              {viewMode === 'raw' ? 'PRESETS' : 'RAW +'}
            </Text>
          </TactileKey>
        </View>

        <KeyboardAvoidingView
          style={styles.flexOne}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {viewMode === 'catalog' ? (
              <>
                {/* Search Well */}
                <View style={styles.searchWell}>
                  <MaterialCommunityIcons name="magnify" size={18} color={Colors.textSecondary} />
                  <TextInput
                    style={styles.searchInput}
                    placeholder="Query presets (DNS, NFC, 5G)..."
                    placeholderTextColor={Colors.textMuted}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    autoCapitalize="none"
                  />
                  {searchQuery.length > 0 && (
                    <TouchableOpacity onPress={() => setSearchQuery('')}>
                      <MaterialCommunityIcons name="close-circle" size={16} color={Colors.textSecondary} />
                    </TouchableOpacity>
                  )}
                </View>

                {/* Filter Keycaps */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipsRow}
                >
                  {CATEGORIES.map(cat => {
                    const isActive = selectedFilterCategory === cat.id;
                    return (
                      <TactileKey
                        key={cat.id}
                        onPress={() => setSelectedFilterCategory(cat.id)}
                        faceColor={isActive ? Colors.charcoal : Colors.keycap}
                        lipColor={isActive ? Colors.charcoalLip : Colors.keycapLip}
                        borderColor={isActive ? Colors.borderDark : Colors.keycapBorder}
                        borderRadius={7}
                        lipHeight={2}
                        surfaceStyle={styles.chipFace}
                      >
                        <Text style={[styles.chipText, isActive && { color: Colors.textWhite }]}>
                          {cat.label}
                        </Text>
                      </TactileKey>
                    );
                  })}
                </ScrollView>

                {/* Catalog Plate */}
                <View style={styles.plateOuter}>
                  <View style={styles.plateLip} />
                  <View style={styles.plate}>
                    {displayedCatalog.length > 0 ? (
                      displayedCatalog.map((entry, idx) => (
                        <View
                          key={entry.id}
                          style={[
                            styles.catalogRow,
                            idx < displayedCatalog.length - 1 && styles.rowBorder,
                          ]}
                        >
                          <TouchableOpacity
                            style={styles.catalogRowMain}
                            onPress={() => {
                              playKeyClick();
                              handleLoadIntoCustomizer(entry);
                            }}
                            activeOpacity={0.7}
                          >
                            <MaterialCommunityIcons
                              name={entry.icon as any}
                              size={18}
                              color={idx === 0 ? Colors.safetyOrange : Colors.textPrimary}
                            />
                            <View style={{ flex: 1 }}>
                              <Text style={styles.catalogTitle} numberOfLines={1}>
                                {entry.title}
                              </Text>
                              <Text style={styles.catalogSub} numberOfLines={1}>
                                {entry.action.replace('android.settings.', '')}
                              </Text>
                            </View>
                          </TouchableOpacity>
                          <TactileKey
                            onPress={() => handleQuickAddEntry(entry)}
                            faceColor={Colors.charcoal}
                            lipColor={Colors.charcoalLip}
                            borderColor={Colors.borderDark}
                            borderRadius={6}
                            lipHeight={2}
                            surfaceStyle={styles.addBtnFace}
                          >
                            <Text style={styles.addBtnText}>ADD +</Text>
                          </TactileKey>
                        </View>
                      ))
                    ) : (
                      <View style={styles.emptyBox}>
                        <Text style={styles.emptyText}>NO MATCHING PRESETS</Text>
                      </View>
                    )}
                  </View>
                </View>

                {!searchQuery.trim() &&
                  selectedFilterCategory === 'all' &&
                  filteredCatalog.length > 7 && (
                    <TactileKey
                      style={{ marginTop: 12 }}
                      onPress={() => setShowAllPresets(prev => !prev)}
                      faceColor={Colors.keycap}
                      lipColor={Colors.keycapLip}
                      borderColor={Colors.keycapBorder}
                      borderRadius={10}
                      lipHeight={2}
                      surfaceStyle={styles.expandBtnFace}
                    >
                      <Text style={styles.expandBtnText}>
                        {showAllPresets
                          ? 'SHOW LESS ▲'
                          : `SHOW ALL ${filteredCatalog.length} PRESETS ▼`}
                      </Text>
                    </TactileKey>
                  )}
              </>
            ) : (
              <>
                {/* Screen Inspector Auto-Capture Card */}
                <View style={styles.inspectorTray}>
                  <View style={styles.inspectorHeader}>
                    <View
                      style={[
                        styles.ledDot,
                        { backgroundColor: inspectorEnabled ? Colors.ledGreen : Colors.safetyOrange },
                      ]}
                    />
                    <Text style={styles.inspectorTitle}>
                      INSPECTOR: {inspectorEnabled ? 'ACTIVE' : 'OFFLINE'}
                    </Text>
                    {!inspectorEnabled && (
                      <TactileKey
                        onPress={() => launchSettingsIntent({ action: 'android.settings.ACCESSIBILITY_SETTINGS' })}
                        faceColor={Colors.charcoal}
                        lipColor={Colors.charcoalLip}
                        borderColor={Colors.borderDark}
                        borderRadius={6}
                        lipHeight={2}
                        surfaceStyle={styles.smallKeyFace}
                      >
                        <Text style={[styles.smallKeyText, { color: Colors.textWhite }]}>ENABLE</Text>
                      </TactileKey>
                    )}
                  </View>
                  {capturedScreen ? (
                    <View style={styles.inspectorCaptureRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inspectorPkg} numberOfLines={1}>
                          {capturedScreen.packageName}
                        </Text>
                        <Text style={styles.inspectorCls} numberOfLines={1}>
                          {capturedScreen.className}
                        </Text>
                      </View>
                      <TactileKey
                        onPress={() => {
                          setCustomPackage(capturedScreen.packageName);
                          setCustomClass(capturedScreen.className);
                          setCustomAction('android.intent.action.MAIN');
                          setShowAdvancedFields(true);
                          if (!customTitle.trim()) {
                            const rawName = capturedScreen.className.split('.').pop() || 'Captured';
                            setCustomTitle(rawName.replace(/Activity$|Fragment$/, ''));
                          }
                        }}
                        faceColor={Colors.safetyOrange}
                        lipColor={Colors.borderDark}
                        borderColor={Colors.borderDark}
                        borderRadius={6}
                        lipHeight={2}
                        surfaceStyle={styles.smallKeyFace}
                      >
                        <Text style={styles.smallKeyText}>USE</Text>
                      </TactileKey>
                    </View>
                  ) : (
                    <Text style={styles.inspectorHint}>
                      {inspectorEnabled
                        ? 'Open any Settings sub-screen, then return here to auto-fill its activity.'
                        : 'Enable Redirect Screen Inspector in Accessibility to capture hidden pages.'}
                    </Text>
                  )}
                </View>

                {/* Form Tray */}
                <View style={styles.tray}>
                  <Text style={styles.formLabel}>SHORTCUT TITLE *</Text>
                  <TextInput
                    style={styles.formInput}
                    placeholder="e.g. 5G Mode, Private DNS..."
                    placeholderTextColor={Colors.textMuted}
                    value={customTitle}
                    onChangeText={setCustomTitle}
                  />

                  <Text style={styles.formLabel}>INTENT ACTION *</Text>
                  <TextInput
                    style={styles.formInputMono}
                    placeholder="android.settings.SETTINGS"
                    placeholderTextColor={Colors.textMuted}
                    value={customAction}
                    onChangeText={setCustomAction}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />

                  <View style={styles.quickChipsRow}>
                    {POPULAR_INTENT_ACTIONS.map(item => (
                      <TactileKey
                        key={item.action}
                        onPress={() => {
                          setCustomAction(item.action);
                          if (!customTitle.trim()) setCustomTitle(item.label);
                        }}
                        faceColor={Colors.keycap}
                        lipColor={Colors.keycapLip}
                        borderColor={Colors.keycapBorder}
                        borderRadius={6}
                        lipHeight={2}
                        surfaceStyle={styles.quickChipFace}
                      >
                        <Text style={styles.quickChipText}>{item.label}</Text>
                      </TactileKey>
                    ))}
                  </View>

                  <Text style={styles.formLabel}>CATEGORY</Text>
                  <View style={styles.quickChipsRow}>
                    {CATEGORIES.filter(c => c.id !== 'all').map(cat => {
                      const isActive = customCategory === cat.id;
                      return (
                        <TactileKey
                          key={cat.id}
                          onPress={() => setCustomCategory(cat.id)}
                          faceColor={isActive ? Colors.charcoal : Colors.keycap}
                          lipColor={isActive ? Colors.charcoalLip : Colors.keycapLip}
                          borderColor={isActive ? Colors.borderDark : Colors.keycapBorder}
                          borderRadius={6}
                          lipHeight={2}
                          surfaceStyle={styles.quickChipFace}
                        >
                          <Text style={[styles.quickChipText, isActive && { color: Colors.textWhite }]}>
                            {cat.label}
                          </Text>
                        </TactileKey>
                      );
                    })}
                  </View>

                  <Text style={styles.formLabel}>ACCENT</Text>
                  <View style={styles.colorsRow}>
                    {ACCENT_COLORS.map(c => (
                      <TouchableOpacity
                        key={c}
                        style={[
                          styles.colorDot,
                          { backgroundColor: c },
                          customAccentColor === c && styles.colorDotActive,
                        ]}
                        onPress={() => {
                          playKeyClick();
                          setCustomAccentColor(c);
                        }}
                      />
                    ))}
                  </View>

                  <TouchableOpacity
                    style={styles.advToggle}
                    onPress={() => {
                      playKeyClick();
                      setShowAdvancedFields(prev => !prev);
                    }}
                  >
                    <MaterialCommunityIcons
                      name={showAdvancedFields ? 'chevron-up' : 'chevron-down'}
                      size={16}
                      color={Colors.textSecondary}
                    />
                    <Text style={styles.advToggleText}>
                      PACKAGE / CLASS COMPONENT
                    </Text>
                  </TouchableOpacity>

                  {showAdvancedFields && (
                    <View style={styles.advBox}>
                      <Text style={styles.formLabel}>PACKAGE NAME</Text>
                      <TextInput
                        style={styles.formInputMono}
                        placeholder="com.android.settings"
                        placeholderTextColor={Colors.textMuted}
                        value={customPackage}
                        onChangeText={setCustomPackage}
                        autoCapitalize="none"
                      />
                      <Text style={styles.formLabel}>CLASS NAME</Text>
                      <TextInput
                        style={styles.formInputMono}
                        placeholder="com.android.settings.SubSettings"
                        placeholderTextColor={Colors.textMuted}
                        value={customClass}
                        onChangeText={setCustomClass}
                        autoCapitalize="none"
                      />
                    </View>
                  )}

                  <View style={styles.formActions}>
                    <TactileKey
                      style={{ flex: 1 }}
                      onPress={() => handleTestIntent(customAction, customPackage, customClass)}
                      faceColor={Colors.keycap}
                      lipColor={Colors.keycapLip}
                      borderColor={Colors.borderDark}
                      borderRadius={9}
                      lipHeight={3}
                      surfaceStyle={styles.actionBtnFace}
                    >
                      <Text style={styles.actionBtnDarkText}>TEST ROUTE</Text>
                    </TactileKey>

                    <TactileKey
                      style={{ flex: 1 }}
                      onPress={handleSaveCustom}
                      faceColor={Colors.safetyOrange}
                      lipColor={Colors.borderDark}
                      borderColor={Colors.borderDark}
                      borderWidth={1.5}
                      borderRadius={9}
                      lipHeight={3}
                      haptic="medium"
                      surfaceStyle={styles.actionBtnFace}
                    >
                      <Text style={styles.actionBtnDarkText}>SAVE KEY →</Text>
                    </TactileKey>
                  </View>
                </View>
              </>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.canvas,
  },
  flexOne: { flex: 1 },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
    backgroundColor: Colors.canvas,
  },
  iconKey: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextCol: {
    flex: 1,
  },
  modelLabel: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    color: Colors.textSecondary,
    letterSpacing: 1.1,
  },
  headerTitle: {
    fontFamily: Fonts.display,
    fontSize: 17,
    color: Colors.textPrimary,
    marginTop: 1,
  },
  modeToggleFace: {
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  modeToggleText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.borderDark,
    letterSpacing: 0.4,
  },
  scrollArea: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 40,
  },
  searchWell: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.searchWell,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
    paddingHorizontal: 12,
    height: 44,
    gap: 8,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 13.5,
    color: Colors.textPrimary,
    paddingVertical: 0,
  },
  chipsRow: {
    gap: 7,
    paddingBottom: 12,
  },
  chipFace: {
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  chipText: {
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
  catalogRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 10,
  },
  catalogRowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  catalogTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: Colors.textPrimary,
  },
  catalogSub: {
    fontFamily: Fonts.mono,
    fontSize: 8.5,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  addBtnFace: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  addBtnText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9,
    color: Colors.textWhite,
    letterSpacing: 0.4,
  },
  emptyBox: {
    padding: 24,
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    color: Colors.textSecondary,
  },
  expandBtnFace: {
    paddingVertical: 11,
    alignItems: 'center',
  },
  expandBtnText: {
    fontFamily: Fonts.monoBold,
    fontSize: 10,
    color: Colors.textPrimary,
    letterSpacing: 0.5,
  },
  inspectorTray: {
    backgroundColor: Colors.tray,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
    padding: 12,
    marginBottom: 12,
  },
  inspectorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  ledDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  inspectorTitle: {
    flex: 1,
    fontFamily: Fonts.monoBold,
    fontSize: 10,
    color: Colors.textPrimary,
    letterSpacing: 0.6,
  },
  inspectorCaptureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inspectorPkg: {
    fontFamily: Fonts.monoBold,
    fontSize: 10,
    color: Colors.textPrimary,
  },
  inspectorCls: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    color: Colors.textSecondary,
  },
  inspectorHint: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 16,
  },
  smallKeyFace: {
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  smallKeyText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9,
    color: Colors.borderDark,
    letterSpacing: 0.4,
  },
  tray: {
    backgroundColor: Colors.tray,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
    padding: 14,
  },
  formLabel: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.textSecondary,
    letterSpacing: 0.7,
    marginTop: 10,
    marginBottom: 5,
  },
  formInput: {
    backgroundColor: Colors.keycap,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: Fonts.sans,
    fontSize: 13.5,
    color: Colors.textPrimary,
  },
  formInputMono: {
    backgroundColor: Colors.keycap,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: Fonts.mono,
    fontSize: 11,
    color: Colors.textPrimary,
  },
  quickChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  quickChipFace: {
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  quickChipText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9,
    color: Colors.textPrimary,
  },
  colorsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  colorDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
  },
  colorDotActive: {
    borderWidth: 2.5,
    borderColor: Colors.borderDark,
    transform: [{ scale: 1.1 }],
  },
  advToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 14,
  },
  advToggleText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.textSecondary,
    letterSpacing: 0.4,
  },
  advBox: {
    marginTop: 4,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  formActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  actionBtnFace: {
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnDarkText: {
    fontFamily: Fonts.monoBold,
    fontSize: 10.5,
    color: Colors.borderDark,
    letterSpacing: 0.5,
  },
});
