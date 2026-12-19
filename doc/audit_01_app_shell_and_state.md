# Module 1 Audit: App Shell, Navigation, State & Legacy Cleanup

**Scope:** `App.tsx`, `src/types/index.ts`, `src/theme/colors.ts`, `src/components/Header.tsx`, `SearchBar.tsx`, `FilterDropdown.tsx`, `StarredCarousel.tsx`, `CollapsibleCategorySection.tsx`, `SettingActionCard.tsx`, `CardActionsModal.tsx`, `SettingsModal.tsx`, plus orphaned components in `src/components/`.

---

## 1. Bugs & Logic Errors

### 1.1 Settings with `category: 'banking'` and `isBankingCritical: false` Vanish Completely
- **Where:** `App.tsx` (`filteredSettings` & `groupedCategories`), `src/data/presetLibrary.ts` (e.g. *NFC & Contactless Payment*)
- **Problem:**
  - In `groupedCategories`, the `banking` group filters `!item.isCustom && item.isBankingCritical`.
  - Every other group filters `!item.isCustom && !item.isBankingCritical && item.category === cat.key`.
  - Because `CATEGORY_CONFIG` has no non-critical `banking` bucket, any item with `category: 'banking'` and `isBankingCritical: false` is **excluded from all groups** and never rendered on the Home screen.
  - Similarly, `filteredSettings` checks `if (selectedCategory === 'banking' && !item.isBankingCritical) return false;`, hiding non-critical `banking` items when the Banking filter is selected.
- **Solution:**
  - Decouple category membership from `isBankingCritical`: in `groupedCategories`, group `banking` by `item.category === 'banking' || item.isBankingCritical` (and exclude `isBankingCritical` from other groups only if `item.category !== 'banking'`), and align `filteredSettings` to match (`item.category === 'banking' || item.isBankingCritical`).

### 1.2 Premature Native Widget Sync on Cold Start (Race Condition)
- **Where:** `App.tsx` (`pinnedIds` initial state + `useEffect` calling `NativeBridge.syncShortcutsToNative`)
- **Problem:**
  - `pinnedIds` is initialized to `['dev_options', 'accessibility_settings']` before `StorageService.getPreferences()` finishes loading from `AsyncStorage`.
  - The `useEffect` watching `[pinnedIds, allAvailableSettings]` fires immediately on mount with the default 2 items and overwrites `RedirectSettingsPrefs.pinned_shortcuts_json` + triggers home screen widget redraws before the user's real pinned list is loaded.
- **Solution:**
  - Add a `hasLoadedStorage` boolean state (initially `false`), set it to `true` only after both `getPreferences()` and `getCustomSettings()` resolve, and guard the `NativeBridge.syncShortcutsToNative` `useEffect` with `if (!hasLoadedStorage) return;`.

### 1.3 `SettingActionCard` Direct Toggle State & `secure` Table Gaps
- **Where:** `src/components/SettingActionCard.tsx`, `src/components/CardActionsModal.tsx`
- **Problem:**
  1. **Stale toggle state:** `SettingActionCard` reads `NativeBridge.getGlobalSetting` only on mount. If the user toggles the setting via `CardActionsModal` or changes it in Android System Settings and returns to Redirect, the card switch stays out of sync.
  2. **`secure` table ignored:** `SettingItem.directToggleTable` allows `'global' | 'secure'`, but both `SettingActionCard` and `CardActionsModal` only implement `if (table === 'global')` and silently do nothing for `'secure'`.
  3. **Cannot star/unstar from card:** When `item.directToggleKey` is set, `SettingActionCard` renders the toggle switch *instead of* the star button, forcing users into the 3-dot menu just to pin/unpin.
  4. **Unused `onDelete` prop:** `App.tsx` passes `onDelete` to `SettingActionCard`, but `SettingActionCard` never destructures or renders it.
- **Solution:**
  - Subscribe to `AppState` (`'active'`) in `App.tsx` or a shared hook to refresh direct toggle states when returning to the app, and pass a `refreshTick` or lifted toggle state down so `CardActionsModal` and `SettingActionCard` stay in sync.
  - Implement the `table === 'secure'` branch using `NativeBridge.getSecureSetting` / `setSecureSetting` (or remove `'secure'` if not used).
  - Keep the star button visible alongside the toggle or clearly document that `CardActionsModal` handles pinning for toggleable cards.
  - Remove the dead `onDelete` prop from `SettingActionCard` (deletion already lives in `CardActionsModal`).

### 1.4 Android Hardware Back Button Exits App from `StealthShieldScreen`
- **Where:** `App.tsx` (`currentScreen === 'shield'`)
- **Problem:**
  - Navigation between `'home'` and `'shield'` is a local `useState`, with no `BackHandler` listener. Pressing Android's hardware/gesture back button while on `StealthShieldScreen` closes the app instead of returning to Home.
- **Solution:**
  - Register a `BackHandler.addEventListener('hardwareBackPress', ...)` in `App.tsx` when `currentScreen === 'shield'` that calls `setCurrentScreen('home')` and returns `true`.
  - *(Note: Per current product direction, Stealth Shield will be marked as "Coming Soon" until resumed.)*

### 1.5 `SearchBar` Filter Dropdown Anchor Drifts Based on Tap Coordinates
- **Where:** `src/components/SearchBar.tsx`, `src/components/FilterDropdown.tsx`
- **Problem:**
  - `SearchBar` calculates `anchorPosition` from `e.nativeEvent.pageX / pageY` (`pageY - 24`), which varies depending on where inside the 48×48 button the user taps, causing `FilterDropdown` to shift up/down inconsistently.
- **Solution:**
  - Use a `ref` on the filter `TouchableOpacity` and call `ref.current?.measureInWindow((x, y, width, height) => ...)` so the dropdown always anchors cleanly below the button edge.

### 1.6 `StarredCarousel` & `SettingActionCard` Nested `TouchableOpacity` / Hit-Target Issues
- **Where:** `src/components/StarredCarousel.tsx`, `src/components/SettingActionCard.tsx`
- **Problem:**
  - On Android, tapping the unstar/toggle/options `TouchableOpacity` nested inside the card's outer `TouchableOpacity` can occasionally trigger ripple/press feedback on the parent or feel unresponsive if `hitSlop` overlaps the card edge.
  - Also, `App.tsx` stores `pinnedIds` in `StorageService`, and `pinnedIds` order in `starredSettings` follows `allAvailableSettings` order rather than the order the user pinned them.
- **Solution:**
  - Ensure nested action buttons call `e.stopPropagation()` where needed, and optionally derive `starredSettings` by mapping `pinnedIds` to items (`pinnedIds.map(...).filter(Boolean)`) if user-defined pin order is desired.

---

## 2. Edge Cases

- **Deleted custom setting remains in `pinnedIds`:** In `App.tsx` (`handleDeleteCustomItem`), `if (pinnedIds.includes(item.id)) handleTogglePin(item.id)` runs asynchronously without `await`, and if the user had pinned it to a Quick Tile or Home Widget, `tile_slot_1..3` in Android `SharedPreferences` still holds the deleted shortcut JSON.
  - *Fix:* Clean up `pinnedIds` and check/clear any matching `QuickTile` slots when deleting a custom setting.
- **Unpinning all items:** `StarredCarousel` handles `starredItems.length === 0` gracefully with an empty state, and `NativeBridge.syncShortcutsToNative([])` clears `pinned_shortcuts_json` (good, though widgets should also render a clean empty state — see Module 5 audit).
- **Keyboard covering search/modals on small screens:** `ScrollView` in `App.tsx` lacks `keyboardShouldPersistTaps="handled"`, so tapping a card while the search keyboard is open dismisses the keyboard instead of launching the setting.
  - *Fix:* Add `keyboardShouldPersistTaps="handled"` to the main `ScrollView`.
- **Safe area / StatusBar on Android 15 (Edge-to-Edge):** `topInset` uses `(RNStatusBar.currentHeight || 28) + 12`, and `bottom` padding is hardcoded to `40`. On devices with gesture navigation or tall cutouts, `react-native-safe-area-context` (or `NavigationBar` inset) is more reliable than hardcoded numbers.

---

## 3. Dead / Orphaned Code & Cleanup

The following 6 files in `src/components/` are **not imported anywhere** in `App.tsx` or `src/` (leftovers from earlier UI iterations):
1. `src/components/BankingPrepCard.tsx`
2. `src/components/CategoryPills.tsx`
3. `src/components/CloakingModal.tsx`
4. `src/components/DiagnosticsModal.tsx`
5. `src/components/FilterModal.tsx`
6. `src/components/PinnedShortcuts.tsx`

- **Solution:** Delete these 6 unused files (or move to an archive branch) once confirmed they are no longer needed, keeping the codebase lean and avoiding confusion during debugging. Also remove unused `deviceContext` prop from `Header.tsx` if it won't be displayed there.
