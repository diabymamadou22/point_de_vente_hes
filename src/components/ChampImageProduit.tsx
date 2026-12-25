import { ChangeEvent, useRef, useState } from 'react';
import { Camera, ImagePlus, Package, Trash2 } from 'lucide-react';
import { compresserImageProduit } from '../utils/imageProduit';

interface ChampImageProduitProps {
  valeur: string;
  nomProduit?: string;
  onChange: (imageDataUrl: string) => void;
  compact?: boolean;
}

export default function ChampImageProduit({
  valeur,
  nomProduit,
  onChange,
  compact = false,
}: ChampImageProduitProps) {
  const inputGalerieRef = useRef<HTMLInputElement | null>(null);
  const inputCameraRef = useRef<HTMLInputElement | null>(null);
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState('');

  const traiterFichier = async (e: ChangeEvent<HTMLInputElement>) => {
    const fichier = e.target.files?.[0];
    e.target.value = '';
    if (!fichier) return;

    setErreur('');
    setChargement(true);
    try {
      const dataUrl = await compresserImageProduit(fichier);
      onChange(dataUrl);
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Impossible d'importer cette image.");
    } finally {
      setChargement(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <div
        className={`flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/80 dark:border-slate-700 dark:bg-slate-800/60 ${
          compact ? 'p-2.5' : 'p-3'
        }`}
      >
        <div
          className={`flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 ${
            compact ? 'h-14 w-14' : 'h-18 w-18 sm:h-20 sm:w-20'
          }`}
        >
          {valeur ? (
            <img
              src={valeur}
              alt={nomProduit ? `Photo de ${nomProduit}` : 'Aperçu produit'}
              className="h-full w-full object-cover"
            />
          ) : (
            <Package className="h-6 w-6 text-slate-300 dark:text-slate-600" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Photo du produit (optionnel)
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              ref={inputGalerieRef}
              type="file"
              accept="image/*"
              onChange={(e) => void traiterFichier(e)}
              className="hidden"
            />
            <input
              ref={inputCameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => void traiterFichier(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={chargement}
              onClick={() => inputGalerieRef.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0A3072] px-2.5 text-xs font-semibold text-white hover:bg-blue-900 disabled:opacity-60 dark:bg-blue-700 dark:hover:bg-blue-600"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              {chargement ? 'Traitement…' : valeur ? 'Changer' : 'Choisir photo'}
            </button>
            <button
              type="button"
              disabled={chargement}
              onClick={() => inputCameraRef.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Camera className="h-3.5 w-3.5" />
              Caméra
            </button>
            {valeur && (
              <button
                type="button"
                onClick={() => {
                  setErreur('');
                  onChange('');
                }}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-200 bg-white px-2 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-950/40"
                title="Retirer la photo"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Retirer
              </button>
            )}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Affichée dans la caisse et la fiche produit (compressée automatiquement).
          </p>
        </div>
      </div>

      {erreur && (
        <p className="text-[11px] font-medium text-red-600 dark:text-red-400">{erreur}</p>
      )}
    </div>
  );
}
