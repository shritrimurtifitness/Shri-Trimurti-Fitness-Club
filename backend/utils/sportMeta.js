const pool = require('../config/db');
const cache = require('../config/cache');

const SPORT_EMOJI_RULES = [
  { keywords: ['cricket', 'box'], emoji: '🏏' },
  { keywords: ['football', 'soccer', 'futsal'], emoji: '⚽' },
  { keywords: ['volleyball', 'volley'], emoji: '🏐' },
  { keywords: ['badminton', 'shuttle'], emoji: '🏸' },
  { keywords: ['table tennis', 'table_tennis', 'ping pong', 'pickleball'], emoji: '🏓' },
  { keywords: ['tennis'], emoji: '🎾' },
  { keywords: ['snooker', 'pool', 'billiard'], emoji: '🎱' },
  { keywords: ['basketball', 'basket'], emoji: '🏀' },
  { keywords: ['swim'], emoji: '🏊' },
  { keywords: ['gym', 'fitness', 'crossfit'], emoji: '🏋️' },
  { keywords: ['hockey'], emoji: '🏑' },
  { keywords: ['kabaddi'], emoji: '🤼' },
];

const SPORT_ALIASES = {
  cricket: ['cricket', 'box'],
  football: ['football', 'soccer', 'futsal'],
  volleyball: ['volleyball', 'volley'],
  badminton: ['badminton', 'shuttle'],
  snooker: ['snooker', 'pool', 'billiard'],
  pickleball: ['pickleball', 'pickle'],
  'table tennis': ['table tennis', 'table_tennis', 'ping pong'],
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(val) {
  return typeof val === 'string' && UUID_REGEX.test(val.trim());
}

/**
 * Resolves a sport emoji from a facility object or facility_type/name string.
 */
function getSportEmoji(turfOrType) {
  const raw = typeof turfOrType === 'string'
    ? turfOrType
    : (turfOrType?.facility_type || turfOrType?.name || '');
  const lower = raw.toLowerCase();
  for (const rule of SPORT_EMOJI_RULES) {
    if (rule.keywords.some((kw) => lower.includes(kw))) {
      return rule.emoji;
    }
  }
  return '🏟️';
}

/**
 * Formats a clean human-readable display name for a facility/sport.
 */
function getSportDisplayName(turfOrType) {
  if (!turfOrType) return 'Sports Turf';
  if (typeof turfOrType === 'string') {
    const clean = turfOrType.replace(/[_-]+/g, ' ').trim();
    const capitalized = clean.charAt(0).toUpperCase() + clean.slice(1);
    const lower = clean.toLowerCase();
    if (lower === 'cricket' || lower === 'football') return `${capitalized} Turf`;
    return capitalized || 'Sports Turf';
  }
  const baseName = (turfOrType.name || turfOrType.facility_type || 'Sports').trim();
  const lower = baseName.toLowerCase();
  if ((lower === 'cricket' || lower === 'football') && !lower.includes('turf')) {
    return `${baseName} Turf`;
  }
  return baseName;
}

/**
 * Returns normalized display metadata for any facility record or sport string.
 */
function getSportMeta(turfOrType) {
  if (typeof turfOrType === 'string') {
    return {
      turfId: null,
      facilityType: turfOrType,
      name: turfOrType.replace(/[_-]+/g, ' ').trim(),
      displayName: getSportDisplayName(turfOrType),
      emoji: getSportEmoji(turfOrType),
    };
  }
  return {
    turfId: turfOrType?.id || null,
    facilityType: turfOrType?.facility_type || 'sports',
    name: turfOrType?.name || turfOrType?.facility_type || 'Sports',
    displayName: getSportDisplayName(turfOrType),
    emoji: getSportEmoji(turfOrType),
  };
}

/**
 * Fetches all currently active facilities from cache or Neon DB.
 * Uses the same 'facilities:active' cache key invalidated by routes/facilities.js.
 */
async function getActiveFacilities() {
  try {
    const cached = await cache.get('facilities:active');
    if (Array.isArray(cached) && cached.length > 0) {
      return cached;
    }
  } catch {
    // Ignore cache read error and fallback to DB
  }

  const res = await pool.query(
    'SELECT * FROM turfs WHERE is_active = true ORDER BY created_at ASC'
  );
  try {
    await cache.set('facilities:active', res.rows, 300);
  } catch {
    // Ignore cache write error
  }
  return res.rows;
}

/**
 * Resolves an active facility by UUID id, exact facility_type, or partial name/type match.
 */
async function findFacilityByRef(ref, facilities = null) {
  if (!ref) return null;
  const list = facilities || await getActiveFacilities();
  const clean = String(ref).trim();
  const lower = clean.toLowerCase();

  if (isUuid(clean)) {
    const byId = list.find((f) => f.id === clean);
    if (byId) return byId;
  }

  const exactType = list.find((f) => (f.facility_type || '').toLowerCase() === lower);
  if (exactType) return exactType;

  const exactName = list.find((f) => (f.name || '').toLowerCase() === lower);
  if (exactName) return exactName;

  return list.find((f) =>
    (f.facility_type || '').toLowerCase().includes(lower) ||
    (f.name || '').toLowerCase().includes(lower)
  ) || null;
}

/**
 * Matches free-text customer input against any active sport facility or known alias.
 */
function detectSportFromText(normalizedText, facilities = []) {
  if (!normalizedText || !facilities.length) return null;
  const t = normalizedText.toLowerCase();

  for (const f of facilities) {
    const fType = (f.facility_type || '').toLowerCase().replace(/[_-]+/g, ' ').trim();
    const fName = (f.name || '').toLowerCase().trim();
    if ((fType && t.includes(fType)) || (fName && t.includes(fName))) {
      return f;
    }
    const aliases = SPORT_ALIASES[fType] || [];
    if (aliases.some((alias) => t.includes(alias))) {
      return f;
    }
  }

  return null;
}

module.exports = {
  isUuid,
  getSportEmoji,
  getSportDisplayName,
  getSportMeta,
  getActiveFacilities,
  findFacilityByRef,
  detectSportFromText,
};
