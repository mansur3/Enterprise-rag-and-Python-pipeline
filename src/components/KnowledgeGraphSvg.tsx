import React from 'react';
import type { GraphEdge, GraphNode } from '../types/rag';

interface KnowledgeGraphSvgProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  highlightedNodeIds?: Set<string>;
}

const TYPE_COLORS: Record<GraphNode['type'], { fill: string; stroke: string; text: string }> = {
  Compound: { fill: '#EFF6FF', stroke: '#1D4ED8', text: '#1E3A8A' },
  Asset: { fill: '#EFF6FF', stroke: '#1D4ED8', text: '#1E3A8A' },
  Trial: { fill: '#F0FDF4', stroke: '#15803D', text: '#14532D' },
  Component: { fill: '#F0FDF4', stroke: '#15803D', text: '#14532D' },
  Publication: { fill: '#F8FAFC', stroke: '#475569', text: '#0F172A' },
  Supplier: { fill: '#FFFBEB', stroke: '#B45309', text: '#78350F' },
  Incident: { fill: '#FEF2F2', stroke: '#B91C1C', text: '#7F1D1D' },
  Regulation: { fill: '#F8FAFC', stroke: '#334155', text: '#0F172A' },
  Patent: { fill: '#F8FAFC', stroke: '#64748B', text: '#1E293B' },
};

export const KnowledgeGraphSvg: React.FC<KnowledgeGraphSvgProps> = ({
  nodes,
  edges,
  highlightedNodeIds,
}) => {
  if (!nodes.length) return null;

  const width = 680;
  const height = 280;
  const cx = width / 2;
  const cy = height / 2;

  // Deterministic radial layout: first node centered, remaining arranged cleanly in an ellipse
  const coords = new Map<string, { x: number; y: number }>();
  nodes.forEach((node, idx) => {
    if (idx === 0) {
      coords.set(node.id, { x: cx, y: cy });
    } else {
      const angle = ((idx - 1) / Math.max(1, nodes.length - 1)) * Math.PI * 2 - Math.PI / 2;
      const rx = 228;
      const ry = 96;
      coords.set(node.id, {
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
      });
    }
  });

  return (
    <div className="w-full overflow-x-auto border border-slate-200 rounded-lg bg-slate-50/60 p-3">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto min-w-[560px]"
        role="img"
        aria-label="Enterprise Knowledge Graph Topology"
      >
        <defs>
          <marker
            id="kg-arrow"
            viewBox="0 0 10 10"
            refX="22"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#94A3B8" />
          </marker>
          <marker
            id="kg-arrow-active"
            viewBox="0 0 10 10"
            refX="22"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#1D4ED8" />
          </marker>
        </defs>

        {edges.map((edge, idx) => {
          const from = coords.get(edge.from);
          const to = coords.get(edge.to);
          if (!from || !to) return null;
          const isHighlighted =
            !highlightedNodeIds ||
            (highlightedNodeIds.has(edge.from) && highlightedNodeIds.has(edge.to));
          const midX = (from.x + to.x) / 2;
          const midY = (from.y + to.y) / 2;

          return (
            <g key={`${edge.from}-${edge.to}-${idx}`} opacity={isHighlighted ? 1 : 0.3}>
              <line
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke={isHighlighted && highlightedNodeIds ? '#1D4ED8' : '#94A3B8'}
                strokeWidth={isHighlighted && highlightedNodeIds ? 1.8 : 1.2}
                markerEnd={isHighlighted && highlightedNodeIds ? 'url(#kg-arrow-active)' : 'url(#kg-arrow)'}
              />
              <rect
                x={midX - 54}
                y={midY - 9}
                width={108}
                height={18}
                rx={3}
                fill="#FFFFFF"
                stroke="#E2E8F0"
                strokeWidth={0.8}
              />
              <text
                x={midX}
                y={midY + 3}
                textAnchor="middle"
                fontSize="8.5"
                fontFamily="JetBrains Mono, monospace"
                fill="#475569"
              >
                {edge.relation}
              </text>
            </g>
          );
        })}

        {nodes.map((node) => {
          const pt = coords.get(node.id);
          if (!pt) return null;
          const style = TYPE_COLORS[node.type] ?? TYPE_COLORS.Publication;
          const isHighlighted = !highlightedNodeIds || highlightedNodeIds.has(node.id);

          return (
            <g key={node.id} opacity={isHighlighted ? 1 : 0.35}>
              <rect
                x={pt.x - 74}
                y={pt.y - 22}
                width={148}
                height={44}
                rx={6}
                fill={style.fill}
                stroke={style.stroke}
                strokeWidth={isHighlighted && highlightedNodeIds ? 2 : 1.25}
              />
              <text
                x={pt.x}
                y={pt.y - 5}
                textAnchor="middle"
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
                fill={style.stroke}
              >
                {node.type}
              </text>
              <text
                x={pt.x}
                y={pt.y + 11}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="600"
                fontFamily="DM Sans, sans-serif"
                fill={style.text}
              >
                {node.label.length > 21 ? `${node.label.slice(0, 20)}…` : node.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
