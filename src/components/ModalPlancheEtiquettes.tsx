import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckSquare, FileText, Minus, Package, Plus, QrCode, Search, Square, X } from 'lucide-react';
import { telechargerPlancheQrPersonnaliseePdf } from '../services/impressionQr';
import {
  FormatEtiquetteQr,
  OPTIONS_FORMAT_ETIQUETTE,
  chargerPreferencesScan,
  sauvegarderPreferencesScan,
} from '../services/preferencesScan';
import { obtenirCodeQrProduit } from '../services/qrCode';
import { Produit } from '../types';
import { formatPrix } from '../utils/format';

interface ModalPlancheEtiquettesProps {
  ouvert: boolean;
  produits: Produit[];
  devise: string;
  nomBoutique?: string;
  selectionInitiale?: Record<string, number>;
  onFermer: () => void;
}

export default function ModalPlancheEtiquettes({
  ouvert,
  produits,
  devise,
  nomBoutique = 'FLASH-SHOP',
  selectionInitiale,
  onFermer,
}: ModalPlancheEtiquettesProps) {
  const [recherche, setRecherche] = useState('');
  const [quantites, setQuantites] = useState<Record<string, number>>({});
  const [format, setFormat] = useState<FormatEtiquetteQr>('a4-3x5');
  const [afficherPrix, setAfficherPrix] = useState(true);
  const [afficherBoutique, setAfficherBoutique] = useState(true);
  const [afficherRef, setAfficherRef] = useState(true);
  const [afficherCodeBarre1D, setAfficherCodeBarre1D] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState('');
  const etaitOuvertRef = useRef(false);
  const produitsRef = useRef(produits);
  const selectionRef = useRef(selectionInitiale);
  produitsRef.current = produits;
  selectionRef.current = selectionInitiale;

  useEffect(() => {
    if (ouvert && !etaitOuvertRef.current) {
      const prefs = chargerPreferencesScan();
      setFormat(prefs.formatEtiquette);
      setAfficherPrix(prefs.afficherPrixEtiquette);
      setAfficherBoutique(prefs.afficherBoutiqueEtiquette);
      setAfficherRef(prefs.afficherRefEtiquette);
      setAfficherCodeBarre1D(prefs.afficherCodeBarre1DEtiquette);
      setRecherche('');
      setMessage('');

      const sel = selectionRef.current;
      if (sel && Object.keys(sel).length > 0) {
        setQuantites({ ...sel });
      } else {
        const init: Record<string, number> = {};
        for (const p of produitsRef.current) {
          init[p.id] = 1;
        }
        setQuantites(init);
      }
    }
    etaitOuvertRef.current = ouvert;
  }, [ouvert]);

  const produitsFiltres = useMemo(() => {
    const terme = recherche.trim().toLowerCase();
    if (!terme) return produits;
    return produits.filter(
      (p) =>
        p.nom.toLowerCase().includes(terme) ||
        p.reference.toLowerCase().includes(terme) ||
        p.codeBarre.toLowerCase().includes(terme) ||
        obtenirCodeQrProduit(p).toLowerCase().includes(terme)
    );
  }, [produits, recherche]);

  const resume = useMemo(() => {
    let nbProduits = 0;
    let totalEtiquettes = 0;
    for (const p of produits) {
      const q = quantites[p.id] ?? 0;
      if (q > 0) {
        nbProduits++;
        totalEtiquettes += q;
      }
    }
    const parPage =
      format === 'a4-4x6'
        ? 24
        : format === 'a4-2x4'
          ? 8
          : format === 'a4-3x5'
            ? 15
            : 1;
    const pages = totalEtiquettes > 0 ? Math.ceil(totalEtiquettes / parPage) : 0;
    return { nbProduits, totalEtiquettes, pages };
  }, [produits, quantites, format]);

  if (!ouvert) return null;

  const majQte = (id: string, valeur: number) => {
    const borne = Math.max(0, Math.min(120, Math.floor(valeur || 0)));
    setQuantites((prev) => ({ ...prev, [id]: borne }));
  };

  const toutSelectionner = () => {
    const suivant: Record<string, number> = { ...quantites };
    for (const p of produitsFiltres) {
      suivant[p.id] = Math.max(1, suivant[p.id] ?? 1);
    }
    setQuantites(suivant);
  };

  const toutDeselectionner = () => {
    const suivant: Record<string, number> = { ...quantites };
    for (const p of produitsFiltres) {
      suivant[p.id] = 0;
    }
    setQuantites(suivant);
  };

  const alignerSurStock = () => {
    const suivant: Record<string, number> = { ...quantites };
    for (const p of produitsFiltres) {
      suivant[p.id] = Math.max(0, Math.min(60, Math.floor(p.stock)));
    }
    setQuantites(suivant);
  };

  const genererPdf = async () => {
    const entrees = produits
      .map((produit) => ({ produit, quantite: quantites[produit.id] ?? 0 }))
      .filter((e) => e.quantite > 0);
    if (entrees.length === 0) return;

    setEnCours(true);
    setMessage('');
    try {
      const nb = await telechargerPlancheQrPersonnaliseePdf(
        entrees,
        devise,
        nomBoutique.trim() || 'FLASH-SHOP',
        {
          format,
          afficherPrix,
          afficherBoutique,
          afficherRef,
          afficherCodeBarre1D,
        }
      );
      setMessage(`PDF généré avec ${nb} étiquette(s) prête(s) à imprimer.`);
    } catch {
      setMessage('Impossible de générer le PDF pour le moment.');
    } finally {
      setEnCours(false);
    }
  };

  const majFormat = (f: FormatEtiquetteQr) => {
    setFormat(f);
    sauvegarderPreferencesScan({ formatEtiquette: f });
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-slate-900/55 p-3 sm:p-4 dark:bg-slate-950/75"
      onClick={onFermer}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:border dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0A3072] text-white dark:bg-blue-700">
              <QrCode className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Planche d&apos;étiquettes QR / Code-barres
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Choisissez les produits, les quantités et le format d&apos;impression
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onFermer}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Fermer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Format & options */}
        <div className="space-y-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Format d&apos;impression
              </label>
              <select
                value={format}
                onChange={(e) => majFormat(e.target.value as FormatEtiquetteQr)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {OPTIONS_FORMAT_ETIQUETTE.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label} — {opt.detail}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Contenu de l&apos;étiquette
              </span>
              <div className="grid grid-cols-2 gap-1 text-[11px]">
                <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={afficherBoutique}
                    onChange={(e) => {
                      setAfficherBoutique(e.target.checked);
                      sauvegarderPreferencesScan({ afficherBoutiqueEtiquette: e.target.checked });
                    }}
                    className="h-3.5 w-3.5 accent-[#0A3072]"
                  />
                  Boutique
                </label>
                <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={afficherPrix}
                    onChange={(e) => {
                      setAfficherPrix(e.target.checked);
                      sauvegarderPreferencesScan({ afficherPrixEtiquette: e.target.checked });
                    }}
                    className="h-3.5 w-3.5 accent-[#0A3072]"
                  />
                  Prix
                </label>
                <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={afficherRef}
                    onChange={(e) => {
                      setAfficherRef(e.target.checked);
                      sauvegarderPreferencesScan({ afficherRefEtiquette: e.target.checked });
                    }}
                    className="h-3.5 w-3.5 accent-[#0A3072]"
                  />
                  Référence
                </label>
                <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={afficherCodeBarre1D}
                    onChange={(e) => {
                      setAfficherCodeBarre1D(e.target.checked);
                      sauvegarderPreferencesScan({ afficherCodeBarre1DEtiquette: e.target.checked });
                    }}
                    className="h-3.5 w-3.5 accent-[#0A3072]"
                  />
                  Code-barres 1D
                </label>
              </div>
            </div>
          </div>

          {/* Barre de recherche & actions rapides */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
                placeholder="Filtrer les produits…"
                className="h-8 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="button"
              onClick={toutSelectionner}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <CheckSquare className="h-3.5 w-3.5" />
              Tout
            </button>
            <button
              type="button"
              onClick={toutDeselectionner}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Square className="h-3.5 w-3.5" />
              Aucun
            </button>
            <button
              type="button"
              onClick={alignerSurStock}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300"
              title="Définit la quantité d'étiquettes égale au stock actuel (max 60)"
            >
              <Package className="h-3.5 w-3.5" />
              Aligner sur stock
            </button>
          </div>
        </div>

        {/* Liste des produits */}
        <div className="min-h-[160px] flex-1 divide-y divide-slate-100 overflow-y-auto px-2 py-1 dark:divide-slate-800">
          {produitsFiltres.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              Aucun produit trouvé.
            </p>
          ) : (
            produitsFiltres.map((p) => {
              const q = quantites[p.id] ?? 0;
              const coche = q > 0;
              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 transition-colors ${
                    coche ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
                  }`}
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={coche}
                      onChange={(e) => majQte(p.id, e.target.checked ? 1 : 0)}
                      className="h-4 w-4 shrink-0 accent-[#0A3072]"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {p.nom}
                      </div>
                      <div className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        {obtenirCodeQrProduit(p)} · Stock: {p.stock} · {formatPrix(p.prixVente, devise)}
                      </div>
                    </div>
                  </label>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => majQte(p.id, q - 1)}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      aria-label={`Diminuer ${p.nom}`}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={q}
                      onChange={(e) => majQte(p.id, Number(e.target.value))}
                      className="h-7 w-12 rounded-md border border-slate-200 bg-white text-center font-mono text-xs font-bold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => majQte(p.id, q + 1)}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      aria-label={`Augmenter ${p.nom}`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Pied de modale */}
        <div className="space-y-2 border-t border-slate-100 bg-white px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          {message && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200">
              {message}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-600 dark:text-slate-400">
              <strong className="font-mono text-slate-900 tabular-nums dark:text-slate-100">
                {resume.totalEtiquettes}
              </strong>{' '}
              étiquette(s) ({resume.nbProduits} produit(s)
              {resume.pages > 0 ? ` · ${resume.pages} page(s)` : ''})
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onFermer}
                className="h-9 rounded-lg border border-slate-200 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Fermer
              </button>
              <button
                type="button"
                disabled={enCours || resume.totalEtiquettes === 0}
                onClick={() => void genererPdf()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0A3072] px-4 text-xs font-semibold text-white hover:bg-blue-900 disabled:opacity-50 dark:bg-blue-700 dark:hover:bg-blue-600"
              >
                <FileText className="h-4 w-4" />
                {enCours ? 'Génération…' : 'Télécharger le PDF'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
