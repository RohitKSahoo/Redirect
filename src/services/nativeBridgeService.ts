import { NativeModules, Platform } from 'react-native';
import { SettingItem } from '../types';

const { RedirectBridgeModule } = NativeModules;

export interface QuickTileSlotState {
  slot1: SettingItem | null;
  slot2: SettingItem | null;
  slot3: SettingItem | null;
}

export const NativeBridge = {
  /**
   * Synchronize the user's pinned shortcuts list to Android SharedPreferences
   * for the Bento Grid and Single Shortcut Home Screen Widgets.
   */
  async syncShortcutsToNative(pinnedItems: SettingItem[]): Promise<boolean> {
    if (Platform.OS !== 'android' || !RedirectBridgeModule) return false;
    try {
      const payload = pinnedItems.map(item => ({
        id: item.id,
        title: item.title,
        action: item.intent.action,
        packageName: item.intent.packageName || '',
        className: item.intent.className || '',
        dataUri: item.intent.dataUri || '',
        fallbackAction: item.intent.fallbackActions?.[0] || 'android.settings.SETTINGS',
        accentColor: item.accentColor,
        icon: item.icon,
      }));

      return await RedirectBridgeModule.syncShortcuts(JSON.stringify(payload));
    } catch (e) {
      console.warn('NativeBridge syncShortcuts failed:', e);
      return false;
    }
  },

  /**
   * Pin a specific shortcut directly to the Android Home Screen (ShortcutManager).
   */
  async pinToHomeScreen(item: SettingItem): Promise<{ success: boolean; error?: string }> {
    if (Platform.OS !== 'android' || !RedirectBridgeModule) {
      return { success: false, error: 'Home Screen pinning is only supported on Android' };
    }
    try {
      const payload = {
        id: item.id,
        title: item.title,
        action: item.intent.action,
        packageName: item.intent.packageName || '',
        className: item.intent.className || '',
        dataUri: item.intent.dataUri || '',
        fallbackAction: item.intent.fallbackActions?.[0] || 'android.settings.SETTINGS',
        accentColor: item.accentColor,
        icon: item.icon,
      };

      const success = await RedirectBridgeModule.pinShortcutToHomeScreen(JSON.stringify(payload));
      return { success: !!success };
    } catch (e: any) {
      return { success: false, error: e?.message || 'Failed to pin shortcut' };
    }
  },

  /**
   * Check if the device launcher supports programmatic home screen pinning.
   */
  async isPinShortcutSupported(): Promise<boolean> {
    if (Platform.OS !== 'android' || !RedirectBridgeModule) return false;
    try {
      return await RedirectBridgeModule.isPinShortcutSupported();
    } catch {
      return false;
    }
  },

  /**
   * Assign or clear a shortcut in one of the 3 Quick Settings Notification Shade slots.
   */
  async setQuickTileSlot(slot: 1 | 2 | 3, item: SettingItem | null): Promise<boolean> {
    if (Platform.OS !== 'android' || !RedirectBridgeModule) return false;
    try {
      const payload = item
        ? JSON.stringify({
            id: item.id,
            title: item.title,
            icon: item.icon,
            action: item.intent.action,
            packageName: item.intent.packageName || '',
            className: item.intent.className || '',
            dataUri: item.intent.dataUri || '',
            fallbackAction: item.intent.fallbackActions?.[0] || 'android.settings.SETTINGS',
            accentColor: item.accentColor,
          })
        : '';

      return await RedirectBridgeModule.setTileSlot(slot, payload);
    } catch (e) {
      console.warn('NativeBridge setQuickTileSlot failed:', e);
      return false;
    }
  },

  /**
   * Read the shortcuts currently mapped to Tile Slot 1, 2, and 3.
   */
  async getQuickTileSlots(): Promise<QuickTileSlotState> {
    if (Platform.OS !== 'android' || !RedirectBridgeModule) {
      return { slot1: null, slot2: null, slot3: null };
    }
    try {
      const res = await RedirectBridgeModule.getTileSlots();
      const parseSlot = (str?: string | null): SettingItem | null => {
        if (!str) return null;
        try {
          const json = JSON.parse(str);
          return {
            id: json.id || 'tile_item',
            title: json.title,
            shortDescription: 'Quick Settings Tile',
            category: 'system',
            icon: json.icon || 'view-dashboard-outline',
            accentColor: json.accentColor || '#3A86FF',
            intent: {
              action: json.action,
              packageName: json.packageName || undefined,
              className: json.className || undefined,
              dataUri: json.dataUri || undefined,
              fallbackActions: [json.fallbackAction || 'android.settings.SETTINGS'],
            },
            keywords: [],
            isBankingCritical: false,
          };
        } catch {
          return null;
        }
      };

      return {
        slot1: parseSlot(res?.slot1),
        slot2: parseSlot(res?.slot2),
        slot3: parseSlot(res?.slot3),
      };
    } catch {
      return { slot1: null, slot2: null, slot3: null };
    }
  },

  /**
   * Prompt the user to add the Quick Tile directly to the Notification Shade (Android 13+).
   */
  async requestAddTileToShade(slot: 1 | 2 | 3): Promise<boolean> {
    if (Platform.OS !== 'android' || !RedirectBridgeModule?.requestAddTileToShade) return false;
    try {
      return await RedirectBridgeModule.requestAddTileToShade(slot);
    } catch {
      return false;
    }
  },

  /**
   * Check if android.permission.WRITE_SECURE_SETTINGS has been granted via ADB.
   */
  async hasWriteSecureSettingsPermission(): Promise<boolean> {
    if (Platform.OS !== 'android' || !RedirectBridgeModule) return false;
    try {
      return await RedirectBridgeModule.hasWriteSecureSettingsPermission();
    } catch {
      return false;
    }
  },

  /**
   * Read an integer value from Settings.Global.
   */
  async getGlobalSetting(key: string, defaultValue = 0): Promise<number> {
    if (Platform.OS !== 'android' || !RedirectBridgeModule) return defaultValue;
    try {
      return await RedirectBridgeModule.getGlobalSetting(key, defaultValue);
    } catch {
      return defaultValue;
    }
  },

  /**
   * Write an integer value to Settings.Global.
   */
  async setGlobalSetting(key: string, value: number): Promise<boolean> {
    if (Platform.OS !== 'android' || !RedirectBridgeModule) return false;
    try {
      return await RedirectBridgeModule.setGlobalSetting(key, value);
    } catch (e) {
      console.warn(`NativeBridge setGlobalSetting(${key}) failed:`, e);
      return false;
    }
  },

  /**
   * Read a string value from Settings.Secure.
   */
  async getSecureSetting(key: string): Promise<string> {
    if (Platform.OS !== 'android' || !RedirectBridgeModule) return '';
    try {
      return await RedirectBridgeModule.getSecureSetting(key);
    } catch {
      return '';
    }
  },

  /**
   * Write a string value to Settings.Secure.
   */
  async setSecureSetting(key: string, value: string): Promise<boolean> {
    if (Platform.OS !== 'android' || !RedirectBridgeModule) return false;
    try {
      return await RedirectBridgeModule.setSecureSetting(key, value);
    } catch (e) {
      console.warn(`NativeBridge setSecureSetting(${key}) failed:`, e);
      return false;
    }
  },

  /**
   * Save Group A (sensitive apps to cloak from) and Group B (apps requiring accessibility)
   * into native SharedPreferences and notify ScreenDetectorService.
   */
  async configureCloakingGroups(groupA: string[], groupB: string[]): Promise<boolean> {
    if (Platform.OS !== 'android' || !RedirectBridgeModule) return false;
    try {
      return await RedirectBridgeModule.configureCloakingGroups(
        JSON.stringify(groupA),
        JSON.stringify(groupB)
      );
    } catch (e) {
      console.warn('NativeBridge configureCloakingGroups failed:', e);
      return false;
    }
  },

  /**
   * Read the configured package arrays for Group A and Group B.
   */
  async getCloakingGroups(): Promise<{ groupA: string[]; groupB: string[] }> {
    if (Platform.OS !== 'android' || !RedirectBridgeModule) {
      return { groupA: [], groupB: [] };
    }
    try {
      const res = await RedirectBridgeModule.getCloakingGroups();
      return {
        groupA: JSON.parse(res?.groupA || '[]'),
        groupB: JSON.parse(res?.groupB || '[]'),
      };
    } catch {
      return { groupA: [], groupB: [] };
    }
  },

  /**
   * Play a low-latency mechanical switch click via Android SoundPool.
   * profile: 'thock' | 'clicky' | 'beep' | 'toggle' | 'mute'
   * rateOverride: pass > 0 for deterministic pitch (e.g. synth notes); pass 0 for random jitter.
   */
  playKeySound(
    profile: 'thock' | 'clicky' | 'beep' | 'toggle' | 'mute',
    volume = 0.85,
    rateOverride = 0
  ): void {
    if (Platform.OS !== 'android' || !RedirectBridgeModule?.playKeySound) return;
    try {
      RedirectBridgeModule.playKeySound(profile, volume, rateOverride);
    } catch {
      // Ignore audio errors
    }
  },

  /**
   * Query all installed launcher applications on the device.
   */
  async getInstalledApplications(): Promise<{ packageName: string; appName: string; isSystemApp: boolean; icon?: string }[]> {
    if (Platform.OS !== 'android' || !RedirectBridgeModule?.getInstalledApplications) {
      return [];
    }
    try {
      const list = await RedirectBridgeModule.getInstalledApplications();
      return list || [];
    } catch (e) {
      console.warn('NativeBridge getInstalledApplications failed:', e);
      return [];
    }
  },
};


