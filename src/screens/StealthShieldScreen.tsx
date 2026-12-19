import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
  Image,
  StatusBar as RNStatusBar,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { NativeBridge } from '../services/nativeBridgeService';

interface StealthShieldScreenProps {
  onBack: () => void;
}

interface InstalledApp {
  packageName: string;
  appName: string;
  isSystemApp: boolean;
  icon?: string;
}

const ADB_COMMAND = 'adb shell pm grant com.redirect.settings android.permission.WRITE_SECURE_SETTINGS';

export const StealthShieldScreen: React.FC<StealthShieldScreenProps> = ({ onBack }) => {
  const [activeTab, setActiveTab] = useState<'cloaked' | 'whitelisted' | 'setup'>('cloaked');
  const [cloakedApps, setCloakedApps] = useState<string[]>([]);
  const [whitelistedApps, setWhitelistedApps] = useState<string[]>([]);
  const [hasPermission, setHasPermission] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [isCopied, setIsCopied] = useState<boolean>(false);

  // Installed apps picker state
  const [installedApps, setInstalledApps] = useState<InstalledApp[]>([]);
  const [showPicker, setShowPicker] = useState<boolean>(false);
  const [pickerSearch, setPickerSearch] = useState<string>('');
  const [pickerTarget, setPickerTarget] = useState<'cloaked' | 'whitelisted'>('cloaked');

  // Snackbar state
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);

  const showSnackbar = useCallback((msg: string) => {
    setSnackbarMessage(msg);
    setTimeout(() => {
      setSnackbarMessage(prev => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  const topInset = useMemo(() => {
    if (Platform.OS === 'android') {
      return (RNStatusBar.currentHeight || 28) + 12;
    }
    return 48;
  }, []);

  useEffect(() => {
    let isMounted = true;
    (async () => {
      setLoading(true);
      const perm = await NativeBridge.hasWriteSecureSettingsPermission();
      const groups = await NativeBridge.getCloakingGroups();
      const apps = await NativeBridge.getInstalledApplications();
      if (isMounted) {
        setHasPermission(perm);
        setCloakedApps(groups.groupA);
        setWhitelistedApps(groups.groupB);
        setInstalledApps(apps.sort((a, b) => a.appName.localeCompare(b.appName)));
        setLoading(false);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleAddFromPicker = async (pkg: string) => {
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}

    const appName = getAppName(pkg);

    if (pickerTarget === 'cloaked') {
      if (cloakedApps.includes(pkg)) return;
      const updated = [...cloakedApps, pkg];
      setCloakedApps(updated);
      await NativeBridge.configureCloakingGroups(updated, whitelistedApps);
      showSnackbar(`Added to Protected: ${appName}`);
    } else {
      if (whitelistedApps.includes(pkg)) return;
      const updated = [...whitelistedApps, pkg];
      setWhitelistedApps(updated);
      await NativeBridge.configureCloakingGroups(cloakedApps, updated);
      showSnackbar(`Added to Tools: ${appName}`);
    }
    setShowPicker(false);
    setPickerSearch('');
  };

  const handleRemoveApp = async (pkg: string, listType: 'cloaked' | 'whitelisted') => {
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}

    const appName = getAppName(pkg);

    if (listType === 'cloaked') {
      const updated = cloakedApps.filter(p => p !== pkg);
      setCloakedApps(updated);
      await NativeBridge.configureCloakingGroups(updated, whitelistedApps);
      showSnackbar(`Removed from Protected: ${appName}`);
    } else {
      // Prevent deleting Redirect itself from Tools
      if (pkg === 'com.redirect.settings') {
        showSnackbar('Redirect is permanently kept in Tools');
        return;
      }
      const updated = whitelistedApps.filter(p => p !== pkg);
      setWhitelistedApps(updated);
      await NativeBridge.configureCloakingGroups(cloakedApps, updated);
      showSnackbar(`Removed from Tools: ${appName}`);
    }
  };

  const handleCopyAdbCommand = async () => {
    try {
      await Clipboard.setStringAsync(ADB_COMMAND);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2500);
    } catch {
      Alert.alert('Copy Error', 'Failed to copy command to clipboard.');
    }
  };

  const verifyPermission = async () => {
    const perm = await NativeBridge.hasWriteSecureSettingsPermission();
    setHasPermission(perm);
    if (perm) {
      try {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {}
      Alert.alert(
        'Permission Verified',
        'WRITE_SECURE_SETTINGS is active! Real-time stealth shield is armed.'
      );
    } else {
      try {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      } catch {}
      Alert.alert(
        'Permission Not Detected',
        'Please connect your device to your computer via USB debugging and run the ADB grant command.'
      );
    }
  };

  const filteredPickerApps = useMemo(() => {
    const activeList = pickerTarget === 'cloaked' ? cloakedApps : whitelistedApps;
    const q = pickerSearch.trim().toLowerCase();
    return installedApps.filter(app => {
      const isAlreadyAdded = activeList.includes(app.packageName);
      if (isAlreadyAdded) return false;
      if (!q) return true;
      return (
        app.appName.toLowerCase().includes(q) ||
        app.packageName.toLowerCase().includes(q)
      );
    });
  }, [installedApps, pickerSearch, pickerTarget, cloakedApps, whitelistedApps]);

  const getAppName = useCallback((pkg: string) => {
    const found = installedApps.find(a => a.packageName === pkg);
    return found ? found.appName : pkg;
  }, [installedApps]);

  const getAppIcon = useCallback((pkg: string) => {
    const found = installedApps.find(a => a.packageName === pkg);
    return found?.icon;
  }, [installedApps]);

  return (
    <View style={[styles.pageContainer, { paddingTop: topInset }]}>
      <StatusBar style="dark" />

      {/* Decorative ambient glass light blobs in background */}
      <View style={styles.ambientGlowTop} />
      <View style={styles.ambientGlowBottom} />

      {/* Top Navigation Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={onBack}
          activeOpacity={0.7}
        >
          <MaterialCommunityIcons name="arrow-left" size={20} color={Colors.textPrimary} />
          <Text style={styles.backButtonText}>Back</Text>
        </TouchableOpacity>

        <View style={styles.headerStatusBadge}>
          <View style={[styles.statusDot, hasPermission ? styles.statusDotActive : styles.statusDotInactive]} />
          <Text style={styles.headerStatusText}>
            {hasPermission ? 'ACTIVE' : 'SETUP REQUIRED'}
          </Text>
        </View>
      </View>

      {/* Page Title & Mission Statement */}
      <View style={styles.pageHeader}>
        <View style={styles.shieldTitleRow}>
          <View style={styles.shieldIconBox}>
            <MaterialCommunityIcons name="shield-check" size={26} color={Colors.safetyOrange} />
          </View>
          <View style={styles.titleTextCol}>
            <Text style={styles.title}>Stealth Shield</Text>
            <Text style={styles.subtitle}>Zero-Latency Contextual Security Isolation</Text>
          </View>
        </View>

        <Text style={styles.summaryParagraph}>
          Automatically prevents banking and sensitive applications from detecting Developer Options, USB Debugging, Wireless Debugging, and third-party Accessibility Services.
        </Text>
      </View>

      {/* Permission Status Banner */}
      <TouchableOpacity
        style={[
          styles.permBanner,
          hasPermission ? styles.permBannerGranted : styles.permBannerMissing,
        ]}
        onPress={() => {
          setShowPicker(false);
          setActiveTab('setup');
        }}
        activeOpacity={0.8}
      >
        <MaterialCommunityIcons
          name={hasPermission ? 'shield-check-outline' : 'shield-alert-outline'}
          size={18}
          color={hasPermission ? Colors.emerald : '#D97706'}
        />
        <Text style={styles.permText}>
          {hasPermission
            ? 'ADB Secure Permission Granted • Real-time Shield is active'
            : 'ADB Permission Needed • Tap here for setup instructions'}
        </Text>
        <MaterialCommunityIcons
          name="chevron-right"
          size={16}
          color={hasPermission ? Colors.emerald : '#D97706'}
        />
      </TouchableOpacity>

      {/* Segmented Tab Navigation */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'cloaked' && styles.tabItemActive]}
          onPress={() => {
            setShowPicker(false);
            setActiveTab('cloaked');
          }}
          activeOpacity={0.8}
        >
          <MaterialCommunityIcons
            name="shield-lock-outline"
            size={16}
            color={activeTab === 'cloaked' ? Colors.textPrimary : Colors.textMuted}
          />
          <Text style={[styles.tabLabel, activeTab === 'cloaked' && styles.tabLabelActive]}>
            Protected ({cloakedApps.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'whitelisted' && styles.tabItemActive]}
          onPress={() => {
            setShowPicker(false);
            setActiveTab('whitelisted');
          }}
          activeOpacity={0.8}
        >
          <MaterialCommunityIcons
            name="hammer-wrench"
            size={16}
            color={activeTab === 'whitelisted' ? Colors.textPrimary : Colors.textMuted}
          />
          <Text style={[styles.tabLabel, activeTab === 'whitelisted' && styles.tabLabelActive]}>
            Tools ({whitelistedApps.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'setup' && styles.tabItemActive]}
          onPress={() => {
            setShowPicker(false);
            setActiveTab('setup');
          }}
          activeOpacity={0.8}
        >
          <MaterialCommunityIcons
            name="console-line"
            size={16}
            color={activeTab === 'setup' ? Colors.textPrimary : Colors.textMuted}
          />
          <Text style={[styles.tabLabel, activeTab === 'setup' && styles.tabLabelActive]}>
            ADB Setup
          </Text>
        </TouchableOpacity>
      </View>

      {/* Main Content Area */}
      {loading ? (
        <View style={styles.loaderArea}>
          <ActivityIndicator size="large" color={Colors.accentBlue} />
          <Text style={styles.loadingText}>Loading applications and security state...</Text>
        </View>
      ) : showPicker ? (
        /* =========================================================================
         * INSTALLED APPS PICKER SUB-VIEW
         * ========================================================================= */
        <View style={styles.pickerContainer}>
          <View style={styles.pickerHeaderRow}>
            <View style={styles.pickerTitleGroup}>
              <Text style={styles.pickerTitle}>
                Select {pickerTarget === 'cloaked' ? 'Protected App' : 'Tool App'}
              </Text>
              <Text style={styles.pickerSubtitle}>
                Choose an application installed on your device
              </Text>
            </View>
            <TouchableOpacity
              style={styles.pickerBackBtn}
              onPress={() => setShowPicker(false)}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="arrow-left" size={16} color={Colors.textPrimary} />
              <Text style={styles.pickerBackText}>Back</Text>
            </TouchableOpacity>
          </View>

          {/* Search Bar for installed apps */}
          <View style={styles.pickerSearchBox}>
            <MaterialCommunityIcons name="magnify" size={18} color={Colors.textMuted} />
            <TextInput
              style={styles.pickerSearchInput}
              placeholder="Search installed apps..."
              placeholderTextColor={Colors.textMuted}
              value={pickerSearch}
              onChangeText={setPickerSearch}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {pickerSearch.length > 0 && (
              <TouchableOpacity onPress={() => setPickerSearch('')}>
                <MaterialCommunityIcons name="close-circle" size={16} color={Colors.textMuted} />
              </TouchableOpacity>
            )}
          </View>

          <ScrollView style={styles.pickerListScroll} showsVerticalScrollIndicator={false}>
            {filteredPickerApps.length === 0 ? (
              <View style={styles.emptyListPlaceholder}>
                <Text style={styles.emptyPlaceholderText}>No matching installed applications found</Text>
              </View>
            ) : (
              filteredPickerApps.map(app => (
                <TouchableOpacity
                  key={app.packageName}
                  style={styles.pickerItemRow}
                  onPress={() => handleAddFromPicker(app.packageName)}
                  activeOpacity={0.7}
                >
                  <View style={styles.pickerAppIcon}>
                    {app.icon ? (
                      <Image source={{ uri: app.icon }} style={styles.appRealIcon} />
                    ) : (
                      <MaterialCommunityIcons
                        name={pickerTarget === 'cloaked' ? 'cellphone-lock' : 'application'}
                        size={18}
                        color={pickerTarget === 'cloaked' ? Colors.accentBlue : Colors.emerald}
                      />
                    )}
                  </View>
                  <View style={styles.pickerAppDetails}>
                    <Text style={styles.pickerAppNameText} numberOfLines={1}>
                      {app.appName}
                    </Text>
                    <Text style={styles.pickerAppPkgText} numberOfLines={1}>
                      {app.packageName}
                    </Text>
                  </View>
                  <View style={styles.pickerAddBadge}>
                    <MaterialCommunityIcons name="plus" size={16} color="#FFFFFF" />
                  </View>
                </TouchableOpacity>
              ))
            )}
          </ScrollView>
        </View>
      ) : (
        /* =========================================================================
         * MAIN TABS CONTENT
         * ========================================================================= */
        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* TAB 1: CLOAKED APPS (SENSITIVE / BANKING) */}
          {activeTab === 'cloaked' && (
            <View>
              <View style={styles.glassInfoBox}>
                <View style={styles.infoTitleRow}>
                  <MaterialCommunityIcons name="shield-lock" size={18} color={Colors.accentBlue} />
                  <Text style={styles.infoHeading}>Protected / Banking Apps</Text>
                </View>
                <Text style={styles.infoDescription}>
                  When any app added here enters the foreground, Redirect instantly isolates and turns off:
                </Text>
                <View style={styles.featureBulletedList}>
                  <View style={styles.bulletItem}>
                    <MaterialCommunityIcons name="check-circle" size={14} color={Colors.emerald} />
                    <Text style={styles.bulletItemText}>Third-party Accessibility Services (wiped in 0ms)</Text>
                  </View>
                  <View style={styles.bulletItem}>
                    <MaterialCommunityIcons name="check-circle" size={14} color={Colors.emerald} />
                    <Text style={styles.bulletItemText}>Developer Options (silently disabled)</Text>
                  </View>
                  <View style={styles.bulletItem}>
                    <MaterialCommunityIcons name="check-circle" size={14} color={Colors.emerald} />
                    <Text style={styles.bulletItemText}>USB Debugging &amp; Wireless Debugging (turned off)</Text>
                  </View>
                </View>
              </View>

              {/* Add App Button */}
              <TouchableOpacity
                style={styles.addAppActionCard}
                onPress={() => {
                  setPickerTarget('cloaked');
                  setShowPicker(true);
                }}
                activeOpacity={0.8}
              >
                <View style={styles.addAppActionIcon}>
                  <MaterialCommunityIcons name="plus" size={20} color="#FFFFFF" />
                </View>
                <View style={styles.addAppActionDetails}>
                  <Text style={styles.addAppActionTitle}>Add Protected App</Text>
                  <Text style={styles.addAppActionSub}>
                    Select any banking, UPI, or sensitive app from your device
                  </Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={20} color={Colors.textMuted} />
              </TouchableOpacity>

              <Text style={styles.listSectionHeading}>
                Protected Apps ({cloakedApps.length})
              </Text>
              {cloakedApps.length === 0 ? (
                <View style={styles.emptyListPlaceholder}>
                  <MaterialCommunityIcons
                    name="shield-plus-outline"
                    size={32}
                    color={Colors.textMuted}
                  />
                  <Text style={styles.emptyPlaceholderText}>
                    No apps added yet. Tap &quot;Add Protected App&quot; above to select your banking apps.
                  </Text>
                </View>
              ) : (
                cloakedApps.map(pkg => (
                  <View key={pkg} style={styles.packageCard}>
                    <View style={styles.packageIconBadge}>
                      {getAppIcon(pkg) ? (
                        <Image source={{ uri: getAppIcon(pkg) }} style={styles.appRealIcon} />
                      ) : (
                        <MaterialCommunityIcons
                          name="cellphone-lock"
                          size={18}
                          color={Colors.accentBlue}
                        />
                      )}
                    </View>
                    <View style={styles.packageTextGroup}>
                      <Text style={styles.packageDisplayNameText} numberOfLines={1}>
                        {getAppName(pkg)}
                      </Text>
                      <Text style={styles.packageNameText} numberOfLines={1}>
                        {pkg}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.deleteBadge}
                      onPress={() => handleRemoveApp(pkg, 'cloaked')}
                      activeOpacity={0.7}
                    >
                      <MaterialCommunityIcons name="trash-can-outline" size={16} color="#EF4444" />
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </View>
          )}

          {/* TAB 2: WHITELISTED APPS (TOOLS & AUTOMATION) */}
          {activeTab === 'whitelisted' && (
            <View>
              <View style={styles.glassInfoBox}>
                <View style={styles.infoTitleRow}>
                  <MaterialCommunityIcons name="tools" size={18} color={Colors.emerald} />
                  <Text style={styles.infoHeading}>Tools &amp; Work Environments</Text>
                </View>
                <Text style={styles.infoDescription}>
                  These are your development tools, IDEs, automation apps, or password managers. As soon as you exit any protected app, Redirect immediately restores:
                </Text>
                <View style={styles.featureBulletedList}>
                  <View style={styles.bulletItem}>
                    <MaterialCommunityIcons name="check-circle" size={14} color={Colors.emerald} />
                    <Text style={styles.bulletItemText}>All original Accessibility Services</Text>
                  </View>
                  <View style={styles.bulletItem}>
                    <MaterialCommunityIcons name="check-circle" size={14} color={Colors.emerald} />
                    <Text style={styles.bulletItemText}>Developer Options state</Text>
                  </View>
                  <View style={styles.bulletItem}>
                    <MaterialCommunityIcons name="check-circle" size={14} color={Colors.emerald} />
                    <Text style={styles.bulletItemText}>USB Debugging and Wireless Debugging states</Text>
                  </View>
                </View>
              </View>

              {/* Add Tool App Button */}
              <TouchableOpacity
                style={styles.addAppActionCard}
                onPress={() => {
                  setPickerTarget('whitelisted');
                  setShowPicker(true);
                }}
                activeOpacity={0.8}
              >
                <View style={[styles.addAppActionIcon, { backgroundColor: Colors.emerald }]}>
                  <MaterialCommunityIcons name="plus" size={20} color="#FFFFFF" />
                </View>
                <View style={styles.addAppActionDetails}>
                  <Text style={styles.addAppActionTitle}>Add Installed Tool</Text>
                  <Text style={styles.addAppActionSub}>
                    Pick an automation tool, password manager, or gesture app
                  </Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={20} color={Colors.textMuted} />
              </TouchableOpacity>

              <Text style={styles.listSectionHeading}>
                Restored Tool Apps ({whitelistedApps.length})
              </Text>
              {whitelistedApps.length === 0 ? (
                <View style={styles.emptyListPlaceholder}>
                  <MaterialCommunityIcons name="hammer-wrench" size={32} color={Colors.textMuted} />
                  <Text style={styles.emptyPlaceholderText}>
                    No tools listed yet. Tap &quot;Add Installed Tool&quot; to select tools like Bitwarden, Tasker, or Termux.
                  </Text>
                </View>
              ) : (
                whitelistedApps.map(pkg => (
                  <View key={pkg} style={styles.packageCard}>
                    <View style={styles.packageIconBadge}>
                      {getAppIcon(pkg) ? (
                        <Image source={{ uri: getAppIcon(pkg) }} style={styles.appRealIcon} />
                      ) : (
                        <MaterialCommunityIcons
                          name="hammer-wrench"
                          size={18}
                          color={Colors.emerald}
                        />
                      )}
                    </View>
                    <View style={styles.packageTextGroup}>
                      <Text style={styles.packageDisplayNameText} numberOfLines={1}>
                        {pkg === 'com.redirect.settings' ? 'Redirect (This App)' : getAppName(pkg)}
                      </Text>
                      <Text style={styles.packageNameText} numberOfLines={1}>
                        {pkg}
                      </Text>
                    </View>
                    {pkg === 'com.redirect.settings' ? (
                      <View style={styles.defaultBadge}>
                        <MaterialCommunityIcons name="lock-outline" size={14} color={Colors.emerald} />
                        <Text style={styles.defaultBadgeText}>DEFAULT</Text>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={styles.deleteBadge}
                        onPress={() => handleRemoveApp(pkg, 'whitelisted')}
                        activeOpacity={0.7}
                      >
                        <MaterialCommunityIcons name="trash-can-outline" size={16} color="#EF4444" />
                      </TouchableOpacity>
                    )}
                  </View>
                ))
              )}
            </View>
          )}

          {/* TAB 3: ADB SETUP GUIDE & INSTRUCTIONS */}
          {activeTab === 'setup' && (
            <View>
              <View style={styles.glassInfoBox}>
                <View style={styles.infoTitleRow}>
                  <MaterialCommunityIcons name="console-line" size={18} color="#D97706" />
                  <Text style={styles.infoHeading}>Why is WRITE_SECURE_SETTINGS Required?</Text>
                </View>
                <Text style={styles.infoDescription}>
                  Android strictly guards system settings tables (Settings.Global and Settings.Secure). To dynamically toggle Developer Options, USB Debugging, Wireless Debugging, and Accessibility Services in the background, Android requires a one-time privileged grant via ADB.
                </Text>
              </View>

              <View style={styles.stepContainer}>
                <Text style={styles.stepTitle}>Step-by-Step Instructions:</Text>

                <View style={styles.instructionStep}>
                  <View style={styles.stepNumberBadge}>
                    <Text style={styles.stepNumberText}>1</Text>
                  </View>
                  <Text style={styles.instructionText}>
                    Enable <Text style={styles.boldText}>Developer Options</Text> and turn on{' '}
                    <Text style={styles.boldText}>USB Debugging</Text> on this phone.
                  </Text>
                </View>

                <View style={styles.instructionStep}>
                  <View style={styles.stepNumberBadge}>
                    <Text style={styles.stepNumberText}>2</Text>
                  </View>
                  <Text style={styles.instructionText}>
                    Connect your phone to your PC or Mac with a USB cable and tap <Text style={styles.boldText}>Always allow</Text> on the prompt.
                  </Text>
                </View>

                <View style={styles.instructionStep}>
                  <View style={styles.stepNumberBadge}>
                    <Text style={styles.stepNumberText}>3</Text>
                  </View>
                  <Text style={styles.instructionText}>
                    Open PowerShell / Terminal on your computer and execute the command below:
                  </Text>
                </View>
              </View>

              {/* Terminal Code Snippet with Copy Button */}
              <View style={styles.terminalBox}>
                <View style={styles.terminalHeader}>
                  <View style={styles.terminalDots}>
                    <View style={[styles.terminalDot, { backgroundColor: '#EF4444' }]} />
                    <View style={[styles.terminalDot, { backgroundColor: '#F59E0B' }]} />
                    <View style={[styles.terminalDot, { backgroundColor: '#10B981' }]} />
                  </View>
                  <Text style={styles.terminalTitle}>bash / adb terminal</Text>
                  <TouchableOpacity
                    style={styles.terminalCopyBtn}
                    onPress={handleCopyAdbCommand}
                    activeOpacity={0.8}
                  >
                    <MaterialCommunityIcons
                      name={isCopied ? 'check' : 'content-copy'}
                      size={14}
                      color={isCopied ? Colors.emerald : Colors.accentBlue}
                    />
                    <Text style={[styles.terminalCopyBtnText, isCopied && { color: Colors.emerald }]}>
                      {isCopied ? 'Copied!' : 'Copy'}
                    </Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.terminalCode}>{ADB_COMMAND}</Text>
              </View>

              {/* Verify Button */}
              <TouchableOpacity
                style={styles.verifyBtn}
                onPress={verifyPermission}
                activeOpacity={0.8}
              >
                <MaterialCommunityIcons name="refresh" size={18} color="#FFFFFF" />
                <Text style={styles.verifyBtnText}>Check &amp; Verify Permission</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      )}

      {/* Floating Interactive Snack Bar Notification Pill */}
      {snackbarMessage && (
        <View style={styles.snackbarPill}>
          <MaterialCommunityIcons name="information" size={16} color="#FFFFFF" />
          <Text style={styles.snackbarText}>{snackbarMessage}</Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  pageContainer: {
    flex: 1,
    backgroundColor: '#F7F9FC',
    paddingHorizontal: 16,
  },
  ambientGlowTop: {
    position: 'absolute',
    top: -80,
    right: -60,
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(58, 134, 255, 0.08)',
  },
  ambientGlowBottom: {
    position: 'absolute',
    bottom: -60,
    left: -40,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(16, 185, 129, 0.06)',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    gap: 6,
  },
  backButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  headerStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    gap: 6,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  statusDotActive: {
    backgroundColor: Colors.emerald,
  },
  statusDotInactive: {
    backgroundColor: '#D97706',
  },
  headerStatusText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    color: Colors.textPrimary,
  },
  pageHeader: {
    marginBottom: 16,
  },
  shieldTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 8,
  },
  shieldIconBox: {
    width: 46,
    height: 46,
    borderRadius: 4,
    backgroundColor: Colors.accentBlueLight,
    borderWidth: 1,
    borderColor: 'rgba(58, 134, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleTextCol: {
    flex: 1,
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
    color: Colors.textPrimary,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontWeight: '600',
    marginTop: 2,
  },
  summaryParagraph: {
    fontSize: 12.5,
    color: Colors.textSecondary,
    lineHeight: 18,
    fontWeight: '500',
  },
  permBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 4,
    marginBottom: 14,
    gap: 8,
  },
  permBannerGranted: {
    backgroundColor: 'rgba(29, 185, 84, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(29, 185, 84, 0.25)',
  },
  permBannerMissing: {
    backgroundColor: 'rgba(245, 158, 11, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.25)',
  },
  permText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: 4,
    padding: 3,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
  },
  tabItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 3,
    gap: 6,
  },
  tabItemActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 2,
    elevation: 2,
  },
  tabLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  tabLabelActive: {
    color: Colors.textPrimary,
    fontWeight: '700',
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  loaderArea: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 12,
    fontWeight: '500',
  },
  glassInfoBox: {
    padding: 14,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    marginBottom: 14,
  },
  infoTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  infoHeading: {
    fontSize: 13.5,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  infoDescription: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
  featureBulletedList: {
    marginTop: 10,
    gap: 6,
  },
  bulletItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bulletItemText: {
    fontSize: 12,
    color: Colors.textPrimary,
    fontWeight: '600',
  },
  addAppActionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(58, 134, 255, 0.3)',
    marginBottom: 16,
    gap: 12,
  },
  addAppActionIcon: {
    width: 38,
    height: 38,
    borderRadius: 4,
    backgroundColor: Colors.accentBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addAppActionDetails: {
    flex: 1,
  },
  addAppActionTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  addAppActionSub: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  listSectionHeading: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  emptyListPlaceholder: {
    padding: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    borderStyle: 'dashed',
    borderRadius: 4,
    backgroundColor: Colors.tray,
  },
  emptyPlaceholderText: {
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 10,
    lineHeight: 16,
    paddingHorizontal: 20,
  },
  packageCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    marginBottom: 8,
    gap: 12,
  },
  packageIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 4,
    backgroundColor: Colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  appRealIcon: {
    width: 34,
    height: 34,
    borderRadius: 4,
    resizeMode: 'contain',
  },
  packageTextGroup: {
    flex: 1,
  },
  packageDisplayNameText: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  packageNameText: {
    fontSize: 10.5,
    color: Colors.textMuted,
    marginTop: 2,
    fontFamily: Platform.OS === 'android' ? 'monospace' : 'Courier',
  },
  deleteBadge: {
    padding: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
  },
  defaultBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(29, 185, 84, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(29, 185, 84, 0.25)',
    gap: 4,
  },
  defaultBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: Colors.emerald,
    letterSpacing: 0.5,
  },
  snackbarPill: {
    position: 'absolute',
    bottom: 24,
    alignSelf: 'center',
    backgroundColor: '#0F172A',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 24,
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  snackbarText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  stepContainer: {
    padding: 14,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    marginBottom: 14,
  },
  stepTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: 12,
  },
  instructionStep: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
    gap: 10,
  },
  stepNumberBadge: {
    width: 20,
    height: 20,
    borderRadius: 3,
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  stepNumberText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  instructionText: {
    flex: 1,
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  boldText: {
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  terminalBox: {
    borderRadius: 4,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#1E293B',
    marginBottom: 14,
    overflow: 'hidden',
  },
  terminalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#1E293B',
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  terminalDots: {
    flexDirection: 'row',
    gap: 5,
  },
  terminalDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
  },
  terminalTitle: {
    fontSize: 10.5,
    fontFamily: Platform.OS === 'android' ? 'monospace' : 'Courier',
    color: '#94A3B8',
    fontWeight: '600',
  },
  terminalCopyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 3,
    backgroundColor: 'rgba(58, 134, 255, 0.15)',
  },
  terminalCopyBtnText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: Colors.accentBlue,
  },
  terminalCode: {
    fontFamily: Platform.OS === 'android' ? 'monospace' : 'Courier',
    fontSize: 11.5,
    color: '#38BDF8',
    padding: 12,
    lineHeight: 17,
  },
  verifyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.accentBlue,
    paddingVertical: 12,
    borderRadius: 4,
    gap: 8,
  },
  verifyBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  pickerContainer: {
    flex: 1,
  },
  pickerHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  pickerTitleGroup: {
    flex: 1,
  },
  pickerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  pickerSubtitle: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  pickerBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    gap: 4,
  },
  pickerBackText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  pickerSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    marginBottom: 10,
    gap: 8,
  },
  pickerSearchInput: {
    flex: 1,
    fontSize: 12.5,
    color: Colors.textPrimary,
    padding: 0,
  },
  pickerListScroll: {
    flex: 1,
  },
  pickerItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    marginBottom: 6,
    gap: 10,
  },
  pickerAppIcon: {
    width: 34,
    height: 34,
    borderRadius: 4,
    backgroundColor: Colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  pickerAppDetails: {
    flex: 1,
  },
  pickerAppNameText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  pickerAppPkgText: {
    fontSize: 10,
    color: Colors.textMuted,
    marginTop: 2,
    fontFamily: Platform.OS === 'android' ? 'monospace' : 'Courier',
  },
  pickerAddBadge: {
    width: 28,
    height: 28,
    borderRadius: 4,
    backgroundColor: Colors.accentBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
