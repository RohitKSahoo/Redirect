import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors, Fonts } from '../theme/colors';
import { DeviceContext } from '../types';
import { TactileKey } from './TactileKey';

interface HeaderProps {
  deviceContext: DeviceContext;
  onOpenDiagnostics: () => void;
  onOpenAddModal: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  deviceContext,
  onOpenDiagnostics,
  onOpenAddModal,
}) => {
  const osBadgeLabel = deviceContext.brand.toLowerCase().includes('samsung')
    ? `ONE UI ${deviceContext.osVersion}`
    : `API ${deviceContext.apiLevel || deviceContext.osVersion}`;

  return (
    <View style={styles.wrapper}>
      <View style={styles.container}>
        <View style={styles.titleWrapper}>
          <Text style={styles.modelLabel}>MODEL RD-01</Text>
          <Text style={styles.appTitle}>REDIRECT</Text>
        </View>

        <View style={styles.rightRow}>
          <TactileKey
            onPress={onOpenDiagnostics}
            faceColor={Colors.keycap}
            lipColor={Colors.keycapLip}
            borderColor={Colors.keycapBorder}
            borderRadius={8}
            lipHeight={2}
            surfaceStyle={styles.statusBadge}
            accessibilityLabel="Device info and quick tiles"
          >
            <View style={styles.ledDot} />
            <Text style={styles.statusBadgeText} numberOfLines={1}>
              {osBadgeLabel.toUpperCase()}
            </Text>
          </TactileKey>

          <TactileKey
            onPress={onOpenAddModal}
            faceColor={Colors.keycap}
            lipColor={Colors.keycapLip}
            borderColor={Colors.keycapBorder}
            borderRadius={8}
            lipHeight={2}
            surfaceStyle={styles.iconKey}
            accessibilityLabel="Add custom shortcut"
          >
            <MaterialCommunityIcons name="plus" size={17} color={Colors.textPrimary} />
          </TactileKey>
        </View>
      </View>
      <View style={styles.bottomRule} />
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: Colors.canvas,
  },
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
  },
  titleWrapper: {
    flex: 1,
    paddingRight: 8,
  },
  modelLabel: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    letterSpacing: 1.4,
    color: Colors.textSecondary,
    marginBottom: 2,
  },
  appTitle: {
    fontFamily: Fonts.display,
    fontSize: 22,
    color: Colors.textPrimary,
    letterSpacing: 0.4,
  },
  rightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  ledDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.ledGreen,
  },
  statusBadgeText: {
    fontFamily: Fonts.monoBold,
    fontSize: 10,
    color: Colors.textPrimary,
    letterSpacing: 0.4,
  },
  iconKey: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomRule: {
    height: 1,
    backgroundColor: Colors.divider,
  },
});
