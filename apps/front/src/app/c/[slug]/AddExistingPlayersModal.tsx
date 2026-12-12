"use client";

import { useEffect, useState } from "react";
import type { OrganizationPlayer, Player } from "@/lib/types";
import { api } from "@/lib/api";

type Props = {
  organizationId: string;
  competitionSlug: string;
  currentPlayers: Player[];
  onClose: () => void;
  onAdded: () => void;
};

export default function AddExistingPlayersModal({
  organizationId,
  competitionSlug,
  currentPlayers,
  onClose,
  onAdded,
}: Props) {
  const [players, setPlayers] = useState<OrganizationPlayer[] | null>(null);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listOrganizationPlayers(organizationId).then(setPlayers);
  }, [organizationId]);

  const currentIds = new Set(currentPlayers.map((p) => p.id));
  const available = (players ?? []).filter((p) => !currentIds.has(p.id));

  const filtered = available
    .filter((p) =>
      `${p.firstName} ${p.lastName}`.toLowerCase().includes(search.toLowerCase()),
    )
    .sort((a, b) =>
      `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`, "fr"),
    );

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  async function addSelected() {
    if (selected.size === 0) return;
    setError(null);
    setAdding(true);
    try {
      await api.addExistingPlayers(competitionSlug, Array.from(selected));
      onAdded();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'ajout des joueurs");
    } finally {
      setAdding(false);
    }
  }

  const inputStyle = {
    borderColor: "var(--border)",
    background: "var(--surface)",
    color: "var(--text)",
  };

  return (
    <div
      className="fixed inset-0 flex items-center justify-center z-50 p-4"
      style={{ background: "rgba(28,43,34,0.45)" }}
    >
      <div
        className="rounded-xl w-full max-w-lg max-h-[85vh] flex flex-col"
        style={{ background: "var(--bg)" }}
      >
        <div className="flex items-center justify-between p-5 pb-3 flex-shrink-0">
          <div>
            <h2 className="font-semibold">Joueurs existants</h2>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              Sélectionne des joueurs de l&apos;organisation à ajouter à cette compétition.
            </p>
          </div>
          <button onClick={onClose} className="text-xl leading-none px-2" style={{ color: "var(--text-muted)" }}>
            ×
          </button>
        </div>

        <div className="px-5 flex-1 min-h-0 overflow-y-auto">
          <input
            type="text"
            placeholder="Rechercher un joueur"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border px-3 py-2 text-sm mb-3 outline-none"
            style={inputStyle}
          />
          <div
            className="rounded-xl border"
            style={{ background: "var(--surface)", borderColor: "var(--border)" }}
          >
            {players === null && (
              <p className="text-sm text-center py-8" style={{ color: "var(--text-2)" }}>
                Chargement…
              </p>
            )}
            {players !== null && filtered.map((p, i) => (
              <label
                key={p.id}
                className="flex items-center gap-3 px-4 py-3 text-sm cursor-pointer"
                style={{
                  borderBottom: i < filtered.length - 1 ? `1px solid var(--border)` : undefined,
                }}
              >
                <input
                  type="checkbox"
                  checked={selected.has(p.id)}
                  onChange={() => toggle(p.id)}
                />
                <span className="flex-1 font-medium">
                  {p.firstName} {p.lastName}
                </span>
                <span className="text-xs font-mono" style={{ color: "var(--text-2)" }}>
                  niv. {p.level}
                </span>
              </label>
            ))}
            {players !== null && filtered.length === 0 && (
              <p className="text-sm text-center py-8" style={{ color: "var(--text-2)" }}>
                {available.length === 0
                  ? "Tous les joueurs de l'organisation sont déjà dans cette compétition."
                  : "Aucun joueur trouvé"}
              </p>
            )}
          </div>
          {error && (
            <p className="mt-2 text-sm" style={{ color: "var(--danger)" }}>
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 p-5 pt-3 flex-shrink-0">
          <button
            onClick={onClose}
            disabled={adding}
            className="rounded-lg px-4 py-1.5 text-sm disabled:opacity-50"
            style={{ color: "var(--text-muted)" }}
          >
            Annuler
          </button>
          <button
            onClick={addSelected}
            disabled={adding || selected.size === 0}
            className="rounded-lg px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
            style={{ background: "var(--accent)" }}
          >
            {adding
              ? "Ajout…"
              : `Ajouter${selected.size > 0 ? ` (${selected.size})` : ""}`}
          </button>
        </div>
      </div>
    </div>
  );
}
