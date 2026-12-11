import { NativeModules, Platform } from 'react-native';
import { onMessage, type RemoteMessage } from '@react-native-firebase/messaging';
import { initPushNotifications } from '../src/services/pushNotification';

describe('foreground push notifications', () => {
  const display = jest.fn().mockResolvedValue(undefined);
  const onAppUpdate = jest.fn();
  let handleMessage: (message: RemoteMessage) => void | Promise<void>;
  const originalPlatform = Platform.OS;

  beforeAll(async () => {
    NativeModules.ForegroundPushNotification = { display };
    await initPushNotifications(null, onAppUpdate);
    handleMessage = jest.mocked(onMessage).mock.calls[0][1];
  });

  beforeEach(() => {
    display.mockClear();
    onAppUpdate.mockClear();
  });

  afterAll(() => {
    Platform.OS = originalPlatform;
    delete NativeModules.ForegroundPushNotification;
  });

  test('displays the message using the Android system notification', () => {
    Platform.OS = 'android';
    handleMessage({ notification: { title: 'Result', body: '123-6' } });

    expect(display).toHaveBeenCalledWith('Result', '123-6');
  });

  test('handles update data without creating a notification for data-only messages', () => {
    Platform.OS = 'android';
    handleMessage({ data: { type: 'app_update' } });

    expect(onAppUpdate).toHaveBeenCalledTimes(1);
    expect(display).not.toHaveBeenCalled();
  });

  test('leaves iOS foreground presentation to the system', () => {
    Platform.OS = 'ios';
    handleMessage({ notification: { title: 'Result', body: '123-6' } });

    expect(display).not.toHaveBeenCalled();
  });

  test('reports native display errors', async () => {
    Platform.OS = 'android';
    const error = new Error('Notifications unavailable');
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    display.mockRejectedValueOnce(error);
    handleMessage({ notification: { title: 'Result' } });
    await Promise.resolve();

    expect(warn).toHaveBeenCalledWith('[Push] Foreground message display error:', error);
    warn.mockRestore();
  });
});
