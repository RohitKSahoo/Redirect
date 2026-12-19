# Module 5 Audit: Home Screen Widgets & Launcher Pinning

**Scope:** `src/services/nativeBridgeService.ts` (`syncShortcutsToNative`, `pinToHomeScreen`, `isPinShortcutSupported`), `src/components/CardActionsModal.tsx` (Pin to Home Screen), `android/.../RedirectBridgeModule.kt`, `RedirectBentoWidget.kt`, `RedirectSingleWidget.kt`, `widget_bento_grid.xml`, `widget_single.xml`, `widget_bento_info.xml`, `widget_single_info.xml`.

---

## 1. Bugs & Logic Errors

### 5.1 Widget Icons Are Never Updated (Always Show Generic `ic_quick_tile`)
- **Where:** `android/.../RedirectBentoWidget.kt`, `android/.../RedirectSingleWidget.kt`, `widget_bento_grid.xml`, `widget_single.xml`
- **Problem:**
  - Both `RedirectBentoWidget` and `RedirectSingleWidget` update the slot **text** (`views.setTextViewText(...)`) and click `PendingIntent`, but **never update** `widget_slot_0_icon`..`widget_slot_3_icon` or `widget_single_icon`.
  - All widget slots remain stuck on `android:src="@drawable/ic_quick_tile"`. Additionally, `ic_quick_tile` is designed for the Quick Settings shade (typically white), which can have poor contrast on the light widget card (`#0F172A` text).
- **Solution:**
  - Extract the icon-mapping helper from `BaseQuickTileService.getTileIcon` into a shared `TileIconHelper.kt` object, and call `views.setImageViewResource(iconId, resId)` (with appropriate dark tint or colored badge) in both `RedirectBentoWidget` and `RedirectSingleWidget`.

### 5.2 `dataUri` Is Missing from `syncShortcutsToNative` & `pinToHomeScreen`
- **Where:** `src/services/nativeBridgeService.ts` (lines 17–62), `RedirectBridgeModule.kt` (lines 101–148), `RedirectBentoWidget.kt`, `RedirectSingleWidget.kt`
- **Problem:**
  - Neither `syncShortcutsToNative` nor `pinToHomeScreen` serializes `item.intent.dataUri`, and neither widget nor pinned shortcut passes `dataUri` to `RedirectLauncherActivity`.
- **Solution:**
  - Serialize `dataUri: item.intent.dataUri || ''` in `NativeBridge`, forward it in `RedirectBridgeModule.pinShortcutToHomeScreen`, `RedirectBentoWidget`, and `RedirectSingleWidget`, and handle it in `RedirectLauncherActivity`.

### 5.3 `pinShortcutToHomeScreen` Reports Success Prematurely (and Fails Silently on MIUI/HyperOS)
- **Where:** `android/.../RedirectBridgeModule.kt` (lines 136–144), `src/components/CardActionsModal.tsx` (lines 37–51)
- **Problem:**
  - `shortcutManager.requestPinShortcut(pinShortcutInfo, null)` returns `true` when the launcher *accepts* the pin request—before the user confirms the OS dialog. `CardActionsModal` immediately shows `"Added to Home Screen!"` even if the user cancels.
  - On Xiaomi/MIUI/HyperOS devices, the **"Home screen shortcuts"** permission is denied by default; `requestPinShortcut` still returns `true` while MIUI silently blocks the icon from appearing.
- **Solution:**
  - Update the `Alert` copy in `CardActionsModal` to reflect that a system prompt was sent (or use a `PendingIntent` callback for confirmation), and add a short OEM note for Xiaomi/MIUI users to enable *"Home screen shortcuts"* in App Info if the icon doesn't appear.

### 5.4 `RedirectSingleWidget` Shows Slot 1 Even If User Wanted First Pinned Item (Ambiguous Source)
- **Where:** `android/.../RedirectSingleWidget.kt` (lines 34–52)
- **Problem:**
  - `RedirectSingleWidget` silently prioritizes `tile_slot_1` (Quick Settings Tile 1) and only falls back to `pinned_shortcuts_json[0]` if Slot 1 is empty. Users who add the 1×1 widget expecting their top starred shortcut are surprised when it mirrors Notification Tile 1 instead.
- **Solution:**
  - Either explicitly document this in the widget description/UI, or add a dedicated `single_widget_shortcut` preference (configurable from `CardActionsModal`) so the 1×1 widget has its own independent target.

---

## 2. Edge Cases

- **Widget `PendingIntent` collisions with multiple widget instances:** Both `RedirectBentoWidget` (`requestCode = 100 + i`) and `RedirectSingleWidget` (`requestCode = 501`) use fixed `requestCode`s across all widget IDs. Since all instances share the same `SharedPreferences` data, this works today, but if per-widget configuration is added later, `appWidgetId` must be included in `requestCode`.
- **Launcher doesn't support `ShortcutManager` pinning:** `isPinShortcutSupported()` exists in `NativeBridge` (`nativeBridgeService.ts`), but `CardActionsModal` doesn't check it beforehand to disable/hide the button—it only catches the rejection after tapping. That's acceptable, though checking on mount or showing a clearer fallback to "Add Redirect Widget" is smoother.
- **Cold-start widget overwrite:** As noted in Module 1 (1.2), `App.tsx` overwrites `pinned_shortcuts_json` with the default 2 items before `AsyncStorage` loads, causing `RedirectBentoWidget` to flicker on every app launch. Fixing 1.2 resolves this.
