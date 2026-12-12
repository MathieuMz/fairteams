"use client";

import { useEffect, useState } from "react";
import type { Gender, OrganizationPlayer } from "@/lib/types";
import { api } from "@/lib/api";

type Props = {
  organizationId: string;
  organizationLabel: string;
  onClose: () => void;
};

type Patch = { level?: number; gender?: Gender };
type SortBy = "name" | "level";

export default function OrganizationPlayersModal({ organizationId, organizationLabel, onClose }: Props) {
  const [players, setPlayers] = useState<OrganizationPlayer[] | null>(null);
  const [search, setSearch] = useState("");
  const [patches, setPatches] = useState<Record<string, Patch>>({});
  const [saving, setSaving] = useState(false);
  const [sortBy, setSortBy] = useState<SortBy>("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  useEffect(() => {
    api.listOrganizationPlayers(organizationId).then(setPlayers);
  }, [organizationId]);

  const dirty = Object.keys(patches).length > 0;

  function levelOf(p: OrganizationPlayer): number {
    return patches[p.id]?.level ?? p.level;
  }

  const filtered = (players ?? [])
    .filter((p) =>
      `${p.firstName} ${p.lastName}`.toLowerCase().includes(search.toLowerCase()),
    )
    .sort((a, b) => {
      const cmp =
        sortBy === "level"
          ? levelOf(a) - levelOf(b)
          : `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`, "fr");
      return sortDir === "asc" ? cmp : -cmp;
    });

  function patch(id: string, update: Patch) {
    setPatches((prev) => ({ ...prev, [id]: { ...prev[id], ...update } }));
  }

  async function applyChanges() {
    setSaving(true);
    try {
      await Promise.all(
        Object.entries(patches).map(([id, p]) => api.updatePlayerGlobal(id, p)),
      );
      setPlayers((prev) =>
        prev
          ? prev.map((p) => (patches[p.id] ? { ...p, ...patches[p.id] } : p))
          : prev,
      );
      setPatches({});
    } catch (err) {
      alert(err instanceof Error ? err.message : "Erreur lors de l'application des modifications");
    } finally {
      setSaving(false);
    }
  }

  function handleClose() {
    if (dirty && !confirm("Des modifications ne sont pas sauvegardées. Fermer sans sauvegarder ?")) return;
    onClose();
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
            <h2 className="font-semibold">Joueurs de l'organisation</h2>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              Tous les joueurs de {organizationLabel}, toutes compétitions confondues.
            </p>
          </div>
          <button onClick={handleClose} className="text-xl leading-none px-2" style={{ color: "var(--text-muted)" }}>
            ×
          </button>
        </div>

        <div className="px-5 flex-1 min-h-0 overflow-y-auto">
          {dirty && (
            <div
              className="sticky top-0 z-10 flex items-center gap-3 px-4 py-3 mb-3 rounded-xl text-sm font-medium shadow-md border"
              style={{ background: "var(--warn)", color: "#fff", borderColor: "var(--warn)" }}
            >
              <span className="flex-1">Modifications non sauvegardées</span>
              <button
                onClick={() => setPatches({})}
                disabled={saving}
                className="rounded-lg px-3 py-1.5 text-xs disabled:opacity-50"
                style={{ color: "rgba(255,255,255,0.75)" }}
              >
                Annuler
              </button>
              <button
                onClick={applyChanges}
                disabled={saving}
                className="rounded-lg px-4 py-1.5 text-xs font-semibold disabled:opacity-50"
                style={{ background: "#fff", color: "var(--warn)" }}
              >
                {saving ? "Sauvegarde…" : "Sauvegarder"}
              </button>
            </div>
          )}
          <div className="flex items-center gap-2 mb-3">
            <input
              type="text"
              placeholder="Rechercher un joueur"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="flex-1 rounded-lg border px-3 py-2 text-sm outline-none"
              style={inputStyle}
            />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortBy)}
              className="rounded-lg border px-2 py-2 text-sm flex-shrink-0"
              style={inputStyle}
            >
              <option value="name">Trier par nom</option>
              <option value="level">Trier par niveau</option>
            </select>
            <button
              type="button"
              onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
              title={sortDir === "asc" ? "Ordre croissant" : "Ordre décroissant"}
              className="flex-shrink-0 rounded-lg border px-3 py-2 text-sm"
              style={inputStyle}
            >
              {sortDir === "asc" ? "↑" : "↓"}
            </button>
          </div>
          <div
            className="rounded-xl border"
            style={{ background: "var(--surface)", borderColor: "var(--border)" }}
          >
            {players === null && (
              <p className="text-sm text-center py-8" style={{ color: "var(--text-2)" }}>
                Chargement…
              </p>
            )}
            {players !== null && filtered.map((p, i) => {
              const cur = patches[p.id] ?? {};
              const level = cur.level ?? p.level;
              const gender = cur.gender ?? p.gender;

              return (
                <div
                  key={p.id}
                  className="flex items-center gap-3 px-4 py-3 text-sm"
                  style={{
                    borderBottom:
                      i < filtered.length - 1 ? `1px solid var(--border)` : undefined,
                  }}
                >
                  <span className="flex-1 font-medium">
                    {p.firstName} {p.lastName}
                  </span>
                  <select
                    value={gender}
                    className="rounded-lg border px-2 py-1 text-xs"
                    style={inputStyle}
                    onChange={(e) => patch(p.id, { gender: e.target.value as Gender })}
                  >
                    <option value="H">Homme</option>
                    <option value="F">Femme</option>
                  </select>
                  <span
                    className="flex items-center gap-1 text-xs"
                    style={{ color: "var(--text-2)" }}
                  >
                    niv.
                    <input
                      type="number"
                      step={1}
                      min={1}
                      max={100}
                      value={level}
                      className="w-16 rounded border px-2 py-0.5 text-xs"
                      style={inputStyle}
                      onChange={(e) =>
                        patch(p.id, { level: parseInt(e.target.value) || 0 })
                      }
                    />
                  </span>
                </div>
              );
            })}
            {players !== null && filtered.length === 0 && (
              <p className="text-sm text-center py-8" style={{ color: "var(--text-2)" }}>
                Aucun joueur trouvé
              </p>
            )}
          </div>
        </div>
        <div className="p-5 pt-3 flex-shrink-0" />
      </div>
    </div>
  );
}
