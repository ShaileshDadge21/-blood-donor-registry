export interface LatLng {
  lat: number;
  lng: number;
}

function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Computes great-circle distance in kilometers between two WGS84 coordinates.
 */
export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const earthRadiusKm = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(earthRadiusKm * c * 100) / 100;
}

/**
 * Parses a PostGIS GEOGRAPHY(POINT, 4326) value returned by Supabase/PostgREST
 * (EWKB hex string, GeoJSON object, or WKT POINT string) into { lat, lng }.
 */
export function parsePostGISPoint(value: unknown): LatLng | null {
  if (!value) return null;

  if (typeof value === "object") {
    const candidate = value as {
      type?: unknown;
      coordinates?: unknown;
      lat?: unknown;
      lng?: unknown;
    };

    if (
      typeof candidate.lat === "number" &&
      typeof candidate.lng === "number" &&
      isValidLatLng(candidate.lat, candidate.lng)
    ) {
      return { lat: candidate.lat, lng: candidate.lng };
    }

    if (
      candidate.type === "Point" &&
      Array.isArray(candidate.coordinates) &&
      candidate.coordinates.length >= 2 &&
      typeof candidate.coordinates[0] === "number" &&
      typeof candidate.coordinates[1] === "number"
    ) {
      const [lng, lat] = candidate.coordinates;
      return isValidLatLng(lat, lng) ? { lat, lng } : null;
    }

    return null;
  }

  if (typeof value !== "string") return null;

  const trimmed = value.trim();

  // WKT format: POINT(lng lat) or SRID=4326;POINT(lng lat)
  const wktMatch = /POINT\s*\(\s*([-+]?\d*\.?\d+)\s+([-+]?\d*\.?\d+)\s*\)/i.exec(
    trimmed
  );
  if (wktMatch) {
    const lng = Number(wktMatch[1]);
    const lat = Number(wktMatch[2]);
    return isValidLatLng(lat, lng) ? { lat, lng } : null;
  }

  // EWKB hex format (e.g. 0101000020E6100000...)
  if (/^[0-9a-fA-F]+$/.test(trimmed) && trimmed.length >= 42) {
    const bytes = new Uint8Array(trimmed.length / 2);
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Number.parseInt(trimmed.slice(i * 2, i * 2 + 2), 16);
    }

    const view = new DataView(bytes.buffer);
    const littleEndian = view.getUint8(0) === 1;
    const geomType = view.getUint32(1, littleEndian);
    const hasSrid = (geomType & 0x20000000) !== 0;
    const baseType = geomType & 0xff;

    if (baseType !== 1) return null;

    const coordOffset = hasSrid ? 9 : 5;
    if (bytes.byteLength < coordOffset + 16) return null;

    const lng = view.getFloat64(coordOffset, littleEndian);
    const lat = view.getFloat64(coordOffset + 8, littleEndian);
    return isValidLatLng(lat, lng) ? { lat, lng } : null;
  }

  return null;
}
