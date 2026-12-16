// 东华点位表。每行显式指定起始编号，改名不改变摄像机与测点的绑定。
const groups: [string, string, number, string[]][] = [
  ['一流', '192.168.1.12', 1, ['渣线1', '渣线2', '渣线3', '包壁1']],
  ['一流', '198.168.1.21', 5, ['包底1', '包底2', '包底3']],
  ['二流', '192.168.1.11', 8, ['渣线1', '渣线2', '包壁1']],
  ['二流', '192.168.1.19', 11, ['包壁2', '包壁3', '包底2', '包底1']],
  ['二流', '192.168.1.23', 15, ['包壁4', '包底3', '包底4']],
  ['二流', '192.168.1.17', 18, ['包底5', '包底6', '包底7', '冲击区']],
  ['二流', '192.168.1.22', 22, ['冲击区2', '冲击区3', '包底8', '包底9']],
  ['三流', '192.168.1.13', 26, ['渣线1', '渣线2', '包壁1']],
  ['三流', '192.168.1.20', 29, ['包壁2', '包壁3', '包底1']],
  ['三流', '192.168.1.14', 32, ['包底2', '包底3', '包底4']],
  ['三流', '192.168.1.18', 35, ['包底5', '包底6', '包底7']],
];

export const DONGHUA_CAMERAS = groups.map(([flow, ip, start, labels], index) => ({
  flow,
  ip,
  slot: index + 1,
  points: labels.map((label, offset) => ({
    locationId: `loc_${start + offset}`,
    locationName: `${flow}·${label}`,
    slot: index + 1,
  })),
}));

export const TROUGH_MONITOR_POINTS = DONGHUA_CAMERAS.flatMap((camera) => camera.points);
export type TroughMonitorPoint = (typeof TROUGH_MONITOR_POINTS)[number];

const pointsById = new Map(TROUGH_MONITOR_POINTS.map((point) => [point.locationId, point]));

export function normalizeTroughLocationId(locationId: string) {
  return locationId
    .trim()
    .toLowerCase()
    .replace(/^loc_0+/, 'loc_');
}

export function getTroughMonitorPoint(locationId?: string | null) {
  if (!locationId) return null;
  return pointsById.get(normalizeTroughLocationId(locationId)) ?? null;
}

interface TroughLocationRef {
  locationId: string;
  locationName: string;
}

/** 告警目前仍只带显示名。先对初始名称，再对已经改名的实时点。 */
export function resolveTroughAlarmLocationId(
  locationName: string | null | undefined,
  livePoints: readonly TroughLocationRef[] = [],
) {
  const name = locationName?.trim() ?? '';
  if (!name) return '';

  const catalogPoint = TROUGH_MONITOR_POINTS.find((point) => point.locationName === name);
  if (catalogPoint) return catalogPoint.locationId;

  const livePoint = livePoints.find((point) => point.locationName.trim() === name);
  return getTroughMonitorPoint(livePoint?.locationId)?.locationId ?? '';
}
