'use client';

import { useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Vector3 } from 'three';
import type { OrbitControls } from 'three-stdlib';
import { regions, views } from './donghua-regions';

export type RegionFocus = { slot: number; id?: string };
export type Reading = { id: string; locationName: string; temperature?: number; isAlarm: boolean };

export function RegionLabels({
  overlay,
  rows,
  focus,
}: {
  overlay: RefObject<SVGSVGElement | null>;
  rows: Reading[];
  focus: RegionFocus;
}) {
  return (
    <svg
      ref={overlay}
      aria-label="测温区域标注"
      width="100%"
      height="100%"
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}
    >
      <defs>
        <marker
          id="zoneArrow"
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto"
        >
          <path d="M0 0 L10 5 L0 10 L2 5 Z" fill="#55deff" />
        </marker>
      </defs>
      {regions.map((region, i) => {
        const row = rows[i];
        const active = focus.id === region.locationId;
        const color = row.isAlarm ? '#ff784d' : active ? '#ffcc65' : '#55deff';
        return (
          <g key={row.id} data-zone={row.id} visibility="hidden">
            {region.faces.map((_, index) => (
              <g key={index}>
                <polygon
                  stroke={color}
                  strokeWidth={active ? 2.6 : 1.45}
                  fill={color}
                  fillOpacity={active || row.isAlarm ? 0.28 : 0.055}
                />
                <path fill="none" stroke={color} strokeWidth="1.5" markerEnd="url(#zoneArrow)" />
                <circle r="3" fill={color} stroke="#06131e" />
              </g>
            ))}
            <g>
              <rect
                x="-63"
                y="-23"
                width="126"
                height="46"
                rx="7"
                fill="#071623"
                fillOpacity=".96"
                stroke={color}
                strokeOpacity=".78"
              />
              <text x="-54" y="-5" fill="#f0f8ff" fontSize="12" fontWeight="600">
                {row.locationName.length > 9 ? row.locationName.slice(0, 8) + '…' : row.locationName}
              </text>
              <text x="-54" y="14" fill="#98b6cb" fontSize="11">
                {row.id}
              </text>
              <text
                x="54"
                y="14"
                textAnchor="end"
                fontWeight="bold"
                fill={row.isAlarm ? color : '#59f0d3'}
                fontSize="13"
              >
                {row.temperature == null ? '--' : row.temperature.toFixed(1)}°C
              </text>
            </g>
          </g>
        );
      })}
    </svg>
  );
}

// 在相机更新后投影模型坐标，避免拖动时每帧触发 React 重渲染。
export function ProjectRegions({
  overlay,
  focus,
}: {
  overlay: RefObject<SVGSVGElement | null>;
  focus: RegionFocus;
}) {
  const previous = useRef<{ focus: RegionFocus; aspect: number } | null>(null);
  const lastMatrix = useRef('');
  useFrame(({ camera, controls, size: { width: w, height: h } }) => {
    const svg = overlay.current;
    if (!svg || !controls || !w || !h) return;
    const orbit = controls as OrbitControls;
    const aspect = w / h;
    if (previous.current?.focus !== focus || previous.current.aspect !== aspect) {
      const [target, direction, span] = views[focus.slot];
      orbit.target.set(...target);
      const distance = span / (0.768 * Math.min(aspect, 1.65));
      camera.position.copy(orbit.target).addScaledVector(new Vector3(...direction).normalize(), distance);
      orbit.update();
      previous.current = { focus, aspect };
      lastMatrix.current = '';
    }
    camera.updateMatrixWorld();
    const key = camera.matrixWorld.elements.join(',') + ':' + w + ':' + h;
    if (lastMatrix.current === key) return;
    lastMatrix.current = key;
    const screen = (v: Vector3) => {
      const p = v.clone().project(camera);
      return { x: ((p.x + 1) * w) / 2, y: ((1 - p.y) * h) / 2, z: p.z };
    };
    const visible = regions.flatMap((region, i) => {
      const group = svg.children[i + 1];
      group.setAttribute('visibility', 'hidden');
      if (focus.slot && region.slot !== focus.slot) return [];
      const anchors = region.faces.flatMap((face, j) => {
        const node = group.children[j];
        const p = screen(face.center);
        const facing = face.normal.dot(camera.position.clone().sub(face.center).normalize());
        const show = facing > 0.07 && Math.abs(p.z) < 1 && p.x > 0 && p.x < w && p.y > 0 && p.y < h;
        node.setAttribute('display', show ? 'inline' : 'none');
        if (!show) return [];
        node.children[0].setAttribute(
          'points',
          face.vertices
            .map((v) => {
              const q = screen(v);
              return q.x + ',' + q.y;
            })
            .join(' '),
        );
        node.children[2].setAttribute('cx', String(p.x));
        node.children[2].setAttribute('cy', String(p.y));
        return [{ ...p, node }];
      });
      if (!anchors.length) return [];
      group.setAttribute('visibility', 'visible');
      return [{ group, anchors, x: anchors[0].x, y: anchors[0].y }];
    });
    // 上下两侧分别按投影横坐标排列，窄屏自动分行。
    const columns = Math.max(1, Math.floor((w - 12) / 134));
    for (const top of [true, false]) {
      const items = visible.filter((p) => p.y < h / 2 === top).sort((a, b) => a.x - b.x);
      // 全景中优先保留分界线，标签最多两排，通道视角保留所有标签。
      const capacity = focus.slot ? items.length : Math.min(items.length, columns * 2);
      const bands = Math.ceil(capacity / columns);

      items.forEach(({ group, anchors }, i) => {
        const band = i % bands;
        const n = capacity;
        const showLabel = i < capacity;
        group.lastElementChild!.setAttribute('display', showLabel ? 'inline' : 'none');
        for (const a of anchors) a.node.children[1].setAttribute('display', showLabel ? 'inline' : 'none');
        if (!showLabel) return;
        const x = 72 + (w - 144) * (n === 1 ? 0.5 : i / (n - 1));
        const y = top ? Math.max(91, h * 0.155) + band * 53 : h - Math.max(92, h * 0.155) - band * 53;
        const label = group.lastElementChild!;
        label.setAttribute('transform', `translate(${x},${y})`);
        for (const a of anchors) {
          const dx = a.x - x,
            dy = a.y - y;
          const scale = Math.max(Math.abs(dx) / 66, Math.abs(dy) / 26, 1);
          a.node.children[1].setAttribute('d', `M${a.x} ${a.y} L${x + dx / scale} ${y + dy / scale}`);
        }
      });
    }
  });
  return null;
}
