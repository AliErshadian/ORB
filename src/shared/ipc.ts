/** Canonical IPC channel names. Keep in sync across main / preload / renderer. */

export const IpcChannels = {
  // Window
  WINDOW_GET_BOUNDS: 'window:get-bounds',
  WINDOW_SET_BOUNDS: 'window:set-bounds',
  WINDOW_SET_SIZE: 'window:set-size',
  WINDOW_MINIMIZE: 'window:minimize',
  WINDOW_HIDE: 'window:hide',
  WINDOW_SHOW: 'window:show',
  WINDOW_CLOSE: 'window:close',
  WINDOW_RESET_POSITION: 'window:reset-position',
  WINDOW_SET_ALWAYS_ON_TOP: 'window:set-always-on-top',
  WINDOW_START_DRAG: 'window:start-drag',
  WINDOW_END_DRAG: 'window:end-drag',

  // Settings
  SETTINGS_GET: 'settings:get',
  SETTINGS_SET: 'settings:set',
  SETTINGS_RESET: 'settings:reset',

  // App
  APP_GET_VERSION: 'app:get-version',
  APP_GET_PLATFORM: 'app:get-platform',
  APP_QUIT: 'app:quit',
  APP_OPEN_PATH: 'app:open-path',
  APP_OPEN_FOLDER: 'app:open-folder',
  APP_SHOW_ITEM_IN_FOLDER: 'app:show-item-in-folder',

  // Files (Phase 3+)
  FILES_DETECT: 'files:detect',
  FILES_ANALYZE: 'files:analyze',

  // Conversion (Phase 5+)
  CONVERSION_START: 'conversion:start',
  CONVERSION_START_BATCH: 'conversion:start-batch',
  CONVERSION_CANCEL: 'conversion:cancel',
  CONVERSION_CANCEL_BATCH: 'conversion:cancel-batch',
  CONVERSION_PAUSE: 'conversion:pause',
  CONVERSION_RESUME: 'conversion:resume',
  CONVERSION_RETRY_FAILED: 'conversion:retry-failed',
  CONVERSION_QUEUE_STATUS: 'conversion:queue-status',
  CONVERSION_PROGRESS: 'conversion:progress',
  CONVERSION_COMPLETE: 'conversion:complete',
  CONVERSION_ERROR: 'conversion:error',
  CONVERSION_QUEUE_UPDATE: 'conversion:queue-update',
  /** Delete an app-produced output file (must match a registered conversion output). */
  CONVERSION_DISCARD_OUTPUT: 'conversion:discard-output',

  // Archive creation (Create ZIP)
  ARCHIVE_RESOLVE_SOURCES: 'archive:resolve-sources',
  ARCHIVE_CREATE_ZIP: 'archive:create-zip',
  ARCHIVE_CANCEL_ZIP: 'archive:cancel-zip',
  DIALOG_PICK_ZIP_SOURCES: 'dialog:pick-zip-sources',

  // History (Phase 8+)
  HISTORY_LIST: 'history:list',
  HISTORY_CLEAR: 'history:clear',
  HISTORY_DELETE: 'history:delete',
  RECENT_LIST: 'recent:list',

  // Tray / system
  TRAY_NOTIFY: 'tray:notify',

  // Dialogs (Phase 9+)
  DIALOG_PICK_DIRECTORY: 'dialog:pick-directory',
  DIALOG_PICK_FILES: 'dialog:pick-files',
  DIALOG_PICK_FOLDER_FILES: 'dialog:pick-folder-files',

  // Quick Convert profiles (Smart Quick Actions)
  QUICK_PROFILE_LIST: 'quick-profile:list',
  WINDOW_GET_WORK_AREA: 'window:get-work-area'
} as const

export type IpcChannel = (typeof IpcChannels)[keyof typeof IpcChannels]

/** Channels that renderer may invoke. */
export const ALLOWED_INVOKE_CHANNELS: ReadonlySet<string> = new Set([
  IpcChannels.WINDOW_GET_BOUNDS,
  IpcChannels.WINDOW_SET_BOUNDS,
  IpcChannels.WINDOW_SET_SIZE,
  IpcChannels.WINDOW_MINIMIZE,
  IpcChannels.WINDOW_HIDE,
  IpcChannels.WINDOW_SHOW,
  IpcChannels.WINDOW_CLOSE,
  IpcChannels.WINDOW_RESET_POSITION,
  IpcChannels.WINDOW_SET_ALWAYS_ON_TOP,
  IpcChannels.WINDOW_START_DRAG,
  IpcChannels.WINDOW_END_DRAG,
  IpcChannels.SETTINGS_GET,
  IpcChannels.SETTINGS_SET,
  IpcChannels.SETTINGS_RESET,
  IpcChannels.APP_GET_VERSION,
  IpcChannels.APP_GET_PLATFORM,
  IpcChannels.APP_QUIT,
  IpcChannels.APP_OPEN_PATH,
  IpcChannels.APP_OPEN_FOLDER,
  IpcChannels.APP_SHOW_ITEM_IN_FOLDER,
  IpcChannels.FILES_DETECT,
  IpcChannels.FILES_ANALYZE,
  IpcChannels.CONVERSION_START,
  IpcChannels.CONVERSION_START_BATCH,
  IpcChannels.CONVERSION_CANCEL,
  IpcChannels.CONVERSION_CANCEL_BATCH,
  IpcChannels.CONVERSION_PAUSE,
  IpcChannels.CONVERSION_RESUME,
  IpcChannels.CONVERSION_RETRY_FAILED,
  IpcChannels.CONVERSION_QUEUE_STATUS,
  IpcChannels.CONVERSION_DISCARD_OUTPUT,
  IpcChannels.ARCHIVE_RESOLVE_SOURCES,
  IpcChannels.ARCHIVE_CREATE_ZIP,
  IpcChannels.ARCHIVE_CANCEL_ZIP,
  IpcChannels.DIALOG_PICK_ZIP_SOURCES,
  IpcChannels.HISTORY_LIST,
  IpcChannels.HISTORY_CLEAR,
  IpcChannels.HISTORY_DELETE,
  IpcChannels.RECENT_LIST,
  IpcChannels.TRAY_NOTIFY,
  IpcChannels.DIALOG_PICK_DIRECTORY,
  IpcChannels.DIALOG_PICK_FILES,
  IpcChannels.DIALOG_PICK_FOLDER_FILES,
  IpcChannels.QUICK_PROFILE_LIST,
  IpcChannels.WINDOW_GET_WORK_AREA
])

/** Channels main may push to renderer. */
export const ALLOWED_PUSH_CHANNELS: ReadonlySet<string> = new Set([
  IpcChannels.CONVERSION_PROGRESS,
  IpcChannels.CONVERSION_COMPLETE,
  IpcChannels.CONVERSION_ERROR,
  IpcChannels.CONVERSION_QUEUE_UPDATE,
  IpcChannels.WINDOW_SHOW,
  IpcChannels.WINDOW_HIDE
])
