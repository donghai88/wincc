import { Vector3 } from 'three';
import { TROUGH_MONITOR_POINTS } from '@/data/trough-monitor-points';

// 初版按 donghua.glb 归一化后的外壳尺寸和东华示意图描边。坐标为展示标定值，不参与温度计算。
// 两端标定外沿在 x=-6 与 x=6.91。现场以背面观察角度为准：画面左侧为一流 7 点，右侧为三流 12 点。
// 一流、三流测区和对应该端的通道视角绕两端中点对调，二流测区和点位编号不动。
const END_MIRROR_X = (-6 + 6.91) / 2;
type XYZ = [number, number, number];
function patch(normal: XYZ, corners: XYZ[]) {
  const vertices = corners.map((p) => new Vector3(...p));
  const center = vertices.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(vertices.length);
  return { normal: new Vector3(...normal).normalize(), center, vertices };
}
function rim(a: number, b: number, side = 1) {
  const z = (x: number) => (side < 0 ? -1.57 : 1.62 - Math.abs(x - 0.46) * 0.095);
  return patch(
    [0, 0, side],
    [
      [a, 3.82, z(a)],
      [b, 3.82, z(b)],
      [b, 4.68, z(b)],
      [a, 4.68, z(a)],
    ],
  );
}
function end(side: number, a: number, b: number) {
  const x = side < 0 ? -6 : 6.91;
  return patch(
    [side, 0, 0],
    [
      [x, 3.82, a],
      [x, 3.82, b],
      [x, 4.68, b],
      [x, 4.68, a],
    ],
  );
}
function wall(a: number, b: number, side = 1, low = 2.89, high = 3.77) {
  const z = (x: number) => (side < 0 ? -0.93 : 1 - Math.abs(x - 0.46) * 0.102);
  const edge = (x: number, y: number): XYZ => [x, y, z(x) + side * 0.295 * (y - 2.89)];
  return patch([0, -0.3, side], [edge(a, low), edge(b, low), edge(b, high), edge(a, high)]);
}
function floor(a: number, b: number, z1: number, z2: number) {
  return patch(
    [0, -1, 0],
    [
      [a, 2.82, z1],
      [b, 2.82, z1],
      [b, 2.82, z2],
      [a, 2.82, z2],
    ],
  );
}
function impact(a: number, b: number) {
  return patch(
    [0, -0.3, 1],
    [
      [a, 2.94, 2.15],
      [b, 2.94, 2.15],
      [b, 3.77, 2.41],
      [a, 3.77, 2.41],
    ],
  );
}

const faces: Record<number, ReturnType<typeof patch>[]> = {
  1: [end(-1, -1.54, -0.52)],
  2: [end(-1, -0.52, 1.01), rim(-5.99, -4.82)],
  3: [rim(-4.82, -3.55)],
  4: [wall(-5.42, -3.55)],
  5: [floor(-5.4, -4.65, -0.86, 0.38)],
  6: [floor(-4.65, -3.96, -0.86, 0.38)],
  7: [floor(-3.96, -3.48, -0.86, 0.38)],
  8: [rim(0.46, 2.75, -1)],
  9: [rim(-1.85, 0.46, -1)],
  10: [wall(-1.18, 2.01, -1, 3.35)],
  11: [wall(0.05, 0.98, -1, 2.89, 3.35)],
  12: [wall(-0.72, 0.05, -1, 2.89, 3.35)],
  13: [floor(-0.72, 0.05, -0.88, -0.39)],
  14: [floor(0.05, 0.98, -0.88, -0.39)],
  15: [wall(0.98, 2.01, -1, 2.89, 3.35)],
  16: [floor(-0.22, 1.14, 1.52, 2.09)],
  17: [floor(0.98, 2.01, -0.88, -0.39)],
  18: [floor(-0.32, 0.2, 0.74, 1.08)],
  19: [floor(-0.32, 0.2, 1.08, 1.52)],
  20: [floor(0.2, 1.23, 0.74, 1.52)],
  21: [impact(-0.33, 1.23)],
  22: [floor(0.46, 1.14, 0.22, 0.74)],
  23: [floor(-0.22, 0.46, 0.22, 0.74)],
  24: [floor(0.46, 1.14, -0.39, 0.22)],
  25: [floor(-0.22, 0.46, -0.39, 0.22)],
  26: [rim(4.44, 5.66)],
  27: [rim(5.66, 6.89), end(1, -1.54, 1.01)],
  28: [wall(4.44, 6.32)],
  29: [wall(4.4, 5.42, -1)],
  30: [wall(5.42, 6.32, -1)],
  31: [floor(5.86, 6.3, -0.86, 0.38)],
  // 三流包底仍按原图：loc2 = 33 在图纸右侧，loc3 = 34 在图纸左侧，32 在下。两端对调后只换端，不改本流内部左右。
  32: [floor(4.42, 5.16, -0.86, -0.23)],
  33: [floor(4.79, 5.16, -0.23, 0.38)],
  34: [floor(4.42, 4.79, -0.23, 0.38)],
  35: [floor(5.16, 5.51, -0.23, 0.38)],
  36: [floor(5.51, 5.86, -0.23, 0.38)],
  37: [floor(5.16, 5.86, -0.86, -0.23)],
};

function mirrorEndFace(face: ReturnType<typeof patch>) {
  const vertices = face.vertices.map(
    (point) => new Vector3(END_MIRROR_X * 2 - point.x, point.y, point.z),
  );
  const center = vertices
    .reduce((sum, point) => sum.add(point), new Vector3())
    .divideScalar(vertices.length);
  return {
    normal: new Vector3(-face.normal.x, face.normal.y, face.normal.z).normalize(),
    center,
    vertices,
  };
}

function onSiteEnd(id: number, patches: ReturnType<typeof patch>[]) {
  return id <= 7 || id >= 26 ? patches.map(mirrorEndFace) : patches;
}

export const regions = TROUGH_MONITOR_POINTS.map((p) => {
  const id = Number(p.locationId.slice(4));
  return {
    ...p,
    faces: onSiteEnd(id, faces[id]),
  };
});

function mirrorEndView(view: [XYZ, XYZ, number]): [XYZ, XYZ, number] {
  const [target, direction, span] = view;
  return [
    [END_MIRROR_X * 2 - target[0], target[1], target[2]],
    [-direction[0], direction[1], direction[2]],
    span,
  ];
}

// 观察方向分别对应端面、侧壁、底面。视距随画布宽高比调整。通道 1、2、8–11 随两端测区对调。
const calibratedViews: [XYZ, XYZ, number][] = [
  [[0.46, 3.7, 0], [0.12, 0.24, 1], 16],
  [[-5, 3.8, 0], [-0.92, 0.35, 1], 6],
  [[-4.43, 2.8, -0.2], [0, -1, 0.15], 4],
  [[0.45, 3.8, -1.25], [0, -0.17, -1], 6.6],
  [[0.12, 3.18, -0.7], [0, -0.8, -1], 4.4],
  [[0.85, 3, 0.5], [0.05, -1, -0.45], 5.8],
  [[0.45, 3.1, 1.5], [0, -1, 0.59], 4.6],
  [[0.46, 2.82, 0.18], [0, -1, -0.13], 3.2],
  [[5.55, 3.8, 0], [0.83, 0.25, 1], 6],
  [[5.4, 3.2, -0.3], [0.23, -0.9, -1], 5.2],
  [[4.79, 2.82, -0.23], [0, -1, 0.12], 3.2],
  [[5.51, 2.82, -0.23], [0, -1, 0.12], 3.2],
];

export const views = calibratedViews.map((view, slot) =>
  slot === 1 || slot === 2 || slot >= 8 ? mirrorEndView(view) : view,
);
