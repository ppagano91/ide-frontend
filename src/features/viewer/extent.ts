const GEOGRAPHIC_CRS = new Set(["EPSG:4326", "CRS:84", "EPSG:4269", "CRS:83"]);
const MERCATOR_CRS = new Set(["EPSG:3857", "EPSG:900913", "EPSG:102100", "EPSG:102113", "EPSG:3785"]);
const MERCATOR_LIMIT = 20037508.342789244;
const MIN_SPAN_DEGREES = 0.002;

export type GeographicExtent = {
  west: number;
  south: number;
  east: number;
  north: number;
};

export function geographicExtent(
  extent: readonly number[] | null,
  crs: string | null,
): GeographicExtent | null {
  if (!extent || extent.length !== 4 || !crs) {
    return null;
  }
  const [minx, miny, maxx, maxy] = extent;
  if (
    minx === undefined ||
    miny === undefined ||
    maxx === undefined ||
    maxy === undefined ||
    ![minx, miny, maxx, maxy].every(Number.isFinite) ||
    minx > maxx ||
    miny > maxy
  ) {
    return null;
  }
  const code = crs.trim().toUpperCase();
  if (GEOGRAPHIC_CRS.has(code)) {
    return validGeographic(minx, miny, maxx, maxy)
      ? { west: minx, south: miny, east: maxx, north: maxy }
      : null;
  }
  if (MERCATOR_CRS.has(code)) {
    if (!validMercator(minx, miny, maxx, maxy)) {
      return null;
    }
    const southwest = mercatorToLngLat(minx, miny);
    const northeast = mercatorToLngLat(maxx, maxy);
    return validGeographic(southwest.lng, southwest.lat, northeast.lng, northeast.lat)
      ? {
          west: southwest.lng,
          south: southwest.lat,
          east: northeast.lng,
          north: northeast.lat,
        }
      : null;
  }
  return null;
}

export function paddedExtent(extent: GeographicExtent): GeographicExtent {
  let { west, south, east, north } = extent;
  if (east - west < MIN_SPAN_DEGREES) {
    const mid = (west + east) / 2;
    west = mid - MIN_SPAN_DEGREES / 2;
    east = mid + MIN_SPAN_DEGREES / 2;
  }
  if (north - south < MIN_SPAN_DEGREES) {
    const mid = (south + north) / 2;
    south = mid - MIN_SPAN_DEGREES / 2;
    north = mid + MIN_SPAN_DEGREES / 2;
  }
  return {
    west: Math.max(-180, west),
    south: Math.max(-90, south),
    east: Math.min(180, east),
    north: Math.min(90, north),
  };
}

function validGeographic(west: number, south: number, east: number, north: number): boolean {
  return west >= -180 && east <= 180 && south >= -90 && north <= 90 && west <= east && south <= north;
}

function validMercator(minx: number, miny: number, maxx: number, maxy: number): boolean {
  return (
    minx >= -MERCATOR_LIMIT &&
    maxx <= MERCATOR_LIMIT &&
    miny >= -MERCATOR_LIMIT &&
    maxy <= MERCATOR_LIMIT
  );
}

function mercatorToLngLat(x: number, y: number): { lng: number; lat: number } {
  return {
    lng: (x / MERCATOR_LIMIT) * 180,
    lat: (Math.atan(Math.sinh((y / MERCATOR_LIMIT) * Math.PI)) * 180) / Math.PI,
  };
}
