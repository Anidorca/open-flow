import { shell, systemPreferences } from 'electron';

export type MediaAccessStatus =
  | 'not-determined'
  | 'granted'
  | 'denied'
  | 'restricted'
  | 'unknown';

export type PermissionKind = 'microphone' | 'accessibility';

export interface PermissionRequestOptions {
  /** Open the matching macOS Privacy & Security pane if access is not granted. */
  openSettingsIfDenied?: boolean;
}

export interface PermissionsStatus {
  platform: NodeJS.Platform;
  microphone: {
    granted: boolean;
    status: MediaAccessStatus;
  };
  accessibility: {
    granted: boolean;
  };
  allGranted: boolean;
}

const PRIVACY_SETTINGS_URLS: Record<PermissionKind, string> = {
  microphone:
    'x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone',
  accessibility:
    'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility',
};

function isMacOS(): boolean {
  return process.platform === 'darwin';
}

function queryAccessibilityTrust(prompt: boolean): boolean {
  if (!isMacOS()) {
    return true;
  }

  if (typeof systemPreferences.isTrustedAccessibilityClient !== 'function') {
    return false;
  }

  try {
    return systemPreferences.isTrustedAccessibilityClient(prompt);
  } catch (error) {
    console.error('[permissions] Failed to check accessibility trust:', error);
    return false;
  }
}

/**
 * Open the macOS System Settings Privacy & Security pane for the given permission.
 */
export async function openPermissionSettings(
  permission: PermissionKind,
): Promise<boolean> {
  if (!isMacOS()) {
    return false;
  }

  const url = PRIVACY_SETTINGS_URLS[permission];
  try {
    await shell.openExternal(url);
    return true;
  } catch (error) {
    console.error(`[permissions] Failed to open ${permission} settings:`, error);
    return false;
  }
}

/**
 * Return the current macOS microphone authorization status.
 * On non-macOS platforms, returns 'granted'.
 */
export function getMicrophonePermissionStatus(): MediaAccessStatus {
  if (!isMacOS()) {
    return 'granted';
  }

  if (typeof systemPreferences.getMediaAccessStatus !== 'function') {
    return 'unknown';
  }

  try {
    return systemPreferences.getMediaAccessStatus('microphone');
  } catch (error) {
    console.error('[permissions] Failed to read microphone access status:', error);
    return 'unknown';
  }
}

/**
 * Check whether microphone permission is currently granted without prompting.
 */
export function checkMicrophonePermission(): boolean {
  return getMicrophonePermissionStatus() === 'granted';
}

/**
 * Request macOS microphone permission if undetermined.
 * When already denied or restricted, macOS will not re-prompt; optionally opens System Settings.
 */
export async function requestMicrophonePermission(
  options: PermissionRequestOptions = {},
): Promise<boolean> {
  if (!isMacOS()) {
    return true;
  }

  const status = getMicrophonePermissionStatus();
  if (status === 'granted') {
    return true;
  }

  if (status === 'denied' || status === 'restricted') {
    if (options.openSettingsIfDenied) {
      await openPermissionSettings('microphone');
    }
    return false;
  }

  if (typeof systemPreferences.askForMediaAccess !== 'function') {
    return false;
  }

  try {
    const granted = await systemPreferences.askForMediaAccess('microphone');
    if (!granted && options.openSettingsIfDenied) {
      await openPermissionSettings('microphone');
    }
    return granted;
  } catch (error) {
    console.error('[permissions] Failed to request microphone access:', error);
    return false;
  }
}

/**
 * Check whether the app is trusted as a macOS Accessibility client without prompting.
 */
export function checkAccessibilityPermission(): boolean {
  return queryAccessibilityTrust(false);
}

/**
 * Check Accessibility trust and prompt the user via macOS system dialog if untrusted.
 */
export function requestAccessibilityPermission(
  options: PermissionRequestOptions = {},
): boolean {
  const granted = queryAccessibilityTrust(true);
  if (!granted && options.openSettingsIfDenied) {
    void openPermissionSettings('accessibility');
  }
  return granted;
}

/**
 * Return the current combined Microphone and Accessibility permission state.
 */
export function getPermissionsStatus(): PermissionsStatus {
  const microphoneStatus = getMicrophonePermissionStatus();
  const microphoneGranted = microphoneStatus === 'granted';
  const accessibilityGranted = checkAccessibilityPermission();

  return {
    platform: process.platform,
    microphone: {
      granted: microphoneGranted,
      status: microphoneStatus,
    },
    accessibility: {
      granted: accessibilityGranted,
    },
    allGranted: microphoneGranted && accessibilityGranted,
  };
}

/**
 * Request both Microphone and Accessibility permissions and return the resulting status.
 */
export async function requestAllPermissions(
  options: PermissionRequestOptions = {},
): Promise<PermissionsStatus> {
  const microphoneGranted = await requestMicrophonePermission({
    openSettingsIfDenied: false,
  });
  const accessibilityGranted = requestAccessibilityPermission({
    openSettingsIfDenied: false,
  });

  if (options.openSettingsIfDenied) {
    if (!microphoneGranted) {
      await openPermissionSettings('microphone');
    } else if (!accessibilityGranted) {
      await openPermissionSettings('accessibility');
    }
  }

  const microphoneStatus: MediaAccessStatus = microphoneGranted
    ? 'granted'
    : getMicrophonePermissionStatus();

  return {
    platform: process.platform,
    microphone: {
      granted: microphoneGranted,
      status: microphoneStatus,
    },
    accessibility: {
      granted: accessibilityGranted,
    },
    allGranted: microphoneGranted && accessibilityGranted,
  };
}
