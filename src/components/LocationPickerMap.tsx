"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  MapContainer,
  Marker,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { Loader2, LocateFixed, MapPin } from "lucide-react";

export interface LocationPickerMapProps {
  lat: number | null;
  lng: number | null;
  onChange: (lat: number, lng: number) => void;
  hasError?: boolean;
}

const DEFAULT_CENTER: [number, number] = [20.5937, 78.9629];
const DEFAULT_ZOOM = 4;
const SELECTED_ZOOM = 14;

const PIN_ICON = L.icon({
  iconUrl: "/leaflet/marker-icon.png",
  iconRetinaUrl: "/leaflet/marker-icon-2x.png",
  shadowUrl: "/leaflet/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

function MapInteractionHandler({
  onSelect,
}: {
  onSelect: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(event) {
      onSelect(event.latlng.lat, event.latlng.lng);
    },
  });

  return null;
}

function MapViewportSync({
  lat,
  lng,
  flyRequestCount,
}: {
  lat: number | null;
  lng: number | null;
  flyRequestCount: number;
}) {
  const map = useMap();
  const lastHandledFly = useRef(0);

  useEffect(() => {
    if (lat === null || lng === null) return;

    if (flyRequestCount > lastHandledFly.current) {
      lastHandledFly.current = flyRequestCount;
      map.flyTo([lat, lng], Math.max(map.getZoom(), SELECTED_ZOOM), {
        duration: 0.6,
      });
      return;
    }

    if (map.getZoom() < 10) {
      map.flyTo([lat, lng], SELECTED_ZOOM, { duration: 0.5 });
    }
  }, [flyRequestCount, lat, lng, map]);

  return null;
}

export default function LocationPickerMap({
  lat,
  lng,
  onChange,
  hasError = false,
}: LocationPickerMapProps) {
  const [isLocating, setIsLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [flyRequestCount, setFlyRequestCount] = useState(0);

  const hasCoordinates = lat !== null && lng !== null;
  const center: [number, number] = hasCoordinates ? [lat, lng] : DEFAULT_CENTER;
  const initialZoom = hasCoordinates ? SELECTED_ZOOM : DEFAULT_ZOOM;

  function handleUseCurrentLocation() {
    setGeoError(null);

    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGeoError(
        "Browser geolocation is unavailable. Click anywhere on the map to drop your pin."
      );
      return;
    }

    setIsLocating(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nextLat = Number(position.coords.latitude.toFixed(6));
        const nextLng = Number(position.coords.longitude.toFixed(6));
        setFlyRequestCount((count) => count + 1);
        onChange(nextLat, nextLng);
        setIsLocating(false);
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          setGeoError(
            "Location permission was denied. Click on the map to select your area manually."
          );
        } else if (error.code === error.TIMEOUT) {
          setGeoError(
            "Location request timed out. Try again or click directly on the map."
          );
        } else {
          setGeoError(
            "Could not detect your current position. Click on the map to set your pin."
          );
        }
        setIsLocating(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      }
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleUseCurrentLocation}
          disabled={isLocating}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-red-300 hover:bg-red-50 hover:text-red-700 focus:outline-none focus:ring-2 focus:ring-red-500/30 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isLocating ? (
            <Loader2 className="h-4 w-4 animate-spin text-red-600" aria-hidden="true" />
          ) : (
            <LocateFixed className="h-4 w-4 text-red-600" aria-hidden="true" />
          )}
          <span>{isLocating ? "Detecting location..." : "Use My Current Location"}</span>
        </button>

        <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-600">
          <MapPin
            className={`h-3.5 w-3.5 ${hasCoordinates ? "text-red-600" : "text-slate-400"}`}
            aria-hidden="true"
          />
          {hasCoordinates ? (
            <span className="font-mono">
              {lat.toFixed(5)}, {lng.toFixed(5)}
            </span>
          ) : (
            <span>Click map to place pin</span>
          )}
        </div>
      </div>

      {geoError && (
        <p role="alert" className="text-xs font-medium text-amber-700">
          {geoError}
        </p>
      )}

      <div
        className={`relative z-0 overflow-hidden rounded-xl border ${
          hasError ? "border-red-500 ring-2 ring-red-500/15" : "border-slate-300"
        }`}
      >
        <MapContainer
          center={center}
          zoom={initialZoom}
          scrollWheelZoom
          className="h-[320px] w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapInteractionHandler
            onSelect={(nextLat, nextLng) =>
              onChange(
                Number(nextLat.toFixed(6)),
                Number(nextLng.toFixed(6))
              )
            }
          />
          <MapViewportSync
            lat={lat}
            lng={lng}
            flyRequestCount={flyRequestCount}
          />
          {hasCoordinates && (
            <Marker
              position={[lat, lng]}
              icon={PIN_ICON}
              draggable
              eventHandlers={{
                dragend(event) {
                  const marker = event.target as L.Marker;
                  const pos = marker.getLatLng();
                  onChange(
                    Number(pos.lat.toFixed(6)),
                    Number(pos.lng.toFixed(6))
                  );
                },
              }}
            />
          )}
        </MapContainer>
      </div>

      <p className="text-xs text-slate-500">
        Click anywhere on the map or drag the marker pin to set your location for
        PostGIS radius matching. Exact coordinates are never exposed publicly.
      </p>
    </div>
  );
}
