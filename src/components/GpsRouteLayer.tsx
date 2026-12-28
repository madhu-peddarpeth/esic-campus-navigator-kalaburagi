import { useEffect, useRef } from 'react';
import L from 'leaflet';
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
  map: L.Map | null;
  gpsPosition: GpsPosition | null;
  origin: { lat: number; lng: number; label: string } | null;
  destination: { lat: number; lng: number; label: string } | null;
  routeTrigger: number;
  onSummaryChange: (summary: ComputedRouteSummary | null) => void;
  onLoadingChange: (loading: boolean) => void;
  onErrorChange: (error: string | null) => void;
}

interface OsrmStep {
  distance?: number;
  name?: string;
  maneuver?: {
    type?: string;
    modifier?: string;
  };
}

interface OsrmRoute {
  distance?: number;
  duration?: number;
  geometry?: {
    coordinates?: [number, number][];
  };
  legs?: Array<{
    steps?: OsrmStep[];
  }>;
}

interface OsrmResponse {
  code?: string;
  routes?: OsrmRoute[];
}

function serializePoint(p: { lat: number; lng: number } | null): string {
  if (!p) return '';
  return `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
}

function formatOsrmInstruction(step: OsrmStep): string {
  const type = step.maneuver?.type || 'continue';
  const modifier = step.maneuver?.modifier ? ` ${step.maneuver.modifier}` : '';
  const road = step.name ? ` onto ${step.name}` : '';
  if (type === 'depart') return `Start${road}`;
  if (type === 'arrive') return 'Arrive at destination';
  return `${type.charAt(0).toUpperCase() + type.slice(1)}${modifier}${road}`;
}

export function GpsAccuracyCircle({
  map,
  gpsPosition,
}: {
  map: L.Map | null;
  gpsPosition: GpsPosition | null;
}) {
  const circleRef = useRef<L.Circle | null>(null);

  useEffect(() => {
    if (!map) return;

    if (!gpsPosition || gpsPosition.accuracy > 2000) {
      if (circleRef.current) {
        circleRef.current.remove();
        circleRef.current = null;
      }
      return;
    }

    const center: L.LatLngExpression = [gpsPosition.lat, gpsPosition.lng];
    const radius = Math.max(4, gpsPosition.accuracy);

    if (!circleRef.current) {
      circleRef.current = L.circle(center, {
        radius,
        color: '#1565C0',
        opacity: 0.45,
        weight: 1.5,
        fillColor: '#1976D2',
        fillOpacity: 0.14,
        interactive: false,
      }).addTo(map);
    } else {
      circleRef.current.setLatLng(center);
      circleRef.current.setRadius(radius);
    }
  }, [map, gpsPosition?.lat, gpsPosition?.lng, gpsPosition?.accuracy]);

  useEffect(() => {
    return () => {
      if (circleRef.current) {
        circleRef.current.remove();
        circleRef.current = null;
      }
    };
  }, []);

  return null;
}

export function GpsRouteLayer({
  map,
  origin,
  destination,
  routeTrigger,
  onSummaryChange,
  onLoadingChange,
  onErrorChange,
}: GpsRouteLayerProps) {
  const polylineRef = useRef<L.Polyline | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: Promise<OsrmResponse> } | null>(null);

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
    function clearPolyline() {
      if (polylineRef.current) {
        polylineRef.current.remove();
        polylineRef.current = null;
      }
    }

    if (!originKey || !destinationKey || routeTrigger === 0) {
      clearPolyline();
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
      onLoadingRef.current(false);
      return;
    }

    const activeOrigin = originRef.current;
    const activeDest = destinationRef.current;
    if (!activeOrigin || !activeDest) return;

    const drawDirectGpsFallback = (notice?: string) => {
      clearPolyline();
      const straightDist = haversineMeters(
        activeOrigin.lat,
        activeOrigin.lng,
        activeDest.lat,
        activeDest.lng
      );

      const line = L.polyline(
        [
          [activeOrigin.lat, activeOrigin.lng],
          [activeDest.lat, activeDest.lng],
        ],
        {
          color: '#1565C0',
          opacity: 0.9,
          weight: 4,
          dashArray: '8, 8',
        }
      ).addTo(map);
      polylineRef.current = line;
      map.fitBounds(line.getBounds(), { padding: [64, 64] });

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

    let cancelled = false;
    let activePromise: Promise<OsrmResponse>;

    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      clearPolyline();
      lastFetchedKeyRef.current = null;
      const url = `https://router.project-osrm.org/route/v1/driving/${activeOrigin.lng},${activeOrigin.lat};${activeDest.lng},${activeDest.lat}?overview=full&geometries=geojson&steps=true`;
      activePromise = fetch(url).then((res) => {
        if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
        return res.json() as Promise<OsrmResponse>;
      });
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onErrorRef.current(null);
    onLoadingRef.current(true);

    activePromise
      .then((data) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onLoadingRef.current(false);

        const primaryRoute = data.routes?.[0];
        const coords = primaryRoute?.geometry?.coordinates;
        if (!primaryRoute || !coords || coords.length === 0) {
          drawDirectGpsFallback('Showing direct GPS path (no walking path returned for these coordinates).');
          return;
        }

        clearPolyline();
        const latLngs: L.LatLngExpression[] = coords.map(([lng, lat]) => [lat, lng]);
        const line = L.polyline(latLngs, {
          color: '#1565C0',
          weight: 6,
          opacity: 0.92,
        }).addTo(map);
        polylineRef.current = line;
        map.fitBounds(line.getBounds(), { padding: [64, 64] });

        const dist =
          primaryRoute.distance ??
          haversineMeters(activeOrigin.lat, activeOrigin.lng, activeDest.lat, activeDest.lng);
        const mins = primaryRoute.duration
          ? Math.max(1, Math.round(primaryRoute.duration / 60))
          : Math.max(1, Math.round(dist / 80));

        const legSteps = primaryRoute.legs?.[0]?.steps;
        const parsedSteps: RouteStepInfo[] =
          Array.isArray(legSteps) && legSteps.length > 0
            ? legSteps
                .map((s) => ({
                  instruction: formatOsrmInstruction(s),
                  distanceMeters: s.distance ? Math.round(s.distance) : undefined,
                }))
                .filter((s) => s.instruction.trim().length > 0)
            : [
                { instruction: `Start from ${activeOrigin.label}` },
                { instruction: `Walk along route to ${activeDest.label}`, distanceMeters: dist },
                { instruction: `Arrive at ${activeDest.label}` },
              ];

        onSummaryRef.current({
          distanceMeters: Math.round(dist),
          durationMins: mins,
          steps: parsedSteps,
          source: 'routes-api',
        });
      })
      .catch(() => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onLoadingRef.current(false);
        drawDirectGpsFallback('Showing direct GPS path (road routing unavailable).');
      });

    return () => {
      cancelled = true;
    };
  }, [map, originKey, destinationKey, routeTrigger]);

  useEffect(() => {
    return () => {
      if (polylineRef.current) {
        polylineRef.current.remove();
        polylineRef.current = null;
      }
    };
  }, []);

  return null;
}

export function MapCameraController({
  map,
  target,
  targetZoom,
  trigger,
}: {
  map: L.Map | null;
  target: { lat: number; lng: number } | null;
  targetZoom: number;
  trigger: number;
}) {
  useEffect(() => {
    if (!map || !target || trigger === 0) return;
    map.setView([target.lat, target.lng], targetZoom, { animate: true });
  }, [map, target?.lat, target?.lng, targetZoom, trigger]);

  return null;
}
