import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';
import { NoticeScreen } from '../src/screens/SidebarScreens/NoticeScreen';
import * as api from '../src/services/api';

jest.mock('react-native-flash-message', () => ({
  __esModule: true,
  default: 'FlashMessage',
  showMessage: jest.fn(),
}));

describe('NoticeScreen dynamic notice board', () => {
  test('renders custom rich HTML notice board from settings without notification cards', async () => {
    const fetchSettingsSpy = jest.spyOn(api, 'fetchAppSettings').mockResolvedValue({
      noticeBoardHtml:
        '<h3 style="text-align: center">Withdraw Information</h3><p>Rule 1<br>Rule 2</p><h2><strong>BID LIMIT 👇</strong></h2>',
    });

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(<NoticeScreen />);
    });

    const texts = renderer.root
      .findAllByType(Text)
      .map(node => {
        const children = node.props.children;
        return Array.isArray(children) ? children.join('') : children;
      })
      .filter((item): item is string => typeof item === 'string');

    expect(texts.some(t => t.includes('Withdraw Information'))).toBe(true);
    expect(texts.some(t => t.includes('BID LIMIT 👇'))).toBe(true);

    await ReactTestRenderer.act(() => renderer.unmount());
    fetchSettingsSpy.mockRestore();
  });
});
