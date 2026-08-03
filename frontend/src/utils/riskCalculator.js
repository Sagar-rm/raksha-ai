import { RISK_LEVELS } from '../constants/disasterTypes';

export const getRiskLevel = (score) => {
  const level = RISK_LEVELS.find(l => score >= l.min && score <= l.max);
  return level || RISK_LEVELS[0];
};

export const getRiskColor = (score) => {
  return getRiskLevel(score).color;
};

export const formatJeevanScore = (score) => {
  return Math.round(score).toString().padStart(2, '0');
};

export const getTimeAgo = (dateString) => {
  const now = new Date();
  const date = new Date(dateString);
  const diffMs = now - date;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMs < 0) {
    // Future time
    const absMins = Math.abs(diffMins);
    const absHours = Math.abs(diffHours);
    if (absHours < 1) return `in ${absMins}m`;
    if (absHours < 24) return `in ${absHours}h`;
    return `in ${Math.abs(diffDays)}d`;
  }

  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  return `${diffDays}d ago`;
};

export const formatNumber = (num) => {
  if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
  if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
  return num.toString();
};

export const getDistance = (lat1, lng1, lat2, lng2) => {
  const R = 6371; // km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};
