import { Platform } from 'react-native';
import * as Location from 'expo-location';

export type Position = { lat: number; lng: number; accuracy: number };

/** They refused the permission: only the phone's settings can bring it back. */
export const PERMISSION_OFF = 'Location permission is off. Allow location for Servon in your phone settings.';

const toPosition = (pos: Location.LocationObject): Position => ({
  lat: +pos.coords.latitude.toFixed(7),
  lng: +pos.coords.longitude.toFixed(7),
  accuracy: Math.round(pos.coords.accuracy ?? 0),
});

/** A recent fix the phone already has (no GPS wait), if it is fresh and accurate enough. */
async function recentFix(maxAgeMs: number, maxAccuracyM: number): Promise<Position | null> {
  try {
    const last = await Location.getLastKnownPositionAsync({ maxAge: maxAgeMs, requiredAccuracy: maxAccuracyM });
    return last ? toPosition(last) : null;
  } catch {
    return null;
  }
}

/** Whether Wi-Fi / mobile-network location ("Google Location Accuracy") is on. Null when unknown. */
let networkOn: boolean | null = null;
let askedForNetwork = false;

/**
 * Android only. Many phones (OPPO, Realme, Vivo, Xiaomi...) ship with "Google Location Accuracy"
 * off, so the phone has only GPS, which can take minutes indoors. Show the system's one-tap
 * "Turn on location accuracy" dialog, at most once per app session, so the technician fixes it
 * without going into settings. Declining is fine: we still try GPS.
 */
async function ensureNetworkLocation(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    const status = await Location.getProviderStatusAsync();
    networkOn = status.networkAvailable ?? null;
    if (networkOn !== false || askedForNetwork) return;
    askedForNetwork = true;
    await Location.enableNetworkProviderAsync();
    networkOn = true;
  } catch {
    // Declined or not available: carry on with GPS only.
  }
}

/**
 * The first fix from either source, or null after `timeoutMs`:
 * - a one-shot balanced request: Wi-Fi / mobile network, instant indoors when available;
 * - a high-accuracy watch: GPS, which works even when network location is off or gives nothing
 *   (Android's balanced mode rarely turns on GPS, so it alone can return nothing at all).
 */
function firstFix(timeoutMs: number): Promise<Position | null> {
  return new Promise((resolve) => {
    let done = false;
    let sub: Location.LocationSubscription | null = null;
    const finish = (pos: Position | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      sub?.remove();
      resolve(pos);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);

    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced, mayShowUserSettingsDialog: false }).then(
      (p) => finish(toPosition(p)),
      () => {},
    );
    Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, timeInterval: 1000, distanceInterval: 0, mayShowUserSettingsDialog: false },
      (p) => finish(toPosition(p)),
    ).then(
      (s) => (done ? s.remove() : (sub = s)),
      () => {},
    );
  });
}

/**
 * Current position, asking for "while using the app" permission the first time.
 * Uses the phone's recent fix when it is fresh (instant); otherwise waits up to `timeoutMs` for a
 * new fix from the network or GPS, whichever comes first. Rejects with a message a technician can act on.
 */
export async function getPosition(timeoutMs = 15000, opts: { maxAgeMs?: number; maxAccuracyM?: number } = {}): Promise<Position> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') {
    throw new Error(PERMISSION_OFF);
  }
  if (!(await Location.hasServicesEnabledAsync())) {
    throw new Error('Location (GPS) is switched off. Turn it on from the quick settings and try again.');
  }
  const recent = await recentFix(opts.maxAgeMs ?? 2 * 60_000, opts.maxAccuracyM ?? 150);
  if (recent) return recent;

  await ensureNetworkLocation();
  const fix = await firstFix(timeoutMs);
  if (fix) return fix;

  // No fresh fix in time: fall back to anything from the last 10 minutes.
  const older = await recentFix(10 * 60_000, 2000);
  if (older) return older;
  if (networkOn === false) {
    throw new Error('Couldn’t get your location. Turn on “Google Location Accuracy” in Settings → Location, or step outside for GPS, and try again.');
  }
  throw new Error('Couldn’t get your location. Move to an open area or near a window and try again.');
}

/** Best effort and quick: a position if one is available, otherwise null (never blocks long). */
export async function tryPosition(timeoutMs = 3000): Promise<Position | null> {
  return getPosition(timeoutMs).catch(() => null);
}
