import { useEffect, useRef } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import { GpsPosition } from '../hooks/useLiveGps';
import { haversineMeters } from '../data/campusData';

export interface RouteStepInfo {
  instruction: string;
  distanceMeters?: number;
}

export interface ComputedRouteSummary {
  distanceMeters: number;
  durationMins: number;
  steps: RouteStepInfo[];
  source: 'routes-api' | 'direct-gps';
}

interface GpsRouteLayerProps {
  gpsPosition: GpsPosition | null;
  origin: { lat: number; lng: number; label: string } | null;
  destination: { lat: number; lng: number; label: string } | null;
  routeTrigger: number;
  onSummaryChange: (summary: ComputedRouteSummary | null) => void;
  onLoadingChange: (loading: boolean) => void;
  onErrorChange: (error: string | null) => void;
}

interface MapsPolyline {
  setMap: (map: unknown) => void;
  getMap: () => unknown;
  setOptions: (opts: Record<string, unknown>) => void;
}

interface MapsCircle {
  setMap: (map: unknown) => void;
  getMap: () => unknown;
  setCenter: (center: { lat: number; lng: number }) => void;
  setRadius: (radius: number) => void;
}

interface ComputedRouteResult {
  distanceMeters?: number | null;
  durationMillis?: number | null;
  viewport?: unknown;
  createPolylines: () => MapsPolyline[];
  legs?: Array<{
    steps?: Array<{
      instructions?: string | null;
      distanceMeters?: number | null;
    }>;
  }>;
}

interface ComputeRoutesResponse {
  routes?: ComputedRouteResult[];
}

interface RoutesLibraryLike {
  Route?: {
    computeRoutes: (req: Record<string, unknown>) => Promise<ComputeRoutesResponse>;
  };
}

interface GoogleMapsGlobal {
  maps: {
    Circle: new (opts: Record<string, unknown>) => MapsCircle;
    Polyline: new (opts: Record<string, unknown>) => MapsPolyline;
    LatLngBounds: new () => {
      extend: (pos: { lat: number; lng: number }) => void;
    };
  };
}

function getGoogleMaps(): GoogleMapsGlobal | null {
  const win = window as unknown as { google?: GoogleMapsGlobal };
  return win.google?.maps ? win.google : null;
}

function serializePoint(p: { lat: number; lng: number } | null): string {
  if (!p) return '';
  return `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
}

export function GpsAccuracyCircle({ gpsPosition }: { gpsPosition: GpsPosition | null }) {
  const map = useMap();
  const circleRef = useRef<MapsCircle | null>(null);

  useEffect(() => {
    const gm = getGoogleMaps();
    if (!map || !gm) return;

    if (!gpsPosition || gpsPosition.accuracy > 2000) {
      if (circleRef.current) {
        circleRef.current.setMap(null);
        circleRef.current = null;
      }
      return;
    }

    const center = { lat: gpsPosition.lat, lng: gpsPosition.lng };
    const radius = Math.max(4, gpsPosition.accuracy);

    if (!circleRef.current) {
      circleRef.current = new gm.maps.Circle({
        map,
        center,
        radius,
        strokeColor: '#1565C0',
        strokeOpacity: 0.45,
        strokeWeight: 1.5,
        fillColor: '#1976D2',
        fillOpacity: 0.14,
        clickable: false,
      });
    } else {
      circleRef.current.setCenter(center);
      circleRef.current.setRadius(radius);
      if (circleRef.current.getMap() !== map) {
        circleRef.current.setMap(map);
      }
    }
  }, [map, gpsPosition?.lat, gpsPosition?.lng, gpsPosition?.accuracy]);

  useEffect(() => {
    return () => {
      if (circleRef.current) {
        circleRef.current.setMap(null);
        circleRef.current = null;
      }
    };
  }, []);

  return null;
}

export function GpsRouteLayer({
  origin,
  destination,
  routeTrigger,
  onSummaryChange,
  onLoadingChange,
  onErrorChange,
}: GpsRouteLayerProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes') as unknown as RoutesLibraryLike | null;

  const polylinesRef = useRef<MapsPolyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: Promise<ComputeRoutesResponse> } | null>(null);

  const originRef = useRef(origin);
  const destinationRef = useRef(destination);
  const onSummaryRef = useRef(onSummaryChange);
  const onLoadingRef = useRef(onLoadingChange);
  const onErrorRef = useRef(onErrorChange);

  useEffect(() => {
    originRef.current = origin;
    destinationRef.current = destination;
    onSummaryRef.current = onSummaryChange;
    onLoadingRef.current = onLoadingChange;
    onErrorRef.current = onErrorChange;
  });

  const originKey = serializePoint(origin);
  const destinationKey = serializePoint(destination);

  useEffect(() => {
    function clearPolylines() {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    }

    if (!originKey || !destinationKey || routeTrigger === 0) {
      clearPolylines();
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onSummaryRef.current(null);
      onErrorRef.current(null);
      onLoadingRef.current(false);
      return;
    }

    if (!map) return;

    const requestKey = `${originKey}->${destinationKey}#${routeTrigger}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      onLoadingRef.current(false);
      return;
    }

    const activeOrigin = originRef.current;
    const activeDest = destinationRef.current;
    if (!activeOrigin || !activeDest) return;

    const drawDirectGpsFallback = (notice?: string) => {
      clearPolylines();
      const gm = getGoogleMaps();
      const straightDist = haversineMeters(
        activeOrigin.lat,
        activeOrigin.lng,
        activeDest.lat,
        activeDest.lng
      );

      if (gm) {
        const line = new gm.maps.Polyline({
          path: [
            { lat: activeOrigin.lat, lng: activeOrigin.lng },
            { lat: activeDest.lat, lng: activeDest.lng },
          ],
          geodesic: true,
          strokeColor: '#1565C0',
          strokeOpacity: 0.9,
          strokeWeight: 4,
          icons: [
            {
              icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, scale: 3 },
              offset: '0',
              repeat: '14px',
            },
          ],
        });
        line.setMap(map);
        polylinesRef.current = [line];

        const bounds = new gm.maps.LatLngBounds();
        bounds.extend({ lat: activeOrigin.lat, lng: activeOrigin.lng });
        bounds.extend({ lat: activeDest.lat, lng: activeDest.lng });
        (map as unknown as { fitBounds: (b: unknown, pad?: number) => void }).fitBounds(bounds, 64);
      }

      onSummaryRef.current({
        distanceMeters: straightDist,
        durationMins: Math.max(1, Math.round(straightDist / 80)),
        steps: [
          { instruction: `Start at ${activeOrigin.label}` },
          { instruction: `Follow GPS bearing toward ${activeDest.label}`, distanceMeters: straightDist },
          { instruction: `Arrive at ${activeDest.label}` },
        ],
        source: 'direct-gps',
      });
      onErrorRef.current(notice || null);
    };

    if (!routesLib || !routesLib.Route) {
      lastFetchedKeyRef.current = requestKey;
      drawDirectGpsFallback();
      onLoadingRef.current(false);
      return;
    }

    let cancelled = false;
    let activePromise: Promise<ComputeRoutesResponse>;

    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      clearPolylines();
      lastFetchedKeyRef.current = null;
      activePromise = routesLib.Route.computeRoutes({
        origin: { lat: activeOrigin.lat, lng: activeOrigin.lng },
        destination: { lat: activeDest.lat, lng: activeDest.lng },
        travelMode: 'WALKING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
      });
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onErrorRef.current(null);
    onLoadingRef.current(true);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onLoadingRef.current(false);

        if (!routes || routes.length === 0) {
          drawDirectGpsFallback('Showing direct GPS path (no walking path returned for these coordinates).');
          return;
        }

        const primaryRoute = routes[0];
        clearPolylines();
        let newPolylines: MapsPolyline[] = [];
        try {
          const created = primaryRoute.createPolylines();
          if (Array.isArray(created)) {
            newPolylines = created;
          }
        } catch {
          newPolylines = [];
        }

        if (newPolylines.length === 0) {
          drawDirectGpsFallback('Showing direct GPS path (road polyline unavailable).');
          return;
        }

        newPolylines.forEach((polyline) => {
          polyline.setOptions({
            strokeColor: '#1565C0',
            strokeWeight: 6,
            strokeOpacity: 0.92,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          (map as unknown as { fitBounds: (b: unknown, pad?: number) => void }).fitBounds(
            primaryRoute.viewport,
            64
          );
        }

        const dist =
          primaryRoute.distanceMeters ??
          haversineMeters(activeOrigin.lat, activeOrigin.lng, activeDest.lat, activeDest.lng);
        const mins = primaryRoute.durationMillis
          ? Math.max(1, Math.round(primaryRoute.durationMillis / 60000))
          : Math.max(1, Math.round(dist / 80));

        const legSteps = primaryRoute.legs?.[0]?.steps;
        const parsedSteps: RouteStepInfo[] =
          Array.isArray(legSteps) && legSteps.length > 0
            ? legSteps
                .map((s) => ({
                  instruction: s.instructions || 'Continue along path',
                  distanceMeters: s.distanceMeters ?? undefined,
                }))
                .filter((s) => s.instruction.trim().length > 0)
            : [
                { instruction: `Start from ${activeOrigin.label}` },
                { instruction: `Walk along route to ${activeDest.label}`, distanceMeters: dist },
                { instruction: `Arrive at ${activeDest.label}` },
              ];

        onSummaryRef.current({
          distanceMeters: dist,
          durationMins: mins,
          steps: parsedSteps,
          source: 'routes-api',
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onLoadingRef.current(false);

        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('OVER_QUERY_LIMIT') ||
          msg.includes('429') ||
          msg.toLowerCase().includes('quota')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }

        drawDirectGpsFallback('Showing direct GPS path (road routing unavailable).');
      });

    return () => {
      cancelled = true;
    };
  }, [map, routesLib, originKey, destinationKey, routeTrigger]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

export function MapCameraController({
  target,
  targetZoom,
  trigger,
}: {
  target: { lat: number; lng: number } | null;
  targetZoom: number;
  trigger: number;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map || !target || trigger === 0) return;
    map.panTo(target);
    map.setZoom(targetZoom);
  }, [map, target?.lat, target?.lng, targetZoom, trigger]);

  return null;
}
