import { NativeModules, NativeEventEmitter, Platform } from 'react-native';

const { UpdaterModule } = NativeModules;

export interface UpdateInfo {
  hasUpdate: boolean;
  latestVersion: string;
  currentVersion: string;
  downloadUrl: string | null;
  releaseNotes: string;
  releasePageUrl: string;
  assetSizeBytes: number;
  sha256Expected: string | null;
  skipped: boolean;
  fromCache: boolean;
}

export interface UpdateProgress {
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
}

export interface AppVersionInfo {
  versionName: string;
  versionCode: number;
  supportedAbis: string[];
}

const eventEmitter =
  Platform.OS === 'android' && UpdaterModule
    ? new NativeEventEmitter(UpdaterModule)
    : null;

export const UpdaterService = {
  isSupported(): boolean {
    return Platform.OS === 'android' && Boolean(UpdaterModule);
  },

  async getAppVersion(): Promise<AppVersionInfo> {
    if (!this.isSupported()) {
      return { versionName: '1.0.0', versionCode: 1, supportedAbis: [] };
    }
    return await UpdaterModule.getAppVersion();
  },

  async checkForUpdates(force = false): Promise<UpdateInfo> {
    if (!this.isSupported()) {
      return {
        hasUpdate: false,
        latestVersion: '1.0.0',
        currentVersion: '1.0.0',
        downloadUrl: null,
        releaseNotes: '',
        releasePageUrl: 'https://github.com/RohitKSahoo/Redirect/releases',
        assetSizeBytes: 0,
        sha256Expected: null,
        skipped: false,
        fromCache: false,
      };
    }
    return await UpdaterModule.checkForUpdates(force);
  },

  async downloadUpdate(
    downloadUrl: string,
    version: string,
    sha256Expected?: string | null
  ): Promise<string> {
    if (!this.isSupported()) {
      throw new Error('In-app updates are only supported on Android.');
    }
    return await UpdaterModule.downloadUpdate(
      downloadUrl,
      version,
      sha256Expected || null
    );
  },

  cancelDownload(): void {
    if (this.isSupported()) {
      UpdaterModule.cancelDownload();
    }
  },

  async canRequestPackageInstalls(): Promise<boolean> {
    if (!this.isSupported()) return false;
    return await UpdaterModule.canRequestPackageInstalls();
  },

  async requestInstallPermission(): Promise<boolean> {
    if (!this.isSupported()) return false;
    return await UpdaterModule.requestInstallPermission();
  },

  async installApk(apkPath: string): Promise<boolean> {
    if (!this.isSupported()) return false;
    return await UpdaterModule.installApk(apkPath);
  },

  async getPendingApkPath(): Promise<string | null> {
    if (!this.isSupported()) return null;
    return await UpdaterModule.getPendingApkPath();
  },

  async clearPendingApkPath(): Promise<void> {
    if (this.isSupported()) {
      await UpdaterModule.clearPendingApkPath();
    }
  },

  async skipVersion(version: string): Promise<void> {
    if (this.isSupported()) {
      await UpdaterModule.skipVersion(version);
    }
  },

  async cleanupOldApks(): Promise<void> {
    if (this.isSupported()) {
      await UpdaterModule.cleanupOldApks();
    }
  },

  async scheduleBackgroundCheck(): Promise<void> {
    if (this.isSupported()) {
      await UpdaterModule.scheduleBackgroundCheck();
    }
  },

  async consumeUpdateTrigger(): Promise<boolean> {
    if (!this.isSupported()) return false;
    return await UpdaterModule.consumeUpdateTrigger();
  },

  subscribeProgress(callback: (progress: UpdateProgress) => void) {
    if (!eventEmitter) return { remove: () => {} };
    return eventEmitter.addListener('onUpdateProgress', (data: any) => {
      callback(data as UpdateProgress);
    });
  },

  subscribeUpdateTrigger(callback: () => void) {
    if (!eventEmitter) return { remove: () => {} };
    return eventEmitter.addListener('onUpdateTrigger', () => {
      callback();
    });
  },
};
