import React, { useEffect, useMemo, useState } from 'react';
import { Image, Linking, Pressable, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Icon, Text } from 'react-native-paper';
import { notifyError } from '../../services/flashMessage';
import { APP_COLORS } from '../../theme/paperTheme';
import type { PromoBanner } from '../../types/banner';

interface PromoHeroBannerProps {
  banners?: readonly PromoBanner[];
  loading?: boolean;
  onRatesPress: () => void;
}

const EMPTY_BANNERS: readonly PromoBanner[] = [];

export const PromoHeroBanner: React.FC<PromoHeroBannerProps> = ({
  banners = EMPTY_BANNERS,
  loading = false,
  onRatesPress,
}) => {
  const publishedBanners = useMemo(
    () => banners.filter(banner => banner.active),
    [banners],
  );
  const [index, setIndex] = useState(0);
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const banner = publishedBanners[index] ?? publishedBanners[0];
  const showImage = banner && banner.imageData !== failedImage;
  const showLoader = loading && publishedBanners.length === 0;

  useEffect(() => {
    setIndex(0);
    setFailedImage(null);
  }, [banners]);

  useEffect(() => {
    if (publishedBanners.length < 2) return;
    const timer = setInterval(() => {
      setIndex(current => (current + 1) % publishedBanners.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [publishedBanners]);

  const openBanner = async (): Promise<void> => {
    if (showLoader) return;
    const url = banner?.linkUrl?.trim();
    if (!showImage || !url || !/^https?:\/\//i.test(url)) {
      onRatesPress();
      return;
    }
    try {
      await Linking.openURL(url);
    } catch {
      notifyError('Unable to open the banner link. Please try again.');
    }
  };

  return (
    <View>
      <Pressable
        accessibilityRole={showLoader ? 'progressbar' : 'button'}
        accessibilityLabel={
          showLoader
            ? 'Loading banner'
            : showImage
            ? banner.title
            : 'View win rates'
        }
        disabled={showLoader}
        onPress={() => void openBanner()}
        style={showImage ? styles.imageBanner : styles.banner}>
        {showLoader ? (
          <ActivityIndicator size="small" color={APP_COLORS.accent} />
        ) : showImage ? (
          <Image
            source={{ uri: banner.imageData }}
            resizeMode="contain"
            style={styles.image}
            onError={() => setFailedImage(banner.imageData)}
          />
        ) : (
          <>
            <Icon source="star-four-points" size={27} color={APP_COLORS.accent} />
            <View style={styles.copy}>
              <Text style={styles.headline}>ROYAL CLUB</Text>
              <Text style={styles.subtitle}>— Welcome to Matka —</Text>
            </View>
            <Icon source="star-four-points" size={27} color={APP_COLORS.accent} />
          </>
        )}
      </Pressable>
      {publishedBanners.length > 1 && (
        <View style={styles.pagination}>
          {publishedBanners.map((item, position) => (
            <Pressable
              key={item._id}
              accessibilityRole="button"
              accessibilityLabel={`Show banner ${position + 1}: ${item.title}`}
              accessibilityState={{ selected: item._id === banner?._id }}
              onPress={() => setIndex(position)}
              style={styles.pageButton}>
              <View style={[styles.dot, item._id === banner?._id && styles.selectedDot]} />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    height: 78,
    backgroundColor: '#FFD495',
  },
  imageBanner: { backgroundColor: '#FFD495' },
  image: { width: '100%', aspectRatio: 3 },
  pagination: { flexDirection: 'row', justifyContent: 'center' },
  pageButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#D6B586' },
  selectedDot: { backgroundColor: APP_COLORS.accent },
  copy: { alignItems: 'center' },
  headline: {
    color: '#9D4E00',
    fontSize: 24,
    lineHeight: 28,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  subtitle: { color: '#A85B05', fontSize: 14, fontWeight: '700', fontStyle: 'italic' },
});
