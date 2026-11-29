import React from 'react';
import { AppState } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { PaperProvider, Text } from 'react-native-paper';
import App from '../App';
import { GradientButton } from '../src/components/atoms/GradientButton';
import { AppUpdateModal } from '../src/components/organisms/AppUpdateModal';
import * as appUpdater from '../src/services/appUpdater';
import { royalMatkaTheme } from '../src/theme/paperTheme';

jest.mock('react-native-linear-gradient', () => 'LinearGradient');
jest.mock('react-native-flash-message', () => ({
  __esModule: true,
  default: 'FlashMessage',
  showMessage: jest.fn(),
}));

const SAMPLE_RELEASE: appUpdater.AppReleaseInfo = {
  id: 'rel-2',
  versionCode: 2,
  versionName: '1.1',
  releaseNotes: 'Added instant app updates and faster charts.',
  fileName: 'royal-club-v1.1.apk',
  fileSizeBytes: 15 * 1024 * 1024,
  sha256: 'abc123',
  forceUpdate: false,
  downloadUrl: 'http://localhost:4000/api/app-update/download/rel-2',
  createdAt: '2026-11-27T12:00:00.000Z',
};

describe('In-app APK update flow', () => {
  test('AppUpdateModal downloads and installs APK when Update Now is pressed', async () => {
    const downloadSpy = jest
      .spyOn(appUpdater, 'downloadAndInstallAppUpdate')
      .mockResolvedValue(undefined);
    const onDismiss = jest.fn();

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <PaperProvider theme={royalMatkaTheme}>
          <AppUpdateModal
            visible
            release={SAMPLE_RELEASE}
            installedVersion={{ versionCode: 1, versionName: '1.0' }}
            onDismiss={onDismiss}
          />
        </PaperProvider>,
      );
    });

    const texts = renderer.root
      .findAllByType(Text)
      .map(n => {
        const children = n.props.children;
        return Array.isArray(children) ? children.join('') : children;
      })
      .filter((c): c is string => typeof c === 'string');

    expect(texts).toContain('App Update Available');
    expect(texts.some(t => t.includes('v1.0 → v1.1'))).toBe(true);
    expect(texts).toContain('Added instant app updates and faster charts.');

    const updateBtn = renderer.root
      .findAllByType(GradientButton)
      .find(btn => btn.props.label === 'UPDATE NOW')!;
    await ReactTestRenderer.act(async () => {
      updateBtn.props.onPress();
    });

    expect(downloadSpy).toHaveBeenCalledTimes(1);
    expect(downloadSpy.mock.calls[0][0]).toEqual(SAMPLE_RELEASE);

    downloadSpy.mockRestore();
    ReactTestRenderer.act(() => renderer.unmount());
  });

  test('App checks for update on open and whenever AppState becomes active', async () => {
    const checkSpy = jest
      .spyOn(appUpdater, 'checkForAppUpdate')
      .mockResolvedValue({
        updateAvailable: true,
        installed: { versionCode: 1, versionName: '1.0' },
        release: SAMPLE_RELEASE,
      });

    const listeners: Array<(state: 'active' | 'background') => void> = [];
    const addListenerSpy = jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_type, cb) => {
        listeners.push(cb as (state: 'active' | 'background') => void);
        return { remove: jest.fn() };
      });

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(<App demo />);
    });

    expect(checkSpy).toHaveBeenCalledTimes(1);
    expect(renderer.root.findByType(AppUpdateModal).props.visible).toBe(true);

    // Dismissing on "Later" hides modal, then reopening app re-triggers popup.
    ReactTestRenderer.act(() => {
      renderer.root.findByType(AppUpdateModal).props.onDismiss();
    });
    expect(renderer.root.findByType(AppUpdateModal).props.visible).toBe(false);

    await ReactTestRenderer.act(async () => {
      listeners.forEach(fn => fn('background'));
      listeners.forEach(fn => fn('active'));
    });
    expect(checkSpy).toHaveBeenCalledTimes(2);
    expect(renderer.root.findByType(AppUpdateModal).props.visible).toBe(true);

    addListenerSpy.mockRestore();
    checkSpy.mockRestore();
    await ReactTestRenderer.act(() => renderer.unmount());
  });
});
