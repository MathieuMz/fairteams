"use client";

import type { Player } from "@/lib/types";
import type { UnmetConstraint } from "./helpers";
import { RELATION_LABELS, RELATION_KIND } from "./helpers";

type Props = {
  player: Player;
  unmet: UnmetConstraint[];
  onClose: () => void;
};

export default function UnmetConstraintsModal({ player, unmet, onClose }: Props) {
  return (
    <div
      className="fixed inset-0 flex items-center justify-center z-50 p-4"
      style={{ background: "rgba(28,43,34,0.45)" }}
    >
      <div
        className="rounded-xl w-full max-w-sm max-h-[85vh] flex flex-col"
        style={{ background: "var(--bg)" }}
      >
        <div className="flex items-center justify-between p-5 pb-3 flex-shrink-0">
          <div>
            <h2 className="font-semibold">Contraintes non respectées</h2>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              {player.firstName} {player.lastName}
            </p>
          </div>
          <button onClick={onClose} className="text-xl leading-none px-2" style={{ color: "var(--text-muted)" }}>
            ×
          </button>
        </div>

        <div className="px-5 pb-5 flex-1 min-h-0 overflow-y-auto">
          <div
            className="rounded-xl border"
            style={{ background: "var(--surface)", borderColor: "var(--border)" }}
          >
            {unmet.map(({ constraint: c, other }, i) => {
              const kind = RELATION_KIND[c.type];
              return (
                <div
                  key={c.id}
                  className="flex items-center gap-2 px-4 py-3 text-sm"
                  style={{
                    borderBottom: i < unmet.length - 1 ? `1px solid var(--border)` : undefined,
                  }}
                >
                  <span
                    className="px-1.5 py-0.5 rounded font-medium flex-shrink-0"
                    style={
                      kind === "hard"
                        ? { background: "var(--accent-tint)", color: "var(--accent-dark)" }
                        : { background: "var(--warn-tint)", color: "var(--warn)" }
                    }
                  >
                    {RELATION_LABELS[c.type]}
                  </span>
                  <span>{other.firstName} {other.lastName}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
