import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Dialog, Icon, Portal, ProgressBar, Text } from 'react-native-paper';
import {
  downloadAndInstallAppUpdate,
  type AppReleaseInfo,
  type InstalledAppVersion,
} from '../../services/appUpdater';
import { APP_COLORS } from '../../theme/paperTheme';
import { GradientButton } from '../atoms/GradientButton';

interface AppUpdateModalProps {
  visible: boolean;
  release: AppReleaseInfo | null;
  installedVersion: InstalledAppVersion | null;
  onDismiss: () => void;
}

function formatSizeLabel(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const AppUpdateModal: React.FC<AppUpdateModalProps> = ({
  visible,
  release,
  installedVersion,
  onDismiss,
}) => {
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      setDownloading(false);
      setProgress(0);
      setErrorMessage(null);
    }
  }, [visible, release?.id]);

  if (!release) return null;

  const sizeLabel = formatSizeLabel(release.fileSizeBytes);
  const canDismiss = !release.forceUpdate && !downloading;

  const handleUpdatePress = async (): Promise<void> => {
    if (downloading) return;
    setDownloading(true);
    setProgress(0);
    setErrorMessage(null);
    try {
      await downloadAndInstallAppUpdate(release, setProgress);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Unable to download the update. Please try again.',
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Portal>
      <Dialog
        visible={visible}
        dismissable={canDismiss}
        onDismiss={() => {
          if (canDismiss) onDismiss();
        }}
        style={styles.dialog}>
        <Dialog.Content style={styles.content}>
          <View style={styles.headerRow}>
            <View style={styles.iconWrap}>
              <Icon source="cellphone-arrow-down" size={26} color={APP_COLORS.white} />
            </View>
            <View style={styles.titleWrap}>
              <Text style={styles.title}>App Update Available</Text>
              <Text style={styles.versionMeta}>
                {installedVersion ? `v${installedVersion.versionName} → ` : ''}
                v{release.versionName}
                {sizeLabel ? ` • ${sizeLabel}` : ''}
              </Text>
            </View>
          </View>

          <View style={styles.notesBox}>
            <Text style={styles.notesHeading}>What&apos;s New</Text>
            <Text style={styles.notesBody}>
              {release.releaseNotes.trim() ||
                'Performance improvements, bug fixes, and the latest features.'}
            </Text>
          </View>

          {downloading && (
            <View style={styles.progressWrap}>
              <View style={styles.progressLabelRow}>
                <Text style={styles.progressLabel}>Downloading update…</Text>
                <Text style={styles.progressPct}>{progress}%</Text>
              </View>
              <ProgressBar
                progress={progress / 100}
                color={APP_COLORS.accent}
                style={styles.progressBar}
              />
            </View>
          )}

          {errorMessage ? (
            <Text style={styles.errorText}>{errorMessage}</Text>
          ) : null}

          <View style={styles.actions}>
            {!release.forceUpdate && (
              <Button
                mode="outlined"
                disabled={downloading}
                onPress={onDismiss}
                textColor={APP_COLORS.textPrimary}
                style={styles.laterBtn}>
                Later
              </Button>
            )}
            <View style={styles.updateBtnWrap}>
              <GradientButton
                label={downloading ? `DOWNLOADING ${progress}%` : 'UPDATE NOW'}
                loading={downloading}
                disabled={downloading}
                height={44}
                fontSize={14}
                onPress={() => {
                  handleUpdatePress().catch(() => {});
                }}
              />
            </View>
          </View>
        </Dialog.Content>
      </Dialog>
    </Portal>
  );
};

const styles = StyleSheet.create({
  dialog: {
    backgroundColor: APP_COLORS.secondary,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
  },
  content: {
    paddingTop: 18,
    paddingBottom: 18,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  iconWrap: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: APP_COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWrap: {
    flex: 1,
  },
  title: {
    color: APP_COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '800',
  },
  versionMeta: {
    color: '#D97706',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  notesBox: {
    backgroundColor: APP_COLORS.secondaryElevated,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
    padding: 12,
    marginBottom: 14,
  },
  notesHeading: {
    color: APP_COLORS.textPrimary,
    fontSize: 12.5,
    fontWeight: '700',
    marginBottom: 4,
  },
  notesBody: {
    color: APP_COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  progressWrap: {
    marginBottom: 14,
  },
  progressLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  progressLabel: {
    color: APP_COLORS.textPrimary,
    fontSize: 12.5,
    fontWeight: '600',
  },
  progressPct: {
    color: '#D97706',
    fontSize: 12.5,
    fontWeight: '800',
  },
  progressBar: {
    height: 8,
    borderRadius: 4,
    backgroundColor: APP_COLORS.secondaryElevated,
  },
  errorText: {
    color: APP_COLORS.danger,
    fontSize: 12.5,
    fontWeight: '600',
    marginBottom: 12,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  laterBtn: {
    borderColor: APP_COLORS.border,
    borderRadius: 22,
  },
  updateBtnWrap: {
    flex: 1,
  },
});
