import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors, Fonts } from '../theme/colors';
import { SettingItem } from '../types';
import { TactileKey } from './TactileKey';

interface StarredCarouselProps {
  starredItems: SettingItem[];
  onLaunchItem: (item: SettingItem) => void;
  onTogglePin: (id: string) => void;
  onOptionsPress?: (item: SettingItem) => void;
}

function getShortKeycapLabel(title: string): string {
  const clean = title.replace(/\s*\(.*\)/, '').trim();
  const map: Record<string, string> = {
    'Display Over Other Apps': 'Overlay',
    'Install Unknown Apps': 'Sideload',
    'NFC & Contactless Payment': 'NFC Pay',
    'Developer Options': 'Dev Opts',
    'Accessibility Services': 'Access',
    'USB Debugging': 'USB Debug',
    'Wireless Debugging & Network': 'Wireless',
    'Device & App Notifications': 'Notifs',
    'Security & Biometrics': 'Security',
    'Location Services': 'GPS',
    'Ignore Battery Optimization': 'Battery',
    'Manage All Applications': 'All Apps',
    'Default Apps Settings': 'Defaults',
  };
  if (map[clean]) return map[clean];
  return clean.split(' ').slice(0, 2).join(' ');
}

export const StarredCarousel: React.FC<StarredCarouselProps> = ({
  starredItems,
  onLaunchItem,
  onOptionsPress,
}) => {
  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>PINNED KEYCAPS</Text>
        <Text style={styles.bankLabel}>BANK-A</Text>
      </View>

      {starredItems.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            LONG-PRESS ANY ROW BELOW TO PIN KEYCAPS TO BANK-A
          </Text>
        </View>
      ) : starredItems.length <= 3 ? (
        <View style={styles.gridRow}>
          {starredItems.map((item, idx) => (
            <TactileKey
              key={`starred-${item.id}`}
              style={styles.gridKeyCol}
              onPress={() => onLaunchItem(item)}
              onLongPress={() => onOptionsPress?.(item)}
              faceColor={Colors.keycap}
              lipColor={Colors.keycapLip}
              borderColor={Colors.keycapBorder}
              borderRadius={10}
              lipHeight={3}
              surfaceStyle={styles.keycapFace}
              accessibilityLabel={item.title}
            >
              <MaterialCommunityIcons
                name={item.icon as any}
                size={20}
                color={idx === 0 ? Colors.safetyOrange : Colors.textPrimary}
              />
              <Text style={styles.keycapTitle} numberOfLines={1}>
                {getShortKeycapLabel(item.title)}
              </Text>
            </TactileKey>
          ))}
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {starredItems.map((item, idx) => (
            <TactileKey
              key={`starred-${item.id}`}
              style={styles.scrollKeyCol}
              onPress={() => onLaunchItem(item)}
              onLongPress={() => onOptionsPress?.(item)}
              faceColor={Colors.keycap}
              lipColor={Colors.keycapLip}
              borderColor={Colors.keycapBorder}
              borderRadius={10}
              lipHeight={3}
              surfaceStyle={styles.keycapFace}
              accessibilityLabel={item.title}
            >
              <MaterialCommunityIcons
                name={item.icon as any}
                size={20}
                color={idx === 0 ? Colors.safetyOrange : Colors.textPrimary}
              />
              <Text style={styles.keycapTitle} numberOfLines={1}>
                {getShortKeycapLabel(item.title)}
              </Text>
            </TactileKey>
          ))}
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  sectionTitle: {
    fontFamily: Fonts.monoBold,
    fontSize: 10.5,
    color: Colors.textSecondary,
    letterSpacing: 1,
  },
  bankLabel: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    color: Colors.textMuted,
    letterSpacing: 0.6,
  },
  gridRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 8,
  },
  gridKeyCol: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    gap: 8,
  },
  scrollKeyCol: {
    width: 108,
  },
  keycapFace: {
    paddingHorizontal: 12,
    paddingVertical: 11,
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    minHeight: 68,
  },
  keycapTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    color: Colors.textPrimary,
    marginTop: 10,
    letterSpacing: -0.2,
  },
  emptyCard: {
    marginHorizontal: 16,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.keycapBorder,
    backgroundColor: Colors.tray,
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: Fonts.mono,
    fontSize: 9.5,
    color: Colors.textSecondary,
    letterSpacing: 0.4,
    textAlign: 'center',
  },
});
