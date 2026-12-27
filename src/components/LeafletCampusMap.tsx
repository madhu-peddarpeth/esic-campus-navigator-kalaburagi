import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  BUGGY_STOPS,
  BuggyStop,
  Building,
  CAMPUS_BUILDINGS,
  CAMPUS_CENTER,
} from '../data/campusData';
import { GpsPosition } from '../hooks/useLiveGps';
import {
  ComputedRouteSummary,
  GpsAccuracyCircle,
  GpsRouteLayer,
  MapCameraController,
} from './GpsRouteLayer';

interface RouteEndpoint {
  lat: number;
  lng: number;
  label: string;
  code: string;
  isGps?: boolean;
}

interface LeafletCampusMapProps {
  mapTypeId: 'hybrid' | 'roadmap';
  gpsPosition: GpsPosition | null;
  selected: Building | null;
  fromPoint: RouteEndpoint | null;
  toPoint: RouteEndpoint | null;
  showStops: boolean;
  pickingMode: 'from' | 'to' | null;
  cameraTarget: { lat: number; lng: number } | null;
  cameraZoom: number;
  cameraTrigger: number;
  routeTrigger: number;
  onSelectBuilding: (b: Building) => void;
  onSelectStop: (stop: BuggyStop) => void;
  onRouteSummaryChange: (summary: ComputedRouteSummary | null) => void;
  onRouteLoadingChange: (loading: boolean) => void;
  onRouteErrorChange: (error: string | null) => void;
}

const OSM_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const SATELLITE_TILE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const SATELLITE_ATTRIBUTION =
  'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community';

export function LeafletCampusMap({
  mapTypeId,
  gpsPosition,
  selected,
  fromPoint,
  toPoint,
  showStops,
  pickingMode,
  cameraTarget,
  cameraZoom,
  cameraTrigger,
  routeTrigger,
  onSelectBuilding,
  onSelectStop,
  onRouteSummaryChange,
  onRouteLoadingChange,
  onRouteErrorChange,
}: LeafletCampusMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [map, setMap] = useState<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const gpsMarkerRef = useRef<L.Marker | null>(null);
  const buildingMarkersRef = useRef<L.Marker[]>([]);
  const stopMarkersRef = useRef<L.Marker[]>([]);

  const onSelectBuildingRef = useRef(onSelectBuilding);
  const onSelectStopRef = useRef(onSelectStop);
  useEffect(() => {
    onSelectBuildingRef.current = onSelectBuilding;
    onSelectStopRef.current = onSelectStop;
  });

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current) return;
    const instance = L.map(containerRef.current, {
      center: [CAMPUS_CENTER.lat, CAMPUS_CENTER.lng],
      zoom: 17,
      zoomControl: false,
    });

    setMap(instance);

    const rafId = requestAnimationFrame(() => {
      instance.invalidateSize();
    });

    const handleResize = () => instance.invalidateSize();
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);

    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            instance.invalidateSize();
          })
        : null;
    if (observer) {
      observer.observe(containerRef.current);
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      observer?.disconnect();
      instance.remove();
      setMap(null);
    };
  }, []);

  // Switch tile layer when mapTypeId changes
  useEffect(() => {
    if (!map) return;
    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
      tileLayerRef.current = null;
    }

    const url = mapTypeId === 'hybrid' ? SATELLITE_TILE_URL : OSM_TILE_URL;
    const attribution = mapTypeId === 'hybrid' ? SATELLITE_ATTRIBUTION : OSM_ATTRIBUTION;

    tileLayerRef.current = L.tileLayer(url, {
      attribution,
      maxZoom: 20,
    }).addTo(map);
  }, [map, mapTypeId]);

  // Live Device GPS Dot
  useEffect(() => {
    if (!map) return;

    if (!gpsPosition) {
      if (gpsMarkerRef.current) {
        gpsMarkerRef.current.remove();
        gpsMarkerRef.current = null;
      }
      return;
    }

    const icon = L.divIcon({
      className: '',
      iconSize: [18, 18],
      iconAnchor: [9, 9],
      html: `
        <div style="position:relative;width:18px;height:18px;">
          <div class="gps-pulse-ring"></div>
          <div style="width:18px;height:18px;border-radius:50%;background:#1976D2;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.45);"></div>
        </div>
      `,
    });

    if (!gpsMarkerRef.current) {
      gpsMarkerRef.current = L.marker([gpsPosition.lat, gpsPosition.lng], {
        icon,
        title: `My GPS Location (±${gpsPosition.accuracy}m)`,
        zIndexOffset: 1000,
      }).addTo(map);
    } else {
      gpsMarkerRef.current.setLatLng([gpsPosition.lat, gpsPosition.lng]);
      gpsMarkerRef.current.setIcon(icon);
    }
  }, [map, gpsPosition?.lat, gpsPosition?.lng, gpsPosition?.accuracy]);

  // All 17 Campus Locations with Permanent GPS Labels
  useEffect(() => {
    if (!map) return;

    buildingMarkersRef.current.forEach((m) => m.remove());
    buildingMarkersRef.current = [];

    const markers = CAMPUS_BUILDINGS.map((b) => {
      const isSel = selected?.code === b.code;
      const isFrom = fromPoint?.code === b.code;
      const isTo = toPoint?.code === b.code;
      const isActive = isSel || isFrom || isTo;
      const bg = isFrom ? '#2E7D32' : isTo ? '#C62828' : b.color;
      const labelBg = isFrom
        ? 'rgba(27,94,32,.95)'
        : isTo
        ? 'rgba(183,28,28,.95)'
        : isSel
        ? 'rgba(21,101,192,.95)'
        : 'rgba(10,20,38,.82)';
      const prefix = isFrom ? 'FROM: ' : isTo ? 'TO: ' : '';
      const circleSize = isActive ? 26 : 20;

      const icon = L.divIcon({
        className: '',
        iconSize: [0, 0],
        iconAnchor: [0, circleSize / 2],
        html: `
          <div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;transform:translate(-50%,-100%);">
            <div style="margin-bottom:2px;background:${labelBg};color:#fff;padding:${
              isActive ? '3px 8px' : '2px 6px'
            };border-radius:4px;border:${
              isActive ? '1.5px solid #fff' : '1px solid rgba(255,255,255,.22)'
            };font-size:${isActive ? '11px' : '9.5px'};font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,.45);">
              ${prefix}${b.num}. ${b.short}
            </div>
            <div style="width:${circleSize}px;height:${circleSize}px;border-radius:50%;background:${bg};color:#fff;border:2px solid #fff;display:flex;align-items:center;justify-content:center;font-size:${
              isActive ? 11 : 9
            }px;font-weight:900;box-shadow:0 2px 6px rgba(0,0,0,.5);">
              ${b.num}
            </div>
          </div>
        `,
      });

      const marker = L.marker([b.lat, b.lng], {
        icon,
        title: `${b.num}. ${b.name} (${b.lat}, ${b.lng})`,
        zIndexOffset: isActive ? 900 : 300,
      }).addTo(map);

      marker.on('click', () => onSelectBuildingRef.current(b));
      return marker;
    });

    buildingMarkersRef.current = markers;
  }, [map, selected?.code, fromPoint?.code, toPoint?.code, pickingMode]);

  // All 14 E-Buggy Stops
  useEffect(() => {
    if (!map) return;

    stopMarkersRef.current.forEach((m) => m.remove());
    stopMarkersRef.current = [];

    const visibleStops = BUGGY_STOPS.filter(
      (s) => showStops || fromPoint?.code === s.code || toPoint?.code === s.code
    );

    const markers = visibleStops.map((stop) => {
      const isFrom = fromPoint?.code === stop.code;
      const isTo = toPoint?.code === stop.code;
      const isActive = isFrom || isTo;
      const stopBg = isFrom ? '#2E7D32' : isTo ? '#C62828' : '#00695C';
      const circleSize = isActive ? 22 : 14;
      const labelHtml = isActive
        ? `<div style="margin-bottom:2px;background:${
            isFrom ? 'rgba(27,94,32,.95)' : 'rgba(183,28,28,.95)'
          };color:#fff;padding:3px 8px;border-radius:4px;border:1.5px solid #fff;font-size:11px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,.45);">${
            isFrom ? 'FROM: ' : 'TO: '
          }Stop ${stop.num}. ${stop.name}</div>`
        : '';

      const icon = L.divIcon({
        className: '',
        iconSize: [0, 0],
        iconAnchor: [0, circleSize / 2],
        html: `
          <div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;transform:translate(-50%,-100%);">
            ${labelHtml}
            <div style="width:${circleSize}px;height:${circleSize}px;border-radius:50%;border:2px solid #fff;background:${stopBg};box-shadow:0 2px 6px rgba(0,0,0,.5);"></div>
          </div>
        `,
      });

      const marker = L.marker([stop.lat, stop.lng], {
        icon,
        title: `Stop ${stop.num}: ${stop.name} (${stop.code})`,
        zIndexOffset: isActive ? 950 : 150,
      }).addTo(map);

      marker.on('click', () => onSelectStopRef.current(stop));
      return marker;
    });

    stopMarkersRef.current = markers;
  }, [map, showStops, fromPoint?.code, toPoint?.code, pickingMode]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', isolation: 'isolate' }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      <MapCameraController
        map={map}
        target={cameraTarget}
        targetZoom={cameraZoom}
        trigger={cameraTrigger}
      />
      <GpsAccuracyCircle map={map} gpsPosition={gpsPosition} />
      <GpsRouteLayer
        map={map}
        gpsPosition={gpsPosition}
        origin={fromPoint}
        destination={toPoint}
        routeTrigger={routeTrigger}
        onSummaryChange={onRouteSummaryChange}
        onLoadingChange={onRouteLoadingChange}
        onErrorChange={onRouteErrorChange}
      />
    </div>
  );
}
