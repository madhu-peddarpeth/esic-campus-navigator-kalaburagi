import { useCallback, useEffect, useRef, useState } from 'react';

export interface GpsPosition {
  lat: number;
  lng: number;
  accuracy: number;
  heading: number | null;
  speed: number | null;
  timestamp: number;
  mode: 'high-accuracy' | 'network';
}

export type GpsStatus = 'idle' | 'locating' | 'active' | 'denied' | 'unavailable' | 'error';

export function useLiveGps(autoStart = true) {
  const [position, setPosition] = useState<GpsPosition | null>(null);
  const [status, setStatus] = useState<GpsStatus>(autoStart ? 'locating' : 'idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [mode, setMode] = useState<'high-accuracy' | 'network'>('high-accuracy');

  const watchIdRef = useRef<number | null>(null);
  const positionRef = useRef<GpsPosition | null>(null);
  const triedFallbackRef = useRef(false);
  const mountedRef = useRef(true);

  const clearWatch = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const applyReading = useCallback((pos: GeolocationPosition, readingMode: 'high-accuracy' | 'network') => {
    if (!mountedRef.current) return;
    const accuracy = Math.max(1, Math.round(pos.coords.accuracy || 0));
    const prev = positionRef.current;

    // Avoid jumping backward from a fresh precise GPS lock to a coarse cell/Wi-Fi bounce
    if (
      prev &&
      readingMode === 'network' &&
      prev.mode === 'high-accuracy' &&
      pos.timestamp - prev.timestamp < 15000 &&
      accuracy > prev.accuracy * 3 &&
      accuracy > 150
    ) {
      return;
    }

    const next: GpsPosition = {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      accuracy,
      heading: pos.coords.heading,
      speed: pos.coords.speed,
      timestamp: pos.timestamp || Date.now(),
      mode: readingMode,
    };
    positionRef.current = next;
    setPosition(next);
    setMode(readingMode);
    setStatus('active');
    setErrorMessage(null);
  }, []);

  const beginWatch = useCallback(
    (highAccuracy: boolean) => {
      clearWatch();
      const readingMode: 'high-accuracy' | 'network' = highAccuracy ? 'high-accuracy' : 'network';
      setMode(readingMode);

      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => applyReading(pos, readingMode),
        (err) => {
          if (!mountedRef.current) return;
          if (err.code === err.PERMISSION_DENIED) {
            setStatus('denied');
            setErrorMessage(
              'Location permission denied. Allow location access in your browser/site settings, then tap Retry.'
            );
            clearWatch();
            return;
          }

          // Desktops, laptops, and indoor phones often fail high-accuracy GPS:
          // automatically fall back to standard network/Wi-Fi geolocation.
          if (highAccuracy && !triedFallbackRef.current) {
            triedFallbackRef.current = true;
            setStatus(positionRef.current ? 'active' : 'locating');
            setErrorMessage(null);
            beginWatch(false);
            return;
          }

          // If we already have a usable fix, keep showing it instead of wiping the marker
          if (positionRef.current) {
            setStatus('active');
            setErrorMessage('Weak GPS signal — showing your last accurate location.');
            return;
          }

          if (err.code === err.POSITION_UNAVAILABLE) {
            setStatus('unavailable');
            setErrorMessage(
              'GPS signal unavailable. Turn on device Location Services or move near an open area, then tap Retry.'
            );
          } else if (err.code === err.TIMEOUT) {
            setStatus('error');
            setErrorMessage('GPS request timed out. Tap Retry to get your current location.');
          } else {
            setStatus('error');
            setErrorMessage(err.message || 'Unable to retrieve live GPS position.');
          }
        },
        {
          enableHighAccuracy: highAccuracy,
          maximumAge: highAccuracy ? 2000 : 15000,
          timeout: highAccuracy ? 15000 : 20000,
        }
      );
    },
    [applyReading, clearWatch]
  );

  const startTracking = useCallback(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setStatus('unavailable');
      setErrorMessage('GPS geolocation is not supported on this device or browser.');
      return;
    }

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setStatus('unavailable');
      setErrorMessage('Live GPS requires a secure HTTPS connection.');
      return;
    }

    triedFallbackRef.current = false;
    setStatus(positionRef.current ? 'active' : 'locating');
    setErrorMessage(null);

    // Quick initial fix so the blue dot appears fast while watchPosition refines accuracy
    navigator.geolocation.getCurrentPosition(
      (pos) => applyReading(pos, 'network'),
      () => {
        // Ignore bootstrap error; watchPosition below handles fallback & error messaging
      },
      {
        enableHighAccuracy: false,
        maximumAge: 30000,
        timeout: 6000,
      }
    );

    beginWatch(true);
  }, [applyReading, beginWatch]);

  const stopTracking = useCallback(() => {
    clearWatch();
    setStatus('idle');
  }, [clearWatch]);

  useEffect(() => {
    mountedRef.current = true;
    let permStatus: PermissionStatus | null = null;

    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((res) => {
          if (!mountedRef.current) return;
          permStatus = res;
          res.onchange = () => {
            if (!mountedRef.current) return;
            if (res.state === 'granted') {
              startTracking();
            } else if (res.state === 'denied') {
              clearWatch();
              setStatus('denied');
              setErrorMessage(
                'Location permission denied. Allow location access in your browser/site settings, then tap Retry.'
              );
            }
          };
        })
        .catch(() => {
          // Permissions API not supported in some browsers/WebViews
        });
    }

    if (autoStart) {
      startTracking();
    }

    return () => {
      mountedRef.current = false;
      if (permStatus) permStatus.onchange = null;
      clearWatch();
    };
  }, [autoStart, clearWatch, startTracking]);

  return {
    position,
    status,
    mode,
    errorMessage,
    startTracking,
    stopTracking,
  };
}
