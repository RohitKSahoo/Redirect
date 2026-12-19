import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  Linking,
  TouchableWithoutFeedback,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors, Fonts } from '../theme/colors';
import { UpdateInfo, UpdaterService } from '../services/updaterService';
import { TactileKey } from './TactileKey';

interface UpdateModalProps {
  visible: boolean;
  updateInfo: UpdateInfo | null;
  onClose: () => void;
  onSkipped: (version: string) => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  visible,
  updateInfo,
  onClose,
  onSkipped,
}) => {
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [downloadedBytes, setDownloadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [awaitingPermission, setAwaitingPermission] = useState(false);

  useEffect(() => {
    const sub = UpdaterService.subscribeProgress(p => {
      if (p.percent >= 0) setProgress(p.percent);
      setDownloadedBytes(p.downloadedBytes);
      setTotalBytes(p.totalBytes);
    });
    return () => sub.remove();
  }, []);

  if (!updateInfo) return null;

  const handleUpdateNow = async () => {
    if (!updateInfo.downloadUrl) {
      setErrorMsg('No APK asset attached to this release. Use Download Manually.');
      return;
    }
    setErrorMsg(null);
    setDownloading(true);
    setProgress(0);
    setDownloadedBytes(0);
    setTotalBytes(updateInfo.assetSizeBytes || 0);

    try {
      const apkPath = await UpdaterService.downloadUpdate(
        updateInfo.downloadUrl,
        updateInfo.latestVersion,
        updateInfo.sha256Expected
      );
      setDownloading(false);

      const canInstall = await UpdaterService.canRequestPackageInstalls();
      if (!canInstall) {
        setAwaitingPermission(true);
        await UpdaterService.requestInstallPermission();
        return;
      }

      const launched = await UpdaterService.installApk(apkPath);
      if (!launched) {
        setErrorMsg('Could not launch package installer. Try Download Manually.');
      } else {
        onClose();
      }
    } catch (e: any) {
      setDownloading(false);
      setErrorMsg(e?.message || 'Download failed. Please retry or download manually.');
    }
  };

  const handleDownloadManually = async () => {
    const targetUrl = updateInfo.downloadUrl || updateInfo.releasePageUrl;
    try {
      if (await Linking.canOpenURL(targetUrl)) {
        await Linking.openURL(targetUrl);
      }
    } catch {
      setErrorMsg('Could not open browser.');
    }
  };

  const handleSkip = async () => {
    await UpdaterService.skipVersion(updateInfo.latestVersion);
    onSkipped(updateInfo.latestVersion);
    onClose();
  };

  const handleDismiss = () => {
    if (downloading) {
      UpdaterService.cancelDownload();
      setDownloading(false);
    }
    setErrorMsg(null);
    setAwaitingPermission(false);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleDismiss}
      statusBarTranslucent
    >
      <View style={styles.root}>
        <TouchableWithoutFeedback onPress={handleDismiss}>
          <View style={[StyleSheet.absoluteFill, styles.backdrop]} />
        </TouchableWithoutFeedback>

        <View style={styles.panelOuter}>
          <View style={styles.panelLip} />
          <View style={styles.panelCard}>
            {/* Header */}
            <View style={styles.headerRow}>
              <View style={{ flex: 1 }}>
                <View style={styles.badgeRow}>
                  <View style={styles.ledOrange} />
                  <Text style={styles.badgeText}>FIRMWARE UPDATE</Text>
                </View>
                <Text style={styles.title}>NEW RELEASE</Text>
              </View>
              <TactileKey
                onPress={handleDismiss}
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

            {/* Version Diff + Size */}
            <View style={styles.versionTray}>
              <View style={styles.versionCol}>
                <Text style={styles.metaLabel}>INSTALLED → LATEST</Text>
                <Text style={styles.versionValue}>
                  v{updateInfo.currentVersion} → v{updateInfo.latestVersion}
                </Text>
              </View>
              <View style={styles.sizeBadge}>
                <Text style={styles.sizeText}>{formatBytes(updateInfo.assetSizeBytes)}</Text>
              </View>
            </View>

            {/* Changelog */}
            <Text style={styles.sectionLabel}>RELEASE NOTES</Text>
            <ScrollView
              style={styles.notesBox}
              showsVerticalScrollIndicator={false}
            >
              <Text style={styles.notesText}>
                {updateInfo.releaseNotes || 'No release notes provided.'}
              </Text>
            </ScrollView>

            {/* Download Progress */}
            {downloading && (
              <View style={styles.progressWrap}>
                <View style={styles.progressHeader}>
                  <Text style={styles.progressLabel}>DOWNLOADING APK...</Text>
                  <Text style={styles.progressPct}>
                    {progress}% ({formatBytes(downloadedBytes)} / {formatBytes(totalBytes || updateInfo.assetSizeBytes)})
                  </Text>
                </View>
                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${progress}%` }]} />
                </View>
              </View>
            )}

            {/* Permission Resume Notice */}
            {awaitingPermission && !downloading && (
              <View style={styles.noticeBox}>
                <Text style={styles.noticeText}>
                  Allow &quot;Install unknown apps&quot; in Settings — installation will resume automatically when you return.
                </Text>
              </View>
            )}

            {/* Error Banner */}
            {errorMsg && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            )}

            {/* Actions */}
            <View style={styles.actionsStack}>
              <TactileKey
                onPress={handleUpdateNow}
                disabled={downloading}
                faceColor={Colors.safetyOrange}
                lipColor={Colors.borderDark}
                borderColor={Colors.borderDark}
                borderWidth={1.5}
                borderRadius={10}
                lipHeight={3}
                haptic="medium"
                surfaceStyle={styles.primaryBtn}
              >
                <Text style={styles.primaryBtnText}>
                  {downloading ? `DOWNLOADING ${progress}%` : 'UPDATE NOW →'}
                </Text>
              </TactileKey>

              <View style={styles.secondaryRow}>
                <TactileKey
                  style={{ flex: 1 }}
                  onPress={handleDownloadManually}
                  faceColor={Colors.keycap}
                  lipColor={Colors.keycapLip}
                  borderColor={Colors.keycapBorder}
                  borderRadius={8}
                  lipHeight={2}
                  surfaceStyle={styles.secBtn}
                >
                  <Text style={styles.secBtnText}>MANUAL</Text>
                </TactileKey>

                <TactileKey
                  style={{ flex: 1 }}
                  onPress={handleSkip}
                  disabled={downloading}
                  faceColor={Colors.keycap}
                  lipColor={Colors.keycapLip}
                  borderColor={Colors.keycapBorder}
                  borderRadius={8}
                  lipHeight={2}
                  surfaceStyle={styles.secBtn}
                >
                  <Text style={styles.secBtnText}>SKIP v{updateInfo.latestVersion}</Text>
                </TactileKey>

                <TactileKey
                  style={{ flex: 1 }}
                  onPress={handleDismiss}
                  faceColor={Colors.charcoal}
                  lipColor={Colors.charcoalLip}
                  borderColor={Colors.borderDark}
                  borderRadius={8}
                  lipHeight={2}
                  surfaceStyle={styles.secBtn}
                >
                  <Text style={[styles.secBtnText, { color: Colors.textWhite }]}>
                    {downloading ? 'CANCEL' : 'LATER'}
                  </Text>
                </TactileKey>
              </View>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  backdrop: {
    backgroundColor: 'rgba(20, 20, 20, 0.5)',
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
    marginBottom: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 3,
  },
  ledOrange: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.safetyOrange,
  },
  badgeText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9,
    color: Colors.orangeText,
    letterSpacing: 0.7,
  },
  title: {
    fontFamily: Fonts.display,
    fontSize: 16,
    color: Colors.textPrimary,
  },
  closeBtn: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  versionTray: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.tray,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  versionCol: {
    flex: 1,
  },
  metaLabel: {
    fontFamily: Fonts.mono,
    fontSize: 8.5,
    color: Colors.textSecondary,
    letterSpacing: 0.5,
  },
  versionValue: {
    fontFamily: Fonts.sansBold,
    fontSize: 15,
    color: Colors.textPrimary,
    marginTop: 1,
  },
  sizeBadge: {
    backgroundColor: Colors.charcoal,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  sizeText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.safetyOrange,
  },
  sectionLabel: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.textSecondary,
    letterSpacing: 0.7,
    marginBottom: 6,
  },
  notesBox: {
    maxHeight: 160,
    backgroundColor: Colors.keycap,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
    padding: 10,
    marginBottom: 12,
  },
  notesText: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.textPrimary,
    lineHeight: 17,
  },
  progressWrap: {
    marginBottom: 12,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 5,
  },
  progressLabel: {
    fontFamily: Fonts.monoBold,
    fontSize: 8.5,
    color: Colors.textPrimary,
  },
  progressPct: {
    fontFamily: Fonts.mono,
    fontSize: 8.5,
    color: Colors.orangeText,
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.searchWell,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.safetyOrange,
  },
  noticeBox: {
    backgroundColor: Colors.tray,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
    padding: 9,
    marginBottom: 10,
  },
  noticeText: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    color: Colors.textPrimary,
    lineHeight: 13,
  },
  errorBox: {
    backgroundColor: 'rgba(255, 69, 0, 0.12)',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.safetyOrange,
    padding: 9,
    marginBottom: 10,
  },
  errorText: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    color: Colors.orangeText,
    lineHeight: 13,
  },
  actionsStack: {
    gap: 8,
  },
  primaryBtn: {
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontFamily: Fonts.monoBold,
    fontSize: 11,
    color: Colors.borderDark,
    letterSpacing: 0.6,
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: 6,
  },
  secBtn: {
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secBtnText: {
    fontFamily: Fonts.monoBold,
    fontSize: 8.5,
    color: Colors.textPrimary,
    letterSpacing: 0.3,
  },
});
