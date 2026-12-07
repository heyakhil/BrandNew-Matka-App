import React from 'react';
import { Image, Linking } from 'react-native';
import { ActivityIndicator, Text } from 'react-native-paper';
import ReactTestRenderer from 'react-test-renderer';
import { PromoHeroBanner } from '../src/components/molecules/PromoHeroBanner';
import { notifyError } from '../src/services/flashMessage';
import type { PromoBanner } from '../src/types/banner';

jest.mock('../src/services/flashMessage', () => ({ notifyError: jest.fn() }));

const first: PromoBanner = {
  _id: 'first', title: 'Welcome offer', imageData: 'data:image/png;base64,AAAA',
  active: true, sortOrder: 0, linkUrl: 'https://example.com/offer',
};
const second: PromoBanner = {
  ...first, _id: 'second', title: 'New offer', imageData: 'data:image/png;base64,BBBB',
  sortOrder: 1, linkUrl: '',
};

test('shows uploaded images, rotates published banners and removes hidden banners on refresh', async () => {
  jest.useFakeTimers();
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  try {
    await ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <PromoHeroBanner
          banners={[first, { ...first, _id: 'hidden', active: false }, second]}
          onRatesPress={jest.fn()}
        />,
      );
    });
    expect(renderer.root.findByType(Image).props.source.uri).toBe(first.imageData);
    expect(renderer.root.findAllByProps({ accessibilityLabel: 'Show banner 3: Welcome offer' })).toHaveLength(0);

    await ReactTestRenderer.act(() => jest.advanceTimersByTime(5000));
    expect(renderer.root.findByType(Image).props.source.uri).toBe(second.imageData);

    await ReactTestRenderer.act(() => {
      renderer.root.findByProps({ accessibilityLabel: 'Show banner 1: Welcome offer' }).props.onPress();
    });
    expect(renderer.root.findByType(Image).props.source.uri).toBe(first.imageData);

    await ReactTestRenderer.act(() => {
      renderer.update(<PromoHeroBanner banners={[second]} onRatesPress={jest.fn()} />);
    });
    expect(renderer.root.findByType(Image).props.source.uri).toBe(second.imageData);
    expect(renderer.root.findAllByProps({ accessibilityLabel: 'Show banner 1: New offer' })).toHaveLength(0);
  } finally {
    await ReactTestRenderer.act(() => renderer?.unmount());
    jest.useRealTimers();
  }
});

test('opens banner links, handles failures, and uses rates when no link or image is available', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const onRatesPress = jest.fn();
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  try {
    await ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <PromoHeroBanner banners={[first]} onRatesPress={onRatesPress} />,
      );
    });
    await ReactTestRenderer.act(() => renderer.root.findByProps({ accessibilityLabel: first.title }).props.onPress());
    expect(openURL).toHaveBeenCalledWith(first.linkUrl);

    openURL.mockRejectedValueOnce(new Error('No browser'));
    await ReactTestRenderer.act(() => renderer.root.findByProps({ accessibilityLabel: first.title }).props.onPress());
    expect(notifyError).toHaveBeenCalled();

    await ReactTestRenderer.act(() => renderer.root.findByType(Image).props.onError());
    await ReactTestRenderer.act(() => renderer.root.findByProps({ accessibilityLabel: 'View win rates' }).props.onPress());
    expect(onRatesPress).toHaveBeenCalledTimes(1);

    for (const banners of [[second], [{ ...first, linkUrl: 'custom://offer' }], []]) {
      await ReactTestRenderer.act(() => {
        renderer.update(<PromoHeroBanner banners={banners} onRatesPress={onRatesPress} />);
      });
      await ReactTestRenderer.act(() => renderer.root.findByProps({ accessibilityLabel: banners[0]?.title ?? 'View win rates' }).props.onPress());
    }
    expect(onRatesPress).toHaveBeenCalledTimes(4);
    expect(openURL).toHaveBeenCalledTimes(2);
  } finally {
    await ReactTestRenderer.act(() => renderer?.unmount());
    jest.restoreAllMocks();
  }
});

test('shows loader while dynamic banners are loading instead of flashing fallback banner', async () => {
  const onRatesPress = jest.fn();
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  try {
    await ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <PromoHeroBanner banners={[]} loading onRatesPress={onRatesPress} />,
      );
    });
    expect(renderer.root.findAllByType(ActivityIndicator)).toHaveLength(1);
    expect(
      renderer.root
        .findAllByType(Text)
        .some(node => node.props.children === 'ROYAL CLUB'),
    ).toBe(false);

    await ReactTestRenderer.act(() => {
      renderer.root.findByProps({ accessibilityLabel: 'Loading banner' }).props.onPress();
    });
    expect(onRatesPress).not.toHaveBeenCalled();

    await ReactTestRenderer.act(() => {
      renderer.update(
        <PromoHeroBanner banners={[first]} loading={false} onRatesPress={onRatesPress} />,
      );
    });
    expect(renderer.root.findAllByType(ActivityIndicator)).toHaveLength(0);
    expect(renderer.root.findByType(Image).props.source.uri).toBe(first.imageData);

    await ReactTestRenderer.act(() => {
      renderer.update(
        <PromoHeroBanner banners={[]} loading={false} onRatesPress={onRatesPress} />,
      );
    });
    expect(renderer.root.findAllByType(ActivityIndicator)).toHaveLength(0);
    expect(
      renderer.root
        .findAllByType(Text)
        .some(node => node.props.children === 'ROYAL CLUB'),
    ).toBe(true);
  } finally {
    await ReactTestRenderer.act(() => renderer?.unmount());
  }
});
