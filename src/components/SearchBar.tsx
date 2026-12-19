import React from 'react';
import { View, TextInput, StyleSheet, TouchableOpacity } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors, Fonts } from '../theme/colors';

interface SearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  onClear: () => void;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  value,
  onChangeText,
  onClear,
}) => {
  return (
    <View style={styles.container}>
      <View style={styles.inputWell}>
        <MaterialCommunityIcons name="magnify" size={18} color={Colors.textSecondary} />
        <TextInput
          style={styles.input}
          placeholder="Query 'usb', 'gpay', 'sideload'..."
          placeholderTextColor={Colors.textMuted}
          value={value}
          onChangeText={onChangeText}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {value.length > 0 && (
          <TouchableOpacity onPress={onClear} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <MaterialCommunityIcons name="close-circle" size={16} color={Colors.textSecondary} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  inputWell: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.searchWell,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    borderWidth: 1,
    borderColor: Colors.keycapBorder,
  },
  input: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 13.5,
    color: Colors.textPrimary,
    marginLeft: 8,
    paddingVertical: 0,
  },
});
