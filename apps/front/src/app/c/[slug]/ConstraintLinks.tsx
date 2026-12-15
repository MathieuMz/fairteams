"use client";

import { useLayoutEffect, useState, type RefObject } from "react";
import type { Constraint, Player } from "@/lib/types";
import { RELATION_KIND, RELATION_LABELS, fullName } from "./helpers";

type Props = {
  containerRef: RefObject<HTMLDivElement | null>;
  players: Player[];
  constraints: Constraint[];
  // Joueur survolé : ses liens restent nets, les autres sont estompés.
  focusId: string | null;
  onlyUnmet: boolean;
};

type Link = {
  id: string;
  type: string;
  d: string;
  color: string;
  dashed: boolean;
  satisfied: boolean;
  focused: boolean;
  title: string;
};

// Écart entre le bord de la ligne joueur et le départ du trait.
const PAD = 6;

const TYPES = ["doit", "veut", "ne_veut_pas", "ne_doit_pas"] as const;

function colorFor(type: string): string {
  return type.startsWith("ne") ? "var(--danger)" : "var(--accent)";
}

function isSatisfied(c: Constraint, p1: Player, p2: Player): boolean {
  const sameTeam = p1.team === p2.team;
  const wantSame = c.type === "doit" || c.type === "veut";
  return wantSame ? sameTeam : !sameTeam;
}

// Calque SVG dessiné par-dessus la grille des équipes. Chaque ligne joueur
// porte un attribut data-player-id ; on relit leurs positions dans le DOM.
export default function ConstraintLinks({
  containerRef,
  players,
  constraints,
  focusId,
  onlyUnmet,
}: Props) {
  const [links, setLinks] = useState<Link[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    function compute() {
      if (!container) return;
      const origin = container.getBoundingClientRect();
      const rects = new Map<string, DOMRect>();
      container
        .querySelectorAll<HTMLElement>("[data-player-id]")
        .forEach((el) => rects.set(el.dataset.playerId!, el.getBoundingClientRect()));

      const byId = new Map(players.map((p) => [p.id, p]));
      const next: Link[] = [];
      for (const c of constraints) {
        const p1 = byId.get(c.player1Id);
        const p2 = byId.get(c.player2Id);
        const r1 = rects.get(c.player1Id);
        const r2 = rects.get(c.player2Id);
        // Seuls les joueurs affectés (donc visibles dans une carte) sont reliés.
        if (!p1 || !p2 || !r1 || !r2 || p1.team === null || p2.team === null) continue;
        const satisfied = isSatisfied(c, p1, p2);
        if (onlyUnmet && satisfied) continue;

        const y1 = r1.top + r1.height / 2 - origin.top;
        const y2 = r2.top + r2.height / 2 - origin.top;
        let d: string;
        if (p1.team === p2.team || Math.abs(r1.left - r2.left) < 4) {
          // Même carte / même colonne : arc qui sort par la droite.
          const x = Math.max(r1.right, r2.right) - origin.left + PAD;
          // Le parent scrolle (overflow) : l'arc doit rester dans la grille,
          // qui réserve une marge à droite (pr-12) quand les liens sont visibles.
          const room = Math.max(12, origin.width - 4 - x);
          const bulge = Math.min(44, room, 18 + Math.abs(y2 - y1) / 4);
          d = `M ${x} ${y1} C ${x + bulge} ${y1}, ${x + bulge} ${y2}, ${x} ${y2}`;
        } else {
          // Cartes différentes : on part du bord tourné vers l'autre carte.
          const leftToRight = r1.left < r2.left;
          const x1 = (leftToRight ? r1.right + PAD : r1.left - PAD) - origin.left;
          const x2 = (leftToRight ? r2.left - PAD : r2.right + PAD) - origin.left;
          const k = Math.max(30, Math.abs(x2 - x1) / 2.5);
          const c1 = leftToRight ? x1 + k : x1 - k;
          const c2 = leftToRight ? x2 - k : x2 + k;
          d = `M ${x1} ${y1} C ${c1} ${y1}, ${c2} ${y2}, ${x2} ${y2}`;
        }

        next.push({
          id: c.id,
          type: c.type,
          d,
          color: colorFor(c.type),
          dashed: RELATION_KIND[c.type] === "soft",
          satisfied,
          focused: focusId === null || c.player1Id === focusId || c.player2Id === focusId,
          title: `${fullName(p1)} ${RELATION_LABELS[c.type]} ${fullName(p2)} — ${
            satisfied ? "respectée" : "non respectée"
          }`,
        });
      }
      setLinks(next);
      setSize({ w: container.scrollWidth, h: container.scrollHeight });
    }

    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(container);
    return () => ro.disconnect();
  }, [containerRef, players, constraints, focusId, onlyUnmet]);

  return (
    <svg
      className="absolute inset-0 pointer-events-none"
      width={size.w}
      height={size.h}
      style={{ overflow: "visible", zIndex: 10 }}
      aria-hidden
    >
      <defs>
        {TYPES.map((t) => (
          <marker
            key={t}
            id={`ft-arrow-${t}`}
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerUnits="userSpaceOnUse"
            markerWidth="8"
            markerHeight="8"
            orient="auto-start-reverse"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" style={{ fill: colorFor(t) }} />
          </marker>
        ))}
      </defs>
      {/* Respectées d'abord, non respectées au-dessus. */}
      {[...links]
        .sort((a, b) => Number(b.satisfied) - Number(a.satisfied))
        .map((l) => (
            <path
              key={l.id}
              d={l.d}
              fill="none"
              markerEnd={`url(#ft-arrow-${l.type})`}
              strokeDasharray={l.dashed ? "5 4" : undefined}
              strokeLinecap="round"
              style={{
                stroke: l.color,
                strokeWidth: l.satisfied ? 1.5 : 2.5,
                opacity: !l.focused ? 0.08 : l.satisfied ? 0.45 : 0.95,
                transition: "opacity 120ms",
              }}
            >
              <title>{l.title}</title>
            </path>
        ))}
    </svg>
  );
}

export function ConstraintLegend() {
  const items: { type: string; label: string }[] = [
    { type: "doit", label: "doit jouer avec" },
    { type: "veut", label: "veut jouer avec" },
    { type: "ne_veut_pas", label: "ne veut pas" },
    { type: "ne_doit_pas", label: "ne doit pas" },
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs" style={{ color: "var(--text-2)" }}>
      {items.map((it) => (
        <span key={it.type} className="flex items-center gap-1.5">
          <svg width="26" height="8" aria-hidden>
            <line
              x1="1"
              y1="4"
              x2="25"
              y2="4"
              strokeDasharray={RELATION_KIND[it.type] === "soft" ? "5 4" : undefined}
              style={{ stroke: colorFor(it.type), strokeWidth: 2 }}
            />
          </svg>
          {it.label}
        </span>
      ))}
      <span style={{ color: "var(--text-muted)" }}>
        Trait épais = non respectée · survoler un joueur pour isoler ses liens
      </span>
    </div>
  );
}
