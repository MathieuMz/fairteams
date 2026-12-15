"use client";

import { useRef, useState } from "react";
import Papa from "papaparse";
import type { Player, Competition, Constraint } from "@/lib/types";
import { computeTeamStats, unmetConstraintsAsRequester } from "./helpers";
import { api } from "@/lib/api";
import UnmetConstraintsModal from "./UnmetConstraintsModal";
import ConstraintLinks, { ConstraintLegend } from "./ConstraintLinks";

function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
      <span style={{ color: "var(--text-2)" }}>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className="relative w-9 h-5 rounded-full transition-colors flex-shrink-0"
        style={{ background: checked ? "var(--accent)" : "var(--border)" }}
      >
        <span
          className="absolute top-0.5 left-0.5 w-4 h-4 rounded-full transition-transform"
          style={{
            background: "var(--surface)",
            transform: checked ? "translateX(16px)" : "translateX(0)",
          }}
        />
      </button>
    </label>
  );
}

type Props = {
  players: Player[];
  competition: Competition;
  constraints: Constraint[];
  onRebalance: () => void;
  onReshuffle: () => void;
  onUpdated: () => void;
};

export default function TabTeams({
  players,
  competition,
  constraints,
  onRebalance,
  onReshuffle,
  onUpdated,
}: Props) {
  const [showPlayers, setShowPlayers] = useState(true);
  const [unmetFor, setUnmetFor] = useState<Player | null>(null);
  const [showConstraints, setShowConstraints] = useState(false);
  const [onlyUnmet, setOnlyUnmet] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  // Les liens s'ancrent sur les lignes joueurs : elles doivent être visibles.
  const linksVisible = showConstraints && showPlayers && constraints.length > 0;

  async function assignCaptain(playerId: string, team: number) {
    try {
      await api.updatePlayer(competition.slug, playerId, { team });
      onUpdated();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Erreur lors de l'assignation");
    }
  }

  function exportCsv() {
    const rows = [...players]
      .sort((a, b) => {
        const ta = a.team ?? Infinity;
        const tb = b.team ?? Infinity;
        if (ta !== tb) return ta - tb;
        return a.gender.localeCompare(b.gender);
      })
      .map((p) => ({
        equipe: p.team !== null ? `Équipe ${p.team + 1}` : "",
        prenom: p.firstName,
        nom: p.lastName,
        sexe: p.gender,
        capitaine: p.isCaptain ? "Capitaine" : "",
      }));
    const csv = Papa.unparse(rows, {
      delimiter: ";",
      header: false
    });
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `equipes-${competition.slug}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!players.length) {
    return (
      <div className="text-center py-16">
        <h3 className="font-semibold mb-1">Aucun joueur pour l&apos;instant</h3>
        <p className="text-sm mb-4" style={{ color: "var(--text-2)" }}>
          Importez un fichier CSV pour commencer, ou testez avec des données
          fictives.
        </p>
      </div>
    );
  }

  const unassignedCaptains = players.filter(
    (p) => p.isCaptain && p.team === null,
  );
  const c = competition;

  return (
    <div>
      <div className="flex flex-wrap justify-between gap-2 mb-4">
        <div className="flex gap-2">
          <button
            onClick={onRebalance}
            className="rounded-lg px-4 py-2 text-sm font-medium text-white"
            style={{ background: "var(--accent)" }}
          >
            Améliorer
          </button>
          <button
            onClick={onReshuffle}
            className="rounded-lg border px-4 py-2 text-sm font-medium"
            style={{
              borderColor: "var(--border)",
              background: "var(--surface)",
              color: "var(--text)",
            }}
          >
            Recommencer
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Switch label="Voir joueurs" checked={showPlayers} onChange={setShowPlayers} />
          {constraints.length > 0 && (
            <Switch
              label="Voir contraintes"
              checked={showConstraints}
              onChange={(v) => {
                setShowConstraints(v);
                if (v) setShowPlayers(true);
              }}
            />
          )}
          <button
            onClick={exportCsv}
            className="rounded-lg border px-4 py-2 text-sm font-medium"
            style={{
              borderColor: "var(--border)",
              background: "var(--surface)",
              color: "var(--text)",
            }}
          >
            Exporter en CSV
          </button>
        </div>
      </div>

      {unassignedCaptains.length > 0 && (
        <div
          className="rounded-xl border p-5 mb-4"
          style={{ background: "var(--surface)", borderColor: "var(--border)" }}
        >
          <p
            className="text-xs font-semibold uppercase tracking-wider mb-3"
            style={{ color: "var(--text-muted)" }}
          >
            Capitaines à assigner
          </p>
          {unassignedCaptains.map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between py-2 gap-3"
            >
              <span className="text-sm">
                {p.firstName} {p.lastName}{" "}
                <span
                  className="text-xs font-mono"
                  style={{ color: "var(--text-2)" }}
                >
                  · niveau {p.level}
                </span>
              </span>
              <select
                onChange={(e) =>
                  e.target.value &&
                  assignCaptain(p.id, parseInt(e.target.value))
                }
                className="rounded-lg border px-2 py-1 text-sm"
                style={{
                  borderColor: "var(--border)",
                  background: "var(--surface)",
                  color: "var(--text)",
                }}
              >
                <option value="">Assigner à…</option>
                {Array.from({ length: c.numTeams }, (_, i) => (
                  <option key={i} value={String(i)}>
                    Équipe {i + 1}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}

      {linksVisible && (
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <ConstraintLegend />
          <Switch label="Seulement non respectées" checked={onlyUnmet} onChange={setOnlyUnmet} />
        </div>
      )}

      <div
        ref={gridRef}
        className={`relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 ${linksVisible ? "gap-x-12 gap-y-6 pr-12" : "gap-4"}`}
      >
        {linksVisible && (
          <ConstraintLinks
            containerRef={gridRef}
            players={players}
            constraints={constraints}
            focusId={focusId}
            onlyUnmet={onlyUnmet}
          />
        )}
        {Array.from({ length: c.numTeams }, (_, t) => {
          const stats = computeTeamStats(t, c, players);
          const over =
            stats.beginners > c.beginnerCap ||
            stats.men > c.targetMen ||
            stats.women > c.targetWomen;

          return (
            <div
              key={t}
              className="rounded-xl border p-4"
              style={{
                background: "var(--surface)",
                borderColor: over ? "var(--danger)" : "var(--border)",
              }}
            >
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-semibold text-base">Équipe {t + 1}</h3>
                <div className="flex items-center gap-2">
                  {stats.captain && (
                    <span
                      className="text-xs px-2 py-0.5 rounded-md font-medium"
                      style={{
                        background: "var(--accent-tint)",
                        color: "var(--accent-dark)",
                      }}
                    >
                      ★ {stats.captain.firstName}
                    </span>
                  )}
                  <span
                    className="text-lg font-semibold px-2 py-0.5 rounded-md"
                    style={{ background: "var(--surface-2)" }}
                  >
                    {stats.avg.toFixed()}
                  </span>
                </div>
              </div>

              <p className="text-xs mb-0.5" style={{ color: "var(--text-2)" }}>
                {stats.members.length} joueurs · {stats.men}H {stats.women}F
              </p>
              <p
                className="text-xs mb-2"
                style={{
                  color:
                    stats.beginners > c.beginnerCap
                      ? "var(--danger)"
                      : "var(--accent-dark)",
                }}
              >
                {stats.beginners} débutant{stats.beginners > 1 ? "s" : ""} /{" "}
                {c.beginnerCap}
              </p>

              {/* Barres H/F */}
              {[
                { label: "Hommes", cur: stats.men, target: c.targetMen },
                { label: "Femmes", cur: stats.women, target: c.targetWomen },
              ].map(({ label, cur, target }) => (
                <div key={label} className="mb-2">
                  <div
                    className="flex justify-between text-xs mb-0.5"
                    style={{ color: "var(--text-2)" }}
                  >
                    <span>{label}</span>
                    <span>
                      {cur} / {target}
                    </span>
                  </div>
                  <div
                    className="h-1.5 rounded-full overflow-hidden"
                    style={{ background: "var(--surface-2)" }}
                  >
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${target ? Math.min(100, (cur / target) * 100) : 0}%`,
                        background:
                          cur > target ? "var(--warn)" : "var(--accent)",
                      }}
                    />
                  </div>
                </div>
              ))}

              {showPlayers && (
                <div
                  className="mt-3 pt-3"
                  style={{ borderTop: "1px solid var(--border)" }}
                >
                  {(["H", "F"] as const).map((g) => {
                    const group = stats.members
                      .filter((p) => p.gender === g)
                      .sort((a, b) => b.level - a.level);
                    if (!group.length) return null;
                    return (
                      <div key={g}>
                        <p
                          className="text-xs font-medium mb-1 mt-2"
                          style={{ color: "var(--text-2)" }}
                        >
                          {g === "H" ? "Hommes" : "Femmes"}
                        </p>
                        {group.map((p) => {
                          const unmet = unmetConstraintsAsRequester(p, players, constraints);
                          return (
                            <div
                              key={p.id}
                              data-player-id={p.id}
                              onMouseEnter={linksVisible ? () => setFocusId(p.id) : undefined}
                              onMouseLeave={linksVisible ? () => setFocusId(null) : undefined}
                              className="flex justify-between text-xs py-0.5 -mx-1 px-1 rounded"
                              style={
                                linksVisible && focusId === p.id
                                  ? { background: "var(--surface-2)" }
                                  : undefined
                              }
                            >
                              <span className="flex items-center gap-1">
                                {p.firstName} {p.lastName}
                                {p.isCaptain ? " ★" : ""}
                                {unmet.length > 0 && (
                                  <button
                                    onClick={() => setUnmetFor(p)}
                                    title={`${unmet.length} contrainte${unmet.length > 1 ? "s" : ""} non respectée${unmet.length > 1 ? "s" : ""}`}
                                    style={{ color: "var(--danger)", cursor: 'pointer' }}
                                  >
                                    ⚠
                                  </button>
                                )}
                              </span>
                              <span
                                className="font-mono"
                                style={{ color: "var(--text-2)" }}
                              >
                                {p.level}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {unmetFor && (
        <UnmetConstraintsModal
          player={unmetFor}
          unmet={unmetConstraintsAsRequester(unmetFor, players, constraints)}
          onClose={() => setUnmetFor(null)}
        />
      )}
    </div>
  );
}
