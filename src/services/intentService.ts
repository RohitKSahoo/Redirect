import * as IntentLauncher from 'expo-intent-launcher';
import { Platform } from 'react-native';
import { IntentConfig } from '../types';

export interface LaunchResult {
  success: boolean;
  actionUsed: string;
  error?: string;
}

export interface LaunchOptions {
  noRootFallback?: boolean;
}

export const launchSettingsIntent = async (
  config: IntentConfig,
  options?: LaunchOptions
): Promise<LaunchResult> => {
  if (Platform.OS !== 'android') {
    return {
      success: false,
      actionUsed: config.action,
      error: 'Direct settings intents are only supported on Android devices.',
    };
  }

  // 1. Try Primary Action
  try {
    await IntentLauncher.startActivityAsync(config.action, {
      packageName: config.packageName,
      className: config.className,
      data: config.dataUri,
    });
    return { success: true, actionUsed: config.action };
  } catch (primaryError: any) {
    console.warn(`[IntentService] Primary action ${config.action} failed:`, primaryError?.message);

    // 2. Try Fallbacks if provided
    if (config.fallbackActions && config.fallbackActions.length > 0) {
      for (const fallbackAction of config.fallbackActions) {
        if (fallbackAction === 'android.settings.SETTINGS' && options?.noRootFallback) {
          continue;
        }
        try {
          await IntentLauncher.startActivityAsync(fallbackAction, {
            data: config.dataUri,
          });
          return { success: true, actionUsed: fallbackAction };
        } catch (fallbackError) {
          console.warn(`[IntentService] Fallback ${fallbackAction} failed:`, fallbackError);
        }
      }
    }

    // 3. Surface failure so IntentErrorModal (with "Open Main Settings") or test alert can inform the user
    return {
      success: false,
      actionUsed: config.action,
      error:
        primaryError?.message ||
        'Target screen is unavailable or restricted on your device skin.',
    };
  }
};
