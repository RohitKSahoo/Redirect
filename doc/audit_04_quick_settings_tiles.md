# Module 4 Audit: Quick Settings Notification Shade Tiles

**Scope:** `src/components/QuickTileAssignModal.tsx`, `src/components/SettingsModal.tsx` (Tile Manager section), `src/services/nativeBridgeService.ts` (`setQuickTileSlot`, `getQuickTileSlots`), `RedirectBridgeModule.kt` (`setTileSlot`, `getTileSlots`), `BaseQuickTileService.kt`, `QuickTileService1..3.kt`, `RedirectLauncherActivity.kt`, `AndroidManifest.xml`.

---

## 1. Bugs & Logic Errors

### 4.1 `dataUri` Is Dropped Across JS Bridge → Native → `RedirectLauncherActivity`
- **Where:** `src/services/nativeBridgeService.ts` (`setQuickTileSlot`), `android/.../BaseQuickTileService.kt`, `android/.../RedirectLauncherActivity.kt`
- **Problem:**
  - `SettingItem.intent.dataUri` (e.g., `package:com.example.app`) is not serialized in `NativeBridge.setQuickTileSlot` (nor in `syncShortcutsToNative` / `pinToHomeScreen`).
  - `BaseQuickTileService.onClick()` does not extract `dataUri` from `slotData`, and `RedirectLauncherActivity.launchDeepSetting()` never reads `dataUri` or sets `intent.data = Uri.parse(dataUri)`.
  - Any shortcut relying on `dataUri` will fail or open a generic screen when launched from a Quick Tile.
- **Solution:**
  - Include `dataUri: item.intent.dataUri || ''` in `NativeBridge` payloads, forward it in `BaseQuickTileService` (and widgets/pinned shortcuts), and apply `if (!dataUri.isNullOrBlank()) data = Uri.parse(dataUri)` in `RedirectLauncherActivity`.

### 4.2 Quick Tile Tap on Lock Screen Is Not Handled (`unlockAndRun`)
- **Where:** `android/.../BaseQuickTileService.kt` (`onClick`)
- **Problem:**
  - If the user pulls down Quick Settings on the lock screen and taps a Redirect tile, `onClick()` calls `startActivityAndCollapse(...)` directly without checking `isLocked`. On many Android versions/OEMs, launching Settings from a locked state is silently blocked or leaves the screen behind the keyguard.
- **Solution:**
  - Wrap the activity launch in `if (isLocked) { unlockAndRun { launchTarget() } } else { launchTarget() }`.

### 4.3 `BaseQuickTileService.getTileIcon` Icon Matching Collisions
- **Where:** `android/.../BaseQuickTileService.kt` (lines 127–215)
- **Problem:**
  - The `when` branch for Default Apps (`icon.contains("phone") || icon.contains("cellphone")`) matches `cellphone-arrow-down` (System Update) and any custom icon containing `cellphone`, displaying `ic_tile_phone_cog` instead of an appropriate icon or monogram.
  - Furthermore, there is no cellular/5G icon (`ic_tile_network` / `ic_tile_signal`), so 4G/5G Mobile Network shortcuts fall back to `ic_tile_wifi` or `ic_tile_phone_cog`.
- **Solution:**
  - Match exact icon names (`when (icon)` or specific prefixes) before broad `contains` checks, and add a dedicated cellular/5G drawable (`ic_tile_cellular.xml`) for `NETWORK_OPERATOR_SETTINGS` / `5g` / `4g`.

### 4.4 `QuickTileAssignModal` Has Unreachable Clear Button & Duplicated UI
- **Where:** `src/components/QuickTileAssignModal.tsx` (lines 107–128), `src/components/SettingsModal.tsx`
- **Problem:**
  - In `QuickTileAssignModal.tsx`, the Clear (`close`) button is inside `else` of `targetItem ? ... : ...`. Since `QuickTileAssignModal` is only opened from `CardActionsModal` (where `targetItem` is always non-null), the user **cannot clear** an occupied slot from `QuickTileAssignModal` before assigning, nor unassign a tile there.
  - Meanwhile, `SettingsModal.tsx` duplicates the entire 3-slot Quick Tile UI with its own inline picker.
- **Solution:**
  - Always show a small clear/unassign button on occupied slots in `QuickTileAssignModal` (even when `targetItem` is present), or consolidate Quick Tile management into one shared component.

### 4.5 Manual Drag-to-Add Friction on Android 13+ (API 33+)
- **Where:** `src/components/QuickTileAssignModal.tsx`, `android/.../RedirectBridgeModule.kt`
- **Problem:**
  - Currently, after assigning a slot, the app shows a text instruction telling the user to swipe down, tap the pencil icon, and drag `Redirect Slot 1` into active tiles. On MIUI/ColorOS/OneUI, this is easy to miss or tedious.
- **Solution:**
  - On Android 13+ (API 33+), use `StatusBarManager.requestAddTileService(...)` via a new `RedirectBridgeModule.requestAddTileToShade(slotIndex)` method so users get a native system prompt to add the tile in 1 tap (keeping the manual instructions as fallback for Android 7–12).

### 4.6 `RedirectLauncherActivity` Exported Without Need & `PendingIntent` Reuse
- **Where:** `android/app/src/main/AndroidManifest.xml` (lines 38–42), `BaseQuickTileService.kt` (lines 53–58)
- **Problem:**
  - `RedirectLauncherActivity` has `android:exported="true"`, allowing any third-party app on the device to invoke it with arbitrary `action`/`packageName`/`className` extras. While it only launches activities, exporting it unnecessarily is a minor security hygiene issue (note: launcher shortcuts from `ShortcutManager` *do* require exported=true or an intent-filter, so if pinned shortcuts use it, it must remain exported or validate the caller/extras).
  - More importantly, `PendingIntent.getActivity(this, slotIndex, launchIntent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)` works for Slots 1–3, **but** if `slotData` is malformed JSON, the `catch` block silently falls through to opening Redirect's main app without clearing or warning about the bad slot.

---

## 2. Edge Cases

- **Unconfigured Slot Tap:** Tapping an unassigned `Redirect Slot N` in the notification shade opens `MainActivity`, which lands on Home instead of opening the Quick Tile Manager. Deep-linking into `SettingsModal` or `QuickTileAssignModal` (e.g. via an intent extra `openTileSlot=N`) would make unconfigured tiles immediately actionable.
- **OEM Aggressive Background Restrictions:** On Xiaomi (MIUI/HyperOS), Oppo/Realme (ColorOS), and Vivo (FuntouchOS), `TileService.requestListeningState` may not update a tile's label/icon until the user toggles the shade or reboots. Calling `TileService.requestListeningState` on `onStartListening` + `setTileSlot` is already implemented, and `commit()` is used in `setTileSlot` (good!).
- **Slot Index Validation in `RedirectBridgeModule.setTileSlot`:** `setTileSlot(slotIndex, ...)` does not validate `slotIndex in 1..3`. Passing an invalid slot would write `tile_slot_X` to `SharedPreferences` and silently do nothing for `tileComponent`.
  - *Fix:* Validate `slotIndex in 1..3` and reject with `INVALID_SLOT` otherwise.
