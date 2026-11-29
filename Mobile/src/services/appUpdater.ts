import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import { resolveApiUrl } from './apiConfig';

export interface InstalledAppVersion {
  versionCode: number;
  versionName: string;
}

export interface AppReleaseInfo {
  id: string;
  versionCode: number;
  versionName: string;
  releaseNotes: string;
  fileName: string;
  fileSizeBytes: number;
  sha256: string;
  forceUpdate: boolean;
  downloadUrl: string;
  createdAt: string;
}

export interface AppUpdateCheckResult {
  updateAvailable: boolean;
  installed: InstalledAppVersion;
  release: AppReleaseInfo | null;
}

interface NativeAppUpdaterModule {
  getVersionInfo(): Promise<InstalledAppVersion>;
  downloadAndInstallApk(
    downloadUrl: string,
    fileName: string,
    expectedSha256: string,
  ): Promise<void>;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

interface LatestReleaseResponse {
  available: boolean;
  id?: string;
  versionCode?: number;
  versionName?: string;
  releaseNotes?: string;
  fileName?: string;
  fileSizeBytes?: number;
  sha256?: string;
  forceUpdate?: boolean;
  downloadUrl?: string;
  createdAt?: string;
}

const DEFAULT_INSTALLED_VERSION: InstalledAppVersion = {
  versionCode: 1,
  versionName: '1.0',
};

function getNativeUpdater(): NativeAppUpdaterModule | null {
  if (Platform.OS !== 'android') return null;
  const mod = NativeModules.AppUpdater as NativeAppUpdaterModule | undefined;
  return mod ?? null;
}

export function resolveReleaseDownloadUrl(downloadPathOrUrl: string): string {
  if (/^https?:\/\//i.test(downloadPathOrUrl)) {
    return downloadPathOrUrl;
  }
  const apiUrl = resolveApiUrl();
  const origin = apiUrl.replace(/\/api\/?$/, '');
  const normalizedPath = downloadPathOrUrl.startsWith('/')
    ? downloadPathOrUrl
    : `/${downloadPathOrUrl}`;
  return `${origin}${normalizedPath}`;
}

export async function getInstalledAppVersion(): Promise<InstalledAppVersion> {
  try {
    const updater = getNativeUpdater();
    if (!updater) return DEFAULT_INSTALLED_VERSION;
    return await updater.getVersionInfo();
  } catch {
    return DEFAULT_INSTALLED_VERSION;
  }
}

export async function checkForAppUpdate(): Promise<AppUpdateCheckResult> {
  const installed = await getInstalledAppVersion();
  try {
    const response = await fetch(`${resolveApiUrl()}/app-update/latest`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      return { updateAvailable: false, installed, release: null };
    }
    const body = (await response.json()) as LatestReleaseResponse;
    if (
      !body.available ||
      typeof body.versionCode !== 'number' ||
      !body.versionName ||
      !body.downloadUrl ||
      !body.id
    ) {
      return { updateAvailable: false, installed, release: null };
    }
    if (body.versionCode <= installed.versionCode) {
      return { updateAvailable: false, installed, release: null };
    }
    return {
      updateAvailable: true,
      installed,
      release: {
        id: body.id,
        versionCode: body.versionCode,
        versionName: body.versionName,
        releaseNotes: body.releaseNotes ?? '',
        fileName: body.fileName ?? `royal-club-v${body.versionName}.apk`,
        fileSizeBytes: body.fileSizeBytes ?? 0,
        sha256: body.sha256 ?? '',
        forceUpdate: Boolean(body.forceUpdate),
        downloadUrl: resolveReleaseDownloadUrl(body.downloadUrl),
        createdAt: body.createdAt ?? '',
      },
    };
  } catch {
    return { updateAvailable: false, installed, release: null };
  }
}

export async function downloadAndInstallAppUpdate(
  release: AppReleaseInfo,
  onProgress?: (percent: number) => void,
): Promise<void> {
  const updater = getNativeUpdater();
  if (!updater) {
    throw new Error('In-app APK installation is supported on Android devices only.');
  }
  const emitter = new NativeEventEmitter(updater);
  const subscription = emitter.addListener(
    'AppUpdateProgress',
    (event: { progress?: number }) => {
      if (typeof event?.progress === 'number' && onProgress) {
        onProgress(Math.max(0, Math.min(100, event.progress)));
      }
    },
  );
  try {
    await updater.downloadAndInstallApk(
      release.downloadUrl,
      release.fileName,
      release.sha256,
    );
  } catch (error) {
    throw error;
  } finally {
    subscription.remove();
  }
}
