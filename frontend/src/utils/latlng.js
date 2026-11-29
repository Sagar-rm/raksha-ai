export const isValidLatLng = (lat, lng) => {
  if (lat == null || lng == null) return false;
  const nLat = Number(lat);
  const nLng = Number(lng);
  return Number.isFinite(nLat) && Number.isFinite(nLng)
    && nLat >= -90 && nLat <= 90 && nLng >= -180 && nLng <= 180;
};
