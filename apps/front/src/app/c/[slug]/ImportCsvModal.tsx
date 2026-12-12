"use client";

import { useEffect, useRef, useState } from "react";
import Papa from "papaparse";
import type { Competition, Gender, OrganizationPlayer, Player } from "@/lib/types";
import { api } from "@/lib/api";

type Props = {
  competition: Competition;
  players: Player[];
  onClose: () => void;
  onImported: () => void;
};

type PendingRow = {
  externalId?: string;
  firstName: string;
  lastName: string;
  gender: Gender;
  level: number | null;
  willLink: boolean; // id correspond à un joueur déjà connu de l'organisation
};

export default function ImportCsvModal({ competition, players, onClose, onImported }: Props) {
  const [orgPlayers, setOrgPlayers] = useState<OrganizationPlayer[] | null>(null);
  const [pending, setPending] = useState<PendingRow[]>([]);
  const [knownCount, setKnownCount] = useState(0);
  const [invalidCount, setInvalidCount] = useState(0);
  const [totalRead, setTotalRead] = useState(0);
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.listOrganizationPlayers(competition.organizationId).then(setOrgPlayers);
  }, [competition.organizationId]);

  const mappable = pending.filter((r) => r.willLink || r.level !== null);

  function parseCSV(text: string) {
    const parsed = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true });
    const compExternalIds = new Set(players.map((p) => p.externalId).filter((id): id is string => !!id));
    const orgExternalIds = new Set((orgPlayers ?? []).map((p) => p.externalId).filter((id): id is string => !!id));

    const rows = parsed.data
      .map((r) => {
        const key = Object.fromEntries(Object.keys(r).map((k) => [k.trim().toLowerCase(), r[k]]));
        const id = (key.id || "").trim() || undefined;
        const firstName = (key.first_name || key.firstname || "").trim();
        const lastName = (key.last_name || key.lastname || "").trim();
        const fallbackName = (key.name || "").trim();
        const resolvedFirst = firstName || (fallbackName ? fallbackName.split(" ")[0] : "");
        const resolvedLast = lastName || (fallbackName ? fallbackName.split(" ").slice(1).join(" ") : "");
        const gender = ((key.gender || "").trim().toUpperCase().startsWith("F") ? "F" : "H") as Gender;
        const levelNum = parseInt((key.level || "").trim());
        const level = Number.isFinite(levelNum) ? Math.max(1, Math.min(100, levelNum)) : null;
        return { externalId: id, firstName: resolvedFirst, lastName: resolvedLast, gender, level };
      })
      .filter((r) => r.firstName);

    const alreadyInCompetition = (r: { externalId?: string }) => !!r.externalId && compExternalIds.has(r.externalId);
    const newRows = rows.filter((r) => !alreadyInCompetition(r));

    setTotalRead(rows.length);
    setKnownCount(rows.length - newRows.length);
    const withStatus = newRows.map((r) => ({
      ...r,
      willLink: !!r.externalId && orgExternalIds.has(r.externalId),
    }));
    setInvalidCount(withStatus.filter((r) => !r.willLink && r.level === null).length);
    setPending(withStatus);
    setImported(null);
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    // Essai UTF-8, puis relecture en Latin-1 si des caractères de remplacement (U+FFFD) sont détectés
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target!.result as string;
      if (text.includes("�")) {
        const reader2 = new FileReader();
        reader2.onload = (ev2) => parseCSV(ev2.target!.result as string);
        reader2.readAsText(file, "ISO-8859-1");
      } else {
        parseCSV(text);
      }
    };
    reader.readAsText(file);
  }

  async function confirmImport() {
    if (!mappable.length) return;
    setImporting(true);
    try {
      await api.addPlayers(competition.slug, mappable.map((r) => ({
        externalId: r.externalId,
        firstName: r.firstName,
        lastName: r.lastName,
        gender: r.gender,
        level: r.level ?? 1,
        isCaptain: false,
        team: null,
      })));
      setImported(mappable.length);
      setPending([]);
      setTotalRead(0);
      setKnownCount(0);
      setInvalidCount(0);
      if (fileRef.current) fileRef.current.value = "";
      onImported();
    } finally {
      setImporting(false);
    }
  }

  const cardStyle = { background: "var(--surface)", borderColor: "var(--border)" };
  const inputStyle = { borderColor: "var(--border)", background: "var(--surface)", color: "var(--text)" };

  return (
    <div
      className="fixed inset-0 flex items-center justify-center z-50 p-4"
      style={{ background: "rgba(28,43,34,0.45)" }}
    >
      <div
        className="rounded-xl w-full max-w-2xl max-h-[85vh] flex flex-col"
        style={{ background: "var(--bg)" }}
      >
        <div className="flex items-center justify-between p-5 pb-3 flex-shrink-0">
          <div>
            <h2 className="font-semibold">Importer un CSV</h2>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              Ajoute des joueurs à cette compétition à partir d&apos;un fichier CSV.
            </p>
          </div>
          <button onClick={onClose} className="text-xl leading-none px-2" style={{ color: "var(--text-muted)" }}>
            ×
          </button>
        </div>

        <div className="px-5 flex-1 min-h-0 overflow-y-auto">
          <div className="rounded-xl border p-4 mb-3" style={cardStyle}>
            <p className="text-sm mb-1" style={{ color: "var(--text-2)" }}>
              Colonnes attendues : <code className="font-mono text-xs">id, first_name, last_name, gender (H/F), level (1-100)</code>
            </p>
            <p className="text-xs mb-3" style={{ color: "var(--text-muted)" }}>
              Si la colonne <code className="font-mono">id</code> correspond à un joueur déjà connu de
              l&apos;organisation, ses informations enregistrées sont conservées (rien n&apos;est écrasé) et
              il est simplement ajouté à cette compétition. Sinon, un nouveau joueur est créé dans
              l&apos;organisation à partir des colonnes du CSV.
            </p>
            <input ref={fileRef} type="file" accept=".csv" onChange={handleFile} className="text-sm" disabled={orgPlayers === null} />
            {orgPlayers === null && (
              <p className="text-xs mt-2" style={{ color: "var(--text-muted)" }}>Chargement des joueurs de l&apos;organisation…</p>
            )}
          </div>

          {imported !== null && (
            <div className="rounded-lg p-3 mb-3 text-sm" style={{ background: "var(--accent-tint)", color: "var(--accent-dark)" }}>
              {imported} joueur{imported > 1 ? "s" : ""} ajouté{imported > 1 ? "s" : ""}.
            </div>
          )}

          {totalRead > 0 && (
            <div>
              <div className="grid grid-cols-4 gap-3 mb-3">
                <div className="rounded-lg border p-3 text-center" style={cardStyle}>
                  <p className="text-xs uppercase tracking-wider mb-1" style={{ color: "var(--text-muted)" }}>Lignes lues</p>
                  <p className="text-xl font-semibold">{totalRead}</p>
                </div>
                <div className="rounded-lg border p-3 text-center" style={{ background: "var(--accent-tint)", borderColor: "var(--border)" }}>
                  <p className="text-xs uppercase tracking-wider mb-1" style={{ color: "var(--text-muted)" }}>Déjà dans cette compétition</p>
                  <p className="text-xl font-semibold">{knownCount}</p>
                </div>
                <div className="rounded-lg border p-3 text-center" style={{ background: "var(--warn-tint)", borderColor: "var(--border)" }}>
                  <p className="text-xs uppercase tracking-wider mb-1" style={{ color: "var(--text-muted)" }}>À importer</p>
                  <p className="text-xl font-semibold">{mappable.length}</p>
                </div>
                <div className="rounded-lg border p-3 text-center" style={{ background: "var(--danger-tint)", borderColor: "var(--border)" }}>
                  <p className="text-xs uppercase tracking-wider mb-1" style={{ color: "var(--text-muted)" }}>Invalides</p>
                  <p className="text-xl font-semibold">{invalidCount}</p>
                </div>
              </div>

              {invalidCount > 0 && (
                <div className="rounded-lg p-3 mb-3 text-sm" style={{ background: "var(--danger-tint)", color: "var(--danger)" }}>
                  {invalidCount} ligne{invalidCount > 1 ? "s" : ""} ignorée{invalidCount > 1 ? "s" : ""} —
                  nouveau joueur sans niveau valide (1–100).
                </div>
              )}

              {mappable.length > 0 && (
                <>
                  <div className="overflow-x-auto rounded-xl border" style={cardStyle}>
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr style={{ borderBottom: "1px solid var(--border)" }}>
                          <th className="text-left p-2">Nom</th>
                          <th className="text-left p-2">Sexe</th>
                          <th className="text-left p-2">Niveau</th>
                          <th className="text-left p-2">Statut</th>
                        </tr>
                      </thead>
                      <tbody>
                        {mappable.map((r, i) => (
                          <tr key={i} style={{ borderBottom: "1px solid var(--border)" }}>
                            <td className="p-2">{r.firstName} {r.lastName}</td>
                            <td className="p-2">{r.gender}</td>
                            <td className="p-2 font-mono">{r.willLink ? "—" : r.level}</td>
                            <td className="p-2">
                              {r.willLink ? "joueur existant" : "nouveau joueur"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex justify-end mt-3">
                    <button onClick={confirmImport} disabled={importing}
                      className="rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                      style={{ background: "var(--accent)" }}>
                      {importing ? "Ajout…" : `Ajouter et placer les ${mappable.length} joueurs`}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 p-5 pt-3 flex-shrink-0">
          <button onClick={onClose} className="rounded-lg px-4 py-1.5 text-sm" style={inputStyle}>
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
