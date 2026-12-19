# Module 3 Audit: Custom Shortcut Builder & Screen Inspector

**Scope:** `src/components/AddCustomSettingModal.tsx`, `src/services/screenDetectorService.ts`, `android/app/src/main/java/com/redirect/settings/ScreenDetectorModule.kt`, `ScreenDetectorService.kt`, `android/app/src/main/res/xml/screen_detector_service_config.xml`.

---

## 1. Bugs & Logic Errors

### 3.1 Screen Inspector (`ScreenDetector`) Is Completely Disconnected from UI
- **Where:** `src/services/screenDetectorService.ts`, `src/components/AddCustomSettingModal.tsx`
- **Problem:**
  - `ScreenDetectorService.kt` + `ScreenDetectorModule.kt` + `screenDetectorService.ts` implement a full Accessibility-based Screen Inspector (`isServiceEnabled`, `getLastCapturedScreen`, `clearLastCaptured`, `onScreenCaptured` events).
  - However, `ScreenDetector` is **never imported or called anywhere** in `AddCustomSettingModal.tsx` or any other screen. Users have no UI button to enable/check the Screen Inspector or auto-fill `packageName` / `className` from the last visited Android Settings screen.
- **Solution:**
  - Add a **"Screen Inspector (Auto-Capture)"** section in `AddCustomSettingModal.tsx` (Raw Intent mode):
    1. Show service status (`ScreenDetector.isServiceEnabled()`) with a 1-tap button to open `android.settings.ACCESSIBILITY_SETTINGS` if disabled.
    2. Provide a **"Use Last Captured Screen"** button that calls `ScreenDetector.getLastCapturedScreen()` and populates `customPackage` + `customClass` (and suggests a title from the class name).
    3. Subscribe to `ScreenDetector.subscribe(...)` while the modal is open so newly visited screens appear immediately.

### 3.2 `ScreenDetectorService.isServiceRunning` Only Tracks In-Process Lifecycle
- **Where:** `ScreenDetectorService.kt` (lines 215–226), `ScreenDetectorModule.kt` (line 22)
- **Problem:**
  - `isServiceEnabled()` returns `ScreenDetectorService.isServiceRunning` (a static Kotlin boolean). If the Android system kills/restarts the process or binds/unbinds without `onDestroy`, or if `ScreenDetectorModule` queries it before `onServiceConnected()` fires, it can report `false` even though the user enabled it in Settings.
- **Solution:**
  - In `ScreenDetectorModule.isServiceEnabled`, verify both `ScreenDetectorService.isServiceRunning` **and** `Settings.Secure.getString(contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES)` containing `com.redirect.settings/.ScreenDetectorService` (or `com.redirect.settings/com.redirect.settings.ScreenDetectorService`).

### 3.3 `AddCustomSettingModal` Sets `customCategory` to `'all'` Option in Chips
- **Where:** `src/components/AddCustomSettingModal.tsx` (lines 44–51, 159)
- **Problem:**
  - `CATEGORIES` includes `{ id: 'all', label: 'All' }` for filtering the catalog, and if the same array is reused for selecting `customCategory` in the Raw Intent form, a user could assign `category: 'all'` to a `SettingItem` (which then has no matching accordion in `App.tsx`, though `isCustom` rescues it into `'custom'`).
  - Also, `existingIds` prop in `AddCustomSettingModalProps` is declared in the interface but unused in the component.
- **Solution:**
  - Use a dedicated `ASSIGNABLE_CATEGORIES` list (excluding `'all'`) for the custom shortcut category selector, and use `existingIds` (or `existingActions`) to warn/prevent duplicate custom shortcuts.

### 3.4 `handleTestIntent` Uses `launchSettingsIntent` Instead of Native `ComponentName` Launch
- **Where:** `src/components/AddCustomSettingModal.tsx` (lines 198–217)
- **Problem:**
  - When testing a custom raw intent with `packageName` + `className`, `handleTestIntent` calls `launchSettingsIntent` (`expo-intent-launcher`), which requires a matching `action` and ignores `ComponentName`-only launches, and if it falls back to `android.settings.SETTINGS` it reports `success: true`—making a broken custom intent look like it passed!
- **Solution:**
  - Pass a `noRootFallback` option or use a native `RedirectBridgeModule.launchSettingIntent(...)` method so `handleTestIntent` accurately reports whether the *exact* target screen opened or failed.

### 3.5 `ScreenDetectorService.onScreenCaptured` Captures SystemUI / Launcher Noise
- **Where:** `ScreenDetectorService.kt` (lines 12–27)
- **Problem:**
  - Every `TYPE_WINDOW_STATE_CHANGED` event (including Android SystemUI notification shade, keyboard IME, volume popup, or launcher) overwrites `lastPackageName` and `lastClassName`. By the time the user switches back to Redirect to tap "Use Last Captured Screen", the SystemUI/launcher window has overwritten the Settings sub-page they wanted to capture!
- **Solution:**
  - Filter out common noise packages (`com.android.systemui`, current default launcher, IME packages) or keep a small **ring buffer of the last 5–10 captured `(packageName, className)` screens** (deduplicated) so the user can pick the exact Settings sub-screen they visited.

---

## 2. Edge Cases

- **Custom `id` collision on rapid taps:** `handleQuickAddEntry` uses `custom_${Date.now()}_${random}`, whereas `handleSaveCustom` uses `custom_${Date.now()}` (no random suffix). Double-tapping Save could produce duplicate IDs.
  - *Fix:* Use the same `custom_${Date.now()}_${random}` helper and disable Save while submitting.
- **Selecting `'all'` as `customCategory`:** Prevented by separating filter categories from item categories (see 3.3).
- **Keyboard covering Save button on smaller screens:** `KeyboardAvoidingView` uses `behavior={Platform.OS === 'ios' ? 'padding' : undefined}`, relying on `AndroidManifest.xml` `adjustResize`, which inside a React Native `<Modal statusBarTranslucent>` does **not** resize on many Android versions.
  - *Fix:* Add `paddingBottom` or `KeyboardAvoidingView behavior="height"` on Android inside the Modal.
- **Icon inference for Quick Tile:** `getIconForIntent` maps `title + action` to MaterialCommunityIcons names (e.g., `'cellphone-wireless'`, `'brightness-6'`, `'harddisk'`), some of which are **not** mapped in `BaseQuickTileService.kt`'s `getTileIcon()` `when` block (causing those custom shortcuts to fall back to the generic tile icon when assigned to a Quick Tile — see Module 4 audit).
