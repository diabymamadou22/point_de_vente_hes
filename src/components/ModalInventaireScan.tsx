import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Minus,
  Plus,
  RotateCcw,
  ScanLine,
  Search,
  X,
} from 'lucide-react';
import { useScannerDouchette } from '../hooks/useScannerDouchette';
import { jouerBipScan } from '../services/audioScan';
import { chargerPreferencesScan } from '../services/preferencesScan';
import { obtenirCodeQrProduit, trouverProduitParCodeScanne } from '../services/qrCode';
import { MouvementStock, Produit } from '../types';
import { genererId } from '../utils/format';
import ScannerCodeModal, { ResultatScan } from './ScannerCodeModal';

interface ModalInventaireScanProps {
  ouvert: boolean;
  produits: Produit[];
  onAppliquerAjustements: (mouvements: MouvementStock[]) => void;
  onFermer: () => void;
}

export default function ModalInventaireScan({
  ouvert,
  produits,
  onAppliquerAjustements,
  onFermer,
}: ModalInventaireScanProps) {
  const [comptages, setComptages] = useState<Record<string, number>>({});
  const [recherche, setRecherche] = useState('');
  const [filtre, setFiltre] = useState<'tous' | 'scannes' | 'ecarts'>('tous');
  const [scannerOuvert, setScannerOuvert] = useState(false);
  const [retour, setRetour] = useState<{ statut: 'succes' | 'erreur'; texte: string } | null>(null);
  const comptagesRef = useRef(comptages);
  comptagesRef.current = comptages;

  useEffect(() => {
    if (!ouvert) {
      setRecherche('');
      setFiltre('tous');
      setRetour(null);
      setScannerOuvert(false);
    }
  }, [ouvert]);

  const incrementerProduit = (codeBrut: string, quantite = 1): ResultatScan => {
    const codePropre = codeBrut.trim();
    const produit = trouverProduitParCodeScanne(produits, codePropre);
    if (!produit) {
      setRetour({ statut: 'erreur', texte: `Aucun produit trouvé pour "${codePropre}".` });
      return {
        statut: 'erreur',
        titre: 'Produit introuvable',
        detail: `Code : ${codePropre}`,
      };
    }

    const courant = comptagesRef.current[produit.id] ?? 0;
    const nouveau = Math.max(0, courant + Math.max(1, Math.floor(quantite || 1)));
    const suivant = { ...comptagesRef.current, [produit.id]: nouveau };
    comptagesRef.current = suivant;
    setComptages(suivant);

    const ecart = nouveau - produit.stock;
    const texteEcart = ecart === 0 ? 'conforme' : ecart > 0 ? `+${ecart}` : `${ecart}`;
    setRetour({
      statut: 'succes',
      texte: `${produit.nom} : compté ${nouveau} (théorique ${produit.stock} · écart ${texteEcart})`,
    });
    return {
      statut: 'succes',
      titre: produit.nom,
      detail: `Compté : ${nouveau} · Stock théorique : ${produit.stock}`,
      produitId: produit.id,
      quantitePanier: nouveau,
    };
  };

  useScannerDouchette({
    actif: ouvert && !scannerOuvert,
    onScan: (code) => {
      const res = incrementerProduit(code, 1);
      if (chargerPreferencesScan().sonActif) {
        jouerBipScan(res.statut === 'succes' ? 'succes' : 'erreur');
      }
    },
  });

  const lignes = useMemo(() => {
    const terme = recherche.trim().toLowerCase();
    return produits
      .map((p) => {
        const estScanne = Object.prototype.hasOwnProperty.call(comptages, p.id);
        const compte = estScanne ? comptages[p.id] : null;
        const ecart = compte !== null ? compte - p.stock : 0;
        return { produit: p, estScanne, compte, ecart };
      })
      .filter((l) => {
        if (filtre === 'scannes' && !l.estScanne) return false;
        if (filtre === 'ecarts' && (!l.estScanne || l.ecart === 0)) return false;
        if (!terme) return true;
        return (
          l.produit.nom.toLowerCase().includes(terme) ||
          l.produit.reference.toLowerCase().includes(terme) ||
          l.produit.codeBarre.toLowerCase().includes(terme) ||
          obtenirCodeQrProduit(l.produit).toLowerCase().includes(terme)
        );
      });
  }, [produits, comptages, recherche, filtre]);

  const stats = useMemo(() => {
    let nbScannes = 0;
    let nbEcarts = 0;
    for (const p of produits) {
      if (Object.prototype.hasOwnProperty.call(comptages, p.id)) {
        nbScannes++;
        if (comptages[p.id] !== p.stock) {
          nbEcarts++;
        }
      }
    }
    return { nbScannes, nbEcarts };
  }, [produits, comptages]);

  if (!ouvert) return null;

  const majComptage = (id: string, valeur: number) => {
    const borne = Math.max(0, Math.floor(valeur || 0));
    const suivant = { ...comptagesRef.current, [id]: borne };
    comptagesRef.current = suivant;
    setComptages(suivant);
  };

  const validerEcarts = () => {
    const maintenant = new Date().toISOString();
    const mouvements: MouvementStock[] = [];
    for (const p of produits) {
      if (!Object.prototype.hasOwnProperty.call(comptages, p.id)) continue;
      const ecart = comptages[p.id] - p.stock;
      if (ecart === 0) continue;
      mouvements.push({
        id: genererId('mvt'),
        produitId: p.id,
        nomProduit: p.nom,
        type: ecart > 0 ? 'entree' : 'sortie',
        quantite: Math.abs(ecart),
        motif: `Ajustement inventaire physique (compté ${comptages[p.id]} / théorique ${p.stock})`,
        date: maintenant,
      });
    }
    if (mouvements.length > 0) {
      onAppliquerAjustements(mouvements);
    }
    setComptages({});
    setRetour(null);
    onFermer();
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-slate-900/60 p-3 sm:p-4 dark:bg-slate-950/80"
      onClick={onFermer}
    >
      <div
        className="flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:border dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0A3072] text-white dark:bg-blue-700">
              <ClipboardCheck className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Inventaire physique par scan
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Scannez vos articles avec la douchette puis validez les écarts
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onFermer}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Fermer l'inventaire"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Barre actions */}
        <div className="space-y-2.5 border-b border-slate-100 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setScannerOuvert(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0A3072] px-3.5 text-xs font-semibold text-white hover:bg-blue-900 dark:bg-blue-700 dark:hover:bg-blue-600"
            >
              <ScanLine className="h-4 w-4" />
              Scanner un article
            </button>

            <div className="relative min-w-[160px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
                placeholder="Filtrer (nom, réf., QR)…"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <select
              value={filtre}
              onChange={(e) => setFiltre(e.target.value as 'tous' | 'scannes' | 'ecarts')}
              aria-label="Filtrer les articles d'inventaire"
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="tous">Tous ({produits.length})</option>
              <option value="scannes">Scannés ({stats.nbScannes})</option>
              <option value="ecarts">Avec écart ({stats.nbEcarts})</option>
            </select>

            {stats.nbScannes > 0 && (
              <button
                type="button"
                onClick={() => {
                  setComptages({});
                  setRetour(null);
                }}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                title="Réinitialiser les comptages"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                RAZ
              </button>
            )}
          </div>

          {retour && (
            <div
              className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                retour.statut === 'succes'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                  : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{retour.texte}</span>
            </div>
          )}
        </div>

        {/* Tableau */}
        <div className="min-h-[180px] flex-1 overflow-y-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 bg-slate-100 text-[11px] font-bold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <tr>
                <th className="px-4 py-2.5">Produit</th>
                <th className="px-3 py-2.5 text-right">Théorique</th>
                <th className="px-3 py-2.5 text-center">Compté</th>
                <th className="px-4 py-2.5 text-right">Écart</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {lignes.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center text-xs text-slate-500">
                    Aucun article dans ce filtre.
                  </td>
                </tr>
              ) : (
                lignes.map(({ produit, estScanne, compte, ecart }) => (
                  <tr
                    key={produit.id}
                    className={
                      estScanne
                        ? ecart !== 0
                          ? 'bg-amber-50/40 dark:bg-amber-950/15'
                          : 'bg-emerald-50/35 dark:bg-emerald-950/15'
                        : ''
                    }
                  >
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {produit.nom}
                      </div>
                      <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        {produit.reference} · {obtenirCodeQrProduit(produit)}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                      {produit.stock}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => majComptage(produit.id, (compte ?? 0) - 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          aria-label={`Diminuer comptage ${produit.nom}`}
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          value={compte ?? ''}
                          placeholder="—"
                          onChange={(e) => {
                            if (e.target.value === '') {
                              const suivant = { ...comptagesRef.current };
                              delete suivant[produit.id];
                              comptagesRef.current = suivant;
                              setComptages(suivant);
                            } else {
                              majComptage(produit.id, Number(e.target.value));
                            }
                          }}
                          className="h-7 w-14 rounded-md border border-slate-200 bg-white text-center font-mono text-xs font-bold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => majComptage(produit.id, (compte ?? 0) + 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          aria-label={`Augmenter comptage ${produit.nom}`}
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums">
                      {!estScanne ? (
                        <span className="text-slate-300 dark:text-slate-600">—</span>
                      ) : ecart === 0 ? (
                        <span className="text-emerald-600 dark:text-emerald-400">0</span>
                      ) : ecart > 0 ? (
                        <span className="text-blue-700 dark:text-blue-400">+{ecart}</span>
                      ) : (
                        <span className="text-red-600 dark:text-red-400">{ecart}</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pied */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <div className="text-xs text-slate-600 dark:text-slate-400">
            <strong className="font-mono text-slate-900 dark:text-slate-100">
              {stats.nbScannes}
            </strong>{' '}
            article(s) compté(s) ·{' '}
            <strong className="font-mono text-amber-700 dark:text-amber-400">
              {stats.nbEcarts}
            </strong>{' '}
            écart(s) à corriger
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
              disabled={stats.nbEcarts === 0}
              onClick={validerEcarts}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-45"
            >
              <CheckCircle2 className="h-4 w-4" />
              Valider {stats.nbEcarts} écart(s)
            </button>
          </div>
        </div>
      </div>

      <ScannerCodeModal
        ouvert={scannerOuvert}
        titre="Inventaire par scan"
        sousTitre="Chaque scan incrémente le comptage physique"
        autoriserModeContinu
        modeContinuInitial
        autoriserQuantite
        onCodeDetecte={(code, qte) => incrementerProduit(code, qte)}
        onAjusterQuantite={(produitId, delta) => {
          const p = produits.find((x) => x.id === produitId);
          if (!p) return undefined;
          const suivant = Math.max(0, (comptagesRef.current[produitId] ?? 0) + delta);
          majComptage(produitId, suivant);
          return {
            statut: 'succes',
            titre: p.nom,
            detail: `Compté : ${suivant} · Stock théorique : ${p.stock}`,
            produitId: p.id,
          };
        }}
        onFermer={() => setScannerOuvert(false)}
      />
    </div>
  );
}
