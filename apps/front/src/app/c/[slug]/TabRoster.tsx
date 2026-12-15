"use client";

import { useState } from "react";
import type { Player, Competition, Constraint, Gender } from "@/lib/types";
import { api } from "@/lib/api";
import { RELATION_LABELS, RELATION_KIND } from "./helpers";
import AddExistingPlayersModal from "./AddExistingPlayersModal";
import ImportCsvModal from "./ImportCsvModal";

type Props = {
  players: Player[];
  competition: Competition;
  constraints: Constraint[];
  onUpdated: () => void;
  onImported: () => void;
};

type Patch = { isCaptain?: boolean; team?: number | null };
type SortBy = "name" | "level" | "team";

const emptyNewPlayer = { externalId: "", firstName: "", lastName: "", gender: "H" as Gender, level: 50 };

export default function TabRoster({ players, competition, constraints, onUpdated, onImported }: Props) {
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortBy>("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [patches, setPatches] = useState<Record<string, Patch>>({});
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [newPlayer, setNewPlayer] = useState(emptyNewPlayer);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  // ID externe déjà connu dans l'organisation : l'API rattachera ce joueur existant
  // (nom/niveau saisis ignorés). On demande un second clic pour confirmer.
  const [linkWarning, setLinkWarning] = useState<{ externalId: string; message: string } | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [showExistingModal, setShowExistingModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);

  function toggleExpand(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  const dirty = Object.keys(patches).length > 0;

  function effectiveTeam(p: Player): number {
    const cur = patches[p.id];
    const t = cur && "team" in cur ? cur.team : p.team;
    return t === null || t === undefined ? Infinity : t;
  }

  const filtered = players
    .filter((p) =>
      `${p.firstName} ${p.lastName}`.toLowerCase().includes(search.toLowerCase()),
    )
    .sort((a, b) => {
      const cmp =
        sortBy === "level"
          ? a.level - b.level
          : sortBy === "team"
            ? effectiveTeam(a) - effectiveTeam(b)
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
        Object.entries(patches).map(([id, p]) => api.updatePlayer(competition.slug, id, p)),
      );
      setPatches({});
      onUpdated();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Erreur lors de l'application des modifications");
    } finally {
      setSaving(false);
    }
  }

  async function removePlayer(id: string) {
    setConfirmRemoveId(null);
    setRemovingId(id);
    try {
      await api.deletePlayer(competition.slug, id);
      setPatches((prev) => {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      onUpdated();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Erreur lors de la suppression du joueur");
    } finally {
      setRemovingId(null);
    }
  }

  function resetAddForm() {
    setNewPlayer(emptyNewPlayer);
    setAddError(null);
    setLinkWarning(null);
  }

  // Renvoie true si le joueur a été ajouté (le formulaire peut alors se fermer).
  async function addPlayer(): Promise<boolean> {
    const firstName = newPlayer.firstName.trim();
    const lastName = newPlayer.lastName.trim();
    const externalId = newPlayer.externalId.trim();
    if (!firstName || !lastName) {
      setAddError("Prénom et nom sont requis.");
      return false;
    }
    if (newPlayer.level < 1 || newPlayer.level > 100) {
      setAddError("Le niveau doit être entre 1 et 100.");
      return false;
    }
    if (externalId) {
      const inCompetition = players.find((p) => p.externalId === externalId);
      if (inCompetition) {
        setAddError(
          `L'ID externe « ${externalId} » est déjà utilisé dans cette compétition par ${inCompetition.firstName} ${inCompetition.lastName}.`,
        );
        return false;
      }
    }
    setAddError(null);
    setAdding(true);
    try {
      if (externalId && linkWarning?.externalId !== externalId) {
        const orgPlayers = await api.listOrganizationPlayers(competition.organizationId);
        const match = orgPlayers.find((p) => p.externalId === externalId);
        if (match) {
          setLinkWarning({
            externalId,
            message: `L'ID externe « ${externalId} » correspond déjà à ${match.firstName} ${match.lastName} (niveau ${match.level}) dans l'organisation. Clique à nouveau sur « Ajouter » pour rattacher ce joueur existant : le nom, le sexe et le niveau saisis seront ignorés.`,
          });
          return false;
        }
      }
      await api.addPlayers(competition.slug, [
        {
          firstName,
          lastName,
          gender: newPlayer.gender,
          level: newPlayer.level,
          ...(externalId ? { externalId } : {}),
          isCaptain: false,
          team: null,
        },
      ]);
      resetAddForm();
      onUpdated();
      return true;
    } catch (err) {
      setAddError(err instanceof Error ? err.message : "Erreur lors de l'ajout du joueur");
      return false;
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
    <div>
      {dirty && (
        <div
          className="sticky top-0 z-50 flex items-center gap-3 px-4 py-3 mb-3 rounded-xl text-sm font-medium shadow-md border"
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
      <div className="mb-3">
        {!showAddForm ? (
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowExistingModal(true)}
              className="rounded-lg text-white px-4 py-1.5 text-sm font-medium"
              style={{ background: "var(--accent)" }}
            >
              + Joueurs existants
            </button>
            <button
              onClick={() => setShowImportModal(true)}
              className="rounded-lg  text-white px-4 py-1.5 text-sm font-medium"
              style={{ background: "var(--accent)" }}
            >
              → Importer un CSV
            </button>
            <button
              onClick={() => setShowAddForm(true)}
              className="rounded-lg px-4 py-1.5 text-sm font-medium"
              style={inputStyle}
            >
              + Ajouter un joueur
            </button>
          </div>
        ) : (
          <div
            className="rounded-xl border p-4"
            style={{ background: "var(--surface)", borderColor: "var(--border)" }}
          >
            <div className="flex items-center justify-between mb-3">
              <p
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                Ajouter un joueur
              </p>
              <button
                onClick={() => { setShowAddForm(false); resetAddForm(); }}
                className="text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                Annuler
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                placeholder="ID externe (optionnel)"
                value={newPlayer.externalId}
                onChange={(e) => {
                  setNewPlayer((p) => ({ ...p, externalId: e.target.value }));
                  setLinkWarning(null);
                }}
                className="rounded-lg border px-3 py-1.5 text-sm outline-none w-44"
                style={inputStyle}
              />
              <input
                type="text"
                placeholder="Prénom"
                value={newPlayer.firstName}
                onChange={(e) => setNewPlayer((p) => ({ ...p, firstName: e.target.value }))}
                className="rounded-lg border px-3 py-1.5 text-sm outline-none flex-1 min-w-[120px]"
                style={inputStyle}
              />
              <input
                type="text"
                placeholder="Nom"
                value={newPlayer.lastName}
                onChange={(e) => setNewPlayer((p) => ({ ...p, lastName: e.target.value }))}
                className="rounded-lg border px-3 py-1.5 text-sm outline-none flex-1 min-w-[120px]"
                style={inputStyle}
              />
              <input
                type="number"
                min={1}
                max={100}
                placeholder="Niveau"
                value={newPlayer.level}
                onChange={(e) =>
                  setNewPlayer((p) => ({ ...p, level: parseInt(e.target.value) || 0 }))
                }
                className="w-20 rounded-lg border px-3 py-1.5 text-sm outline-none"
                style={inputStyle}
              />
              <select
                value={newPlayer.gender}
                onChange={(e) => setNewPlayer((p) => ({ ...p, gender: e.target.value as Gender }))}
                className="rounded-lg border px-2 py-1.5 text-sm"
                style={inputStyle}
              >
                <option value="H">Homme</option>
                <option value="F">Femme</option>
              </select>
              <button
                onClick={async () => { if (await addPlayer()) setShowAddForm(false); }}
                disabled={adding}
                className="rounded-lg px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
                style={{ background: "var(--accent)" }}
              >
                {adding ? "Ajout…" : "Ajouter"}
              </button>
            </div>
            {addError && (
              <p className="mt-2 text-sm" style={{ color: "var(--danger)" }}>
                {addError}
              </p>
            )}
            {linkWarning && !addError && (
              <p
                className="mt-2 text-sm rounded-lg px-3 py-2"
                style={{ background: "var(--warn-tint)", color: "var(--warn)" }}
              >
                {linkWarning.message}
              </p>
            )}
          </div>
        )}
      </div>
      <p className="text-xs mb-3" style={{ color: "var(--text-muted)" }}>
        L&apos;équipe et le statut de capitaine sont propres à cette compétition.
        Le niveau (affiché ici en lecture seule) se modifie dans l&apos;onglet
        « Niveau ».
      </p>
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
          <option value="team">Trier par équipe</option>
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
        {filtered.map((p, i) => {
          const cur = patches[p.id] ?? {};
          const isCaptain = cur.isCaptain ?? p.isCaptain;
          const team = "team" in cur ? cur.team : p.team;
          const ownConstraints = constraints.filter(
            (c) => c.player1Id === p.id || c.player2Id === p.id,
          );
          const isExpanded = expanded.has(p.id);

          return (
            <div
              key={p.id}
              style={{
                borderBottom:
                  i < filtered.length - 1
                    ? `1px solid var(--border)`
                    : undefined,
              }}
            >
              <div className="flex items-center gap-3 px-4 py-3 text-sm">
                <span className="flex-1 font-medium flex items-center gap-2">
                  {p.firstName} {p.lastName}
                  {ownConstraints.length > 0 && (
                    <button
                      onClick={() => toggleExpand(p.id)}
                      className="rounded-lg border px-2 py-0.5 text-xs flex-shrink-0 font-normal"
                      style={inputStyle}
                    >
                      {isExpanded ? "▲" : "▼"} {ownConstraints.length}
                    </button>
                  )}
                </span>
                <span
                  className="flex items-center gap-1 text-xs font-mono"
                  style={{ color: "var(--text-2)" }}
                >
                  niv. {p.level}
                </span>
                <label
                  className="flex items-center gap-1.5 text-xs cursor-pointer"
                  style={{ color: "var(--text-2)" }}
                >
                  <input
                    type="checkbox"
                    checked={isCaptain}
                    onChange={(e) => patch(p.id, { isCaptain: e.target.checked })}
                  />
                  capitaine
                </label>
                <select
                  value={team === null || team === undefined ? "" : String(team)}
                  className="rounded-lg border px-2 py-1 text-xs"
                  style={inputStyle}
                  onChange={(e) =>
                    patch(p.id, {
                      team:
                        e.target.value === "" ? null : parseInt(e.target.value),
                    })
                  }
                >
                  <option value="">Non assigné</option>
                  {Array.from({ length: competition.numTeams }, (_, i) => (
                    <option key={i} value={String(i)}>
                      Équipe {i + 1}
                    </option>
                  ))}
                </select>
                {confirmRemoveId === p.id ? (
                  <span className="flex items-center gap-1 flex-shrink-0">
                    <span className="text-xs" style={{ color: "var(--text-muted)" }}>Confirmer ?</span>
                    <button
                      onClick={() => removePlayer(p.id)}
                      disabled={removingId === p.id}
                      className="rounded px-2 py-0.5 text-xs font-medium text-white disabled:opacity-50"
                      style={{ background: "var(--danger)" }}
                    >
                      {removingId === p.id ? "…" : "Oui"}
                    </button>
                    <button
                      onClick={() => setConfirmRemoveId(null)}
                      className="rounded px-2 py-0.5 text-xs"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Non
                    </button>
                  </span>
                ) : (
                  <button
                    onClick={() => setConfirmRemoveId(p.id)}
                    className="flex-shrink-0 rounded p-1 hover:opacity-70"
                    style={{ color: "var(--danger)" }}
                    title="Retirer ce joueur"
                  >
                    ✕
                  </button>
                )}
              </div>

              {isExpanded && ownConstraints.length > 0 && (
                <div
                  className="px-4 pb-3 -mt-1"
                  style={{ borderTop: "1px solid var(--border)" }}
                >
                  {ownConstraints.map((c) => {
                    const isSource = c.player1Id === p.id;
                    const otherId = isSource ? c.player2Id : c.player1Id;
                    const other = players.find((x) => x.id === otherId);
                    if (!other) return null;

                    const bothAssigned = p.team !== null && other.team !== null;
                    const sameTeam = bothAssigned && p.team === other.team;
                    const wantSame = c.type === "doit" || c.type === "veut";
                    const satisfied = !bothAssigned ? null : wantSame ? sameTeam : !sameTeam;
                    const kind = RELATION_KIND[c.type];
                    const otherName = `${other.firstName} ${other.lastName}`;

                    return (
                      <div
                        key={c.id}
                        className="flex items-center gap-2 py-1.5 text-xs"
                      >
                        {satisfied === null ? (
                          <span style={{ color: "var(--text-muted)" }} title="Joueur non assigné">•</span>
                        ) : satisfied ? (
                          <span title="Respectée" style={{ color: "var(--accent)" }}>✓</span>
                        ) : (
                          <span title="Non respectée" style={{ color: "var(--danger)" }}>✗</span>
                        )}
                        {isSource ? (
                          <>
                            <span
                              className="px-1.5 py-0.5 rounded font-medium"
                              style={
                                kind === "hard"
                                  ? { background: "var(--accent-tint)", color: "var(--accent-dark)" }
                                  : { background: "var(--warn-tint)", color: "var(--warn)" }
                              }
                            >
                              {RELATION_LABELS[c.type]}
                            </span>
                            <span>{otherName}</span>
                          </>
                        ) : (
                          <>
                            <span>{otherName}</span>
                            <span
                              className="px-1.5 py-0.5 rounded font-medium"
                              style={
                                kind === "hard"
                                  ? { background: "var(--accent-tint)", color: "var(--accent-dark)" }
                                  : { background: "var(--warn-tint)", color: "var(--warn)" }
                              }
                            >
                              {RELATION_LABELS[c.type]}
                            </span>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
        {filtered.length === 0 && (
          <p
            className="text-sm text-center py-8"
            style={{ color: "var(--text-2)" }}
          >
            Aucun joueur trouvé
          </p>
        )}
      </div>

      {showExistingModal && (
        <AddExistingPlayersModal
          organizationId={competition.organizationId}
          competitionSlug={competition.slug}
          currentPlayers={players}
          onClose={() => setShowExistingModal(false)}
          onAdded={onUpdated}
        />
      )}

      {showImportModal && (
        <ImportCsvModal
          competition={competition}
          players={players}
          onClose={() => setShowImportModal(false)}
          onImported={onImported}
        />
      )}
    </div>
  );
}
