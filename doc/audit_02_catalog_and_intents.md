# Module 2 Audit: Settings Catalog, Presets & Intent Launching

**Scope:** `src/data/settingsRegistry.ts`, `src/data/presetLibrary.ts`, `src/data/intentDictionary.ts`, `src/services/intentService.ts`, `src/components/IntentErrorModal.tsx`, `src/services/storageService.ts`, `src/services/deviceService.ts`.

---

## 1. Bugs & Logic Errors

### 2.1 `IntentErrorModal` Is Effectively Unreachable
- **Where:** `src/services/intentService.ts` (lines 43–50), `App.tsx` (lines 108–115)
- **Problem:**
  - When both the primary action and `fallbackActions` fail, `launchSettingsIntent` falls back to `android.settings.SETTINGS` and returns `{ success: true, actionUsed: 'android.settings.SETTINGS', error: '...' }`.
  - `App.tsx` only opens `IntentErrorModal` when `if (!result.success)`. Since `android.settings.SETTINGS` almost always succeeds on Android, `IntentErrorModal` is **never displayed**—users are silently dropped onto the root Settings page without knowing why their target screen (e.g., 5G/4G or OEM-specific menu) didn't open.
- **Solution:**
  - Return `success: false` (or a `usedRootFallback: true` flag) when only `android.settings.SETTINGS` succeeded, and let `IntentErrorModal` inform the user + offer the "Open Main Settings" button (which `IntentErrorModal` already has!).

### 2.2 `IntentLauncher.startActivityAsync` vs. Custom OEM `packageName` + `className`
- **Where:** `src/services/intentService.ts` (`launchSettingsIntent`)
- **Problem:**
  - Custom shortcuts captured by the Screen Inspector store `action: 'android.intent.action.MAIN'` alongside `packageName` and `className` (or an empty/generic action).
  - `expo-intent-launcher` passes `action` + `extra` params; if the target OEM Activity does not declare an `<intent-filter>` for `android.intent.action.MAIN` (many deep Android Settings sub-activities are unexported or require `ComponentName` with no action / `ACTION_VIEW`), `startActivityAsync` throws `ActivityNotFoundException` or `SecurityException`.
  - Furthermore, `fallbackActions` in `intentService.ts` omits `data: config.dataUri`.
- **Solution:**
  - Route custom component launches (`packageName` + `className`) through `RedirectBridgeModule` / `RedirectLauncherActivity` (or a dedicated native `launchIntent` method in `RedirectBridgeModule.kt`) so Android `Intent` construction uses `ComponentName(pkg, cls)` cleanly and surfaces `SecurityException` vs `ActivityNotFoundException` accurately.

### 2.3 Fragile / Missing Fallbacks on Key Android Intents
- **Where:** `src/data/settingsRegistry.ts`, `src/data/presetLibrary.ts`, `src/data/intentDictionary.ts`
- **Problem:**
  - `usb_debugging` and `wireless_debugging` have no `fallbackActions` (`settingsRegistry.ts`).
  - `overlay_permission` (`android.settings.action.MANAGE_OVERLAY_PERMISSION`) and `unknown_sources` (`android.settings.MANAGE_UNKNOWN_APP_SOURCES`) often require a `package:` `dataUri` or open the app list; on some OEMs (MIUI/ColorOS) they throw without `fallbackActions`.
  - `android.settings.NETWORK_OPERATOR_SETTINGS` (5G/4G Mobile Network in `intentDictionary.ts`) behaves inconsistently across OEMs (Pixel opens carrier selection, Xiaomi/OnePlus may open SIM settings or fail). It has no `fallbackActions` (e.g., `android.settings.DATA_ROAMING_SETTINGS` or `android.settings.WIRELESS_SETTINGS`).
  - `android.settings.SYSTEM_UPDATE_SETTINGS` and `android.settings.ZEN_MODE_SETTINGS` fail on several OEM skins without fallbacks.
  - `Private DNS Provider` in `presetLibrary.ts` points to `android.settings.WIRELESS_SETTINGS` (general wireless menu) rather than `android.settings.NETWORK_OPERATOR_SETTINGS` / `android.settings.WIFI_SETTINGS`.
- **Solution:**
  - Add `fallbackActions` to every entry in `SETTINGS_REGISTRY`, `PRESET_LIBRARY`, and `INTENT_DICTIONARY` (especially `NETWORK_OPERATOR_SETTINGS` → `['android.settings.WIRELESS_SETTINGS', 'android.settings.SETTINGS']`).
  - Add a **Test / Verify on Device** button when creating custom shortcuts so users know immediately if an OEM blocks a deep activity (`SecurityException` because `exported="false"`).

### 2.4 `StorageService` Error Fallbacks Wipe State & Race Conditions
- **Where:** `src/services/storageService.ts`
- **Problem:**
  1. `togglePin`, `addCustomSetting`, and `deleteCustomSetting` return `[]` inside their `catch` blocks. If `AsyncStorage` throws a transient read/write error, `App.tsx` sets `pinnedIds` or `customSettings` to `[]`, wiping the UI state.
  2. `recordUsage` and `togglePin` both do `getPreferences()` → `savePreferences()`. Calling them back-to-back (e.g. launching and pinning quickly) can overwrite the other's update.
  3. `STORAGE_KEYS.PINNED_IDS` and `STORAGE_KEYS.USAGE_COUNTS` are dead constants; `@redirect_custom_settings` is hardcoded inline.
- **Solution:**
  - On `catch`, rethrow or return the previous value rather than `[]`.
  - Serialize preference writes with a simple promise queue/mutex in `StorageService`, and move `@redirect_custom_settings` into `STORAGE_KEYS` while removing unused keys.

### 2.5 `deviceService.ts` OEM Detection Is Unused
- **Where:** `src/services/deviceService.ts`
- **Problem:**
  - `isSupportedOem` is computed at startup and passed into `Header` and `SettingsModal`, but never used to select OEM-specific intent fallbacks (e.g., Xiaomi `com.miui.securitycenter`, Samsung `com.samsung.android.settings`).
- **Solution:**
  - Either use `deviceContext.brand` to prioritize OEM-specific fallback intents in `intentService.ts`, or simplify `DeviceContext` to only what `SettingsModal` displays.

---

## 2. Edge Cases

- **Unexported OEM Activities (`SecurityException`):** Using Screen Inspector to capture an internal Settings sub-page (like 5G/4G Preferred Network Type on Samsung/Xiaomi) may capture an activity with `android:exported="false"`. Launching it from Redirect without root/Shizuku throws `SecurityException`.
  - *Fix:* Catch `SecurityException` specifically in native/JS launcher and show a clear message ("This OEM screen is private/unexported; try the parent Settings action instead") rather than a generic error.
- **Duplicate `keywords` / `searchIntentDictionary` 2-char minimum:** `searchIntentDictionary` returns `[]` for 1-character queries (e.g. `"5"`), and `.slice(0, 5)` caps results at 5 without ranking exact title matches above keyword matches.
  - *Fix:* Sort matches by title prefix/exact match first before slicing.
- **2-in-1 / Multi-SIM 5G/4G screens:** On dual-SIM phones, `NETWORK_OPERATOR_SETTINGS` may ask which SIM or jump to SIM 1 only. Documenting `android.settings.WIRELESS_SETTINGS` / `android.provider.Settings.ACTION_DATA_ROAMING_SETTINGS` as fallbacks ensures the user always lands near the 5G/4G toggle.
