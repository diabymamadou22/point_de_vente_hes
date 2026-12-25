import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, FileText, Printer, QrCode, X } from 'lucide-react';
import {
  genererImageCodeBarreDataUrl,
  imprimerOuTelechargerEtiquetteQr,
  telechargerEtiquetteQrPng,
  telechargerPlancheQrPdf,
} from '../services/impressionQr';
import {
  FormatEtiquetteQr,
  OPTIONS_FORMAT_ETIQUETTE,
  chargerPreferencesScan,
  sauvegarderPreferencesScan,
} from '../services/preferencesScan';
import { obtenirCodeQrProduit } from '../services/qrCode';
import { Produit } from '../types';
import { formatPrix } from '../utils/format';
import QrCodeImage from './QrCodeImage';

interface ModalCodeQrProduitProps {
  produit: Produit | null;
  devise: string;
  nomBoutique?: string;
  onFermer: () => void;
}

const CHOIX_EXEMPLAIRES = [1, 3, 6, 12, 15];

export default function ModalCodeQrProduit({
  produit,
  devise,
  nomBoutique = 'FLASH-SHOP',
  onFermer,
}: ModalCodeQrProduitProps) {
  const prefsInit = chargerPreferencesScan();
  const [exemplaires, setExemplaires] = useState(1);
  const [format, setFormat] = useState<FormatEtiquetteQr>(prefsInit.formatEtiquette);
  const [afficherPrix, setAfficherPrix] = useState(prefsInit.afficherPrixEtiquette);
  const [afficherBoutique, setAfficherBoutique] = useState(prefsInit.afficherBoutiqueEtiquette);
  const [afficherRef, setAfficherRef] = useState(prefsInit.afficherRefEtiquette);
  const [afficherCodeBarre1D, setAfficherCodeBarre1D] = useState(
    prefsInit.afficherCodeBarre1DEtiquette
  );
  const [copie, setCopie] = useState(false);
  const [enCours, setEnCours] = useState<'png' | 'pdf' | 'print' | null>(null);
  const [info, setInfo] = useState('');
  const timerInfoRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timerCopieRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setExemplaires(1);
    setCopie(false);
    setInfo('');
    const p = chargerPreferencesScan();
    setFormat(p.formatEtiquette);
    setAfficherPrix(p.afficherPrixEtiquette);
    setAfficherBoutique(p.afficherBoutiqueEtiquette);
    setAfficherRef(p.afficherRefEtiquette);
    setAfficherCodeBarre1D(p.afficherCodeBarre1DEtiquette);
  }, [produit?.id]);

  useEffect(() => {
    return () => {
      if (timerInfoRef.current) clearTimeout(timerInfoRef.current);
      if (timerCopieRef.current) clearTimeout(timerCopieRef.current);
    };
  }, []);

  const codeQr = produit ? obtenirCodeQrProduit(produit) : '';
  const valeurCb = produit ? produit.codeBarre.trim() || codeQr : '';
  const codeBarreDataUrl = useMemo(
    () => (afficherCodeBarre1D && valeurCb ? genererImageCodeBarreDataUrl(valeurCb) : ''),
    [afficherCodeBarre1D, valeurCb]
  );

  if (!produit) return null;

  const boutiqueAffichee = nomBoutique.trim() || 'FLASH-SHOP';
  const options = {
    format,
    afficherPrix,
    afficherBoutique,
    afficherRef,
    afficherCodeBarre1D,
  };

  const majFormat = (f: FormatEtiquetteQr) => {
    setFormat(f);
    sauvegarderPreferencesScan({ formatEtiquette: f });
  };

  const basculerOption = (
    cle:
      | 'afficherPrixEtiquette'
      | 'afficherBoutiqueEtiquette'
      | 'afficherRefEtiquette'
      | 'afficherCodeBarre1DEtiquette',
    valeur: boolean,
    setter: (v: boolean) => void
  ) => {
    setter(valeur);
    sauvegarderPreferencesScan({ [cle]: valeur });
  };

  const afficherInfo = (message: string) => {
    setInfo(message);
    if (timerInfoRef.current) clearTimeout(timerInfoRef.current);
    timerInfoRef.current = setTimeout(() => setInfo(''), 4000);
  };

  const copierCode = async () => {
    try {
      await navigator.clipboard.writeText(codeQr);
      setCopie(true);
      if (timerCopieRef.current) clearTimeout(timerCopieRef.current);
      timerCopieRef.current = setTimeout(() => setCopie(false), 1800);
    } catch {
      afficherInfo(`Code QR : ${codeQr}`);
    }
  };

  const gererPng = async () => {
    try {
      setEnCours('png');
      await telechargerEtiquetteQrPng(produit, devise, boutiqueAffichee, options);
      afficherInfo('Étiquette PNG téléchargée.');
    } catch {
      afficherInfo("Impossible de générer l'image PNG.");
    } finally {
      setEnCours(null);
    }
  };

  const gererPdf = async () => {
    try {
      setEnCours('pdf');
      await telechargerPlancheQrPdf(
        [produit],
        devise,
        boutiqueAffichee,
        exemplaires,
        undefined,
        options
      );
      afficherInfo(
        exemplaires > 1
          ? `PDF (${exemplaires} étiquettes) téléchargé.`
          : 'Étiquette PDF téléchargée.'
      );
    } catch {
      afficherInfo('Impossible de générer le fichier PDF.');
    } finally {
      setEnCours(null);
    }
  };

  const gererImpression = async () => {
    try {
      setEnCours('print');
      const mode = await imprimerOuTelechargerEtiquetteQr(
        produit,
        devise,
        boutiqueAffichee,
        exemplaires,
        options
      );
      if (mode === 'pdf_download') {
        afficherInfo(
          exemplaires > 1
            ? `PDF (${exemplaires} étiquettes) prêt à imprimer.`
            : 'Étiquette PDF téléchargée pour impression.'
        );
      }
    } catch {
      afficherInfo("Impossible de lancer l'impression.");
    } finally {
      setEnCours(null);
    }
  };

  return (
    <div
      className="print-container fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-slate-900/55 p-4 dark:bg-slate-950/75"
      onClick={onFermer}
    >
      <div
        className="print-sheet max-h-[94dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl bg-white p-5 shadow-xl dark:border dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="no-print mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-[#0A3072] dark:text-blue-400" />
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Étiquette QR / Code-barres
            </h3>
          </div>
          <button
            type="button"
            onClick={onFermer}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Fermer la fenêtre du code QR"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Aperçu de l'étiquette imprimable */}
        <div className="mx-auto max-w-[270px] overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-white text-center shadow-xs">
          {afficherBoutique && (
            <div className="facture-entete bg-[#0A3072] px-3 py-2 text-xs font-bold uppercase tracking-wider text-white">
              {boutiqueAffichee}
            </div>
          )}
          <div className="space-y-2 p-4">
            <div className="line-clamp-2 text-sm font-bold leading-snug text-slate-900">
              {produit.nom}
            </div>
            <div className="flex justify-center">
              <QrCodeImage
                valeur={codeQr}
                taille={320}
                alt={`Code QR de ${produit.nom}`}
                className="h-40 w-40 border border-slate-100"
              />
            </div>
            <div className="flex items-center justify-center gap-1.5">
              <span className="font-mono text-xs font-bold tracking-wide text-slate-700">
                {codeQr}
              </span>
              <button
                type="button"
                onClick={() => void copierCode()}
                className="no-print inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                title="Copier le code QR"
                aria-label="Copier le code QR"
              >
                {copie ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </div>
            {afficherCodeBarre1D && codeBarreDataUrl && (
              <div className="pt-1">
                <img
                  src={codeBarreDataUrl}
                  alt={`Code-barres ${valeurCb}`}
                  className="mx-auto h-10 w-auto max-w-full object-contain"
                />
              </div>
            )}
            {(afficherPrix || afficherRef) && (
              <div className="border-t border-slate-100 pt-2">
                {afficherPrix && (
                  <div className="font-mono text-lg font-extrabold text-[#0A3072] tabular-nums">
                    {formatPrix(produit.prixVente, devise)}
                  </div>
                )}
                {afficherRef && (
                  <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                    Réf. {produit.reference}
                    {produit.codeBarre ? ` · CB ${produit.codeBarre}` : ''}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Format d'impression (A4 ou Thermique) */}
        <div className="no-print mt-4 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Format d&apos;étiquette
            </label>
            <select
              value={format}
              onChange={(e) => majFormat(e.target.value as FormatEtiquetteQr)}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {OPTIONS_FORMAT_ETIQUETTE.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label} — {opt.detail}
                </option>
              ))}
            </select>
          </div>

          {/* Options d'affichage */}
          <div className="grid grid-cols-2 gap-1.5 text-xs">
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
              <input
                type="checkbox"
                checked={afficherBoutique}
                onChange={(e) =>
                  basculerOption('afficherBoutiqueEtiquette', e.target.checked, setAfficherBoutique)
                }
                className="h-3.5 w-3.5 rounded accent-[#0A3072]"
              />
              Nom boutique
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
              <input
                type="checkbox"
                checked={afficherPrix}
                onChange={(e) =>
                  basculerOption('afficherPrixEtiquette', e.target.checked, setAfficherPrix)
                }
                className="h-3.5 w-3.5 rounded accent-[#0A3072]"
              />
              Prix de vente
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
              <input
                type="checkbox"
                checked={afficherRef}
                onChange={(e) =>
                  basculerOption('afficherRefEtiquette', e.target.checked, setAfficherRef)
                }
                className="h-3.5 w-3.5 rounded accent-[#0A3072]"
              />
              Référence
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
              <input
                type="checkbox"
                checked={afficherCodeBarre1D}
                onChange={(e) =>
                  basculerOption(
                    'afficherCodeBarre1DEtiquette',
                    e.target.checked,
                    setAfficherCodeBarre1D
                  )
                }
                className="h-3.5 w-3.5 rounded accent-[#0A3072]"
              />
              Code-barres 1D
            </label>
          </div>

          {/* Nombre d'étiquettes */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Nombre d&apos;étiquettes (impression / PDF)
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {CHOIX_EXEMPLAIRES.map((nb) => (
                <button
                  key={nb}
                  type="button"
                  onClick={() => setExemplaires(nb)}
                  className={`h-8 min-w-[2.5rem] rounded-lg border px-2 font-mono text-xs font-semibold transition-colors ${
                    exemplaires === nb
                      ? 'border-[#0A3072] bg-[#0A3072] text-white dark:border-blue-600 dark:bg-blue-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  ×{nb}
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={120}
                value={exemplaires}
                onChange={(e) =>
                  setExemplaires(Math.max(1, Math.min(120, Math.floor(Number(e.target.value) || 1))))
                }
                aria-label="Quantité personnalisée"
                className="h-8 w-16 rounded-lg border border-slate-200 bg-slate-50 px-2 text-center font-mono text-xs font-bold text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        {info && (
          <div className="no-print mt-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-200">
            {info}
          </div>
        )}

        <div className="no-print mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={enCours !== null}
            onClick={() => void gererPng()}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="h-4 w-4" />
            Image PNG
          </button>
          <button
            type="button"
            disabled={enCours !== null}
            onClick={() => void gererPdf()}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <FileText className="h-4 w-4" />
            PDF (×{exemplaires})
          </button>
          <button
            type="button"
            disabled={enCours !== null}
            onClick={() => void gererImpression()}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#0A3072] px-3 text-xs font-semibold text-white hover:bg-blue-900 disabled:opacity-60 dark:bg-blue-700 dark:hover:bg-blue-600"
          >
            <Printer className="h-4 w-4" />
            Imprimer
          </button>
          <button
            type="button"
            onClick={onFermer}
            className="h-9 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
