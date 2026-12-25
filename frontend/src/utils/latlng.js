export const isValidLatLng = (lat, lng) => {
  if ([lat, lng].some(v => !['number', 'string'].includes(typeof v) || !String(v).trim())) return false;
  const nLat = Number(lat);
  const nLng = Number(lng);
  return Number.isFinite(nLat) && Number.isFinite(nLng)
    && nLat >= -90 && nLat <= 90 && nLng >= -180 && nLng <= 180;
};

/**
 * Calculate a center point from an array of [lat, lng] coordinates.
 * Returns the centroid of the bounding box.
 */
export const calculateBoundsCenter = (coords) => {
  if (!coords || coords.length === 0) return null;
  
  let minLat = 90, maxLat = -90;
  let minLng = 180, maxLng = -180;
  
  for (const [lat, lng] of coords) {
    if (isValidLatLng(lat, lng)) {
      minLat = Math.min(minLat, lat);
      maxLat = Math.max(maxLat, lat);
      minLng = Math.min(minLng, lng);
      maxLng = Math.max(maxLng, lng);
    }
  }
  
  // If no valid coords found
  if (minLat === 90) return null;
  
  return [(minLat + maxLat) / 2, (minLng + maxLng) / 2];
};
