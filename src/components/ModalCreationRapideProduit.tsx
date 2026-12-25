import { FormEvent, useEffect, useRef, useState } from 'react';
import { AlertTriangle, PlusCircle, X } from 'lucide-react';
import ChampImageProduit from './ChampImageProduit';
import { useScannerDouchette } from '../hooks/useScannerDouchette';
import { jouerBipScan } from '../services/audioScan';
import { chargerPreferencesScan } from '../services/preferencesScan';
import {
  corrigerQwertyVersAzerty,
  detecterProbableQwertyAzerty,
  genererCodeQr,
  genererReferenceProduit,
  obtenirCodeQrProduit,
  validerCodeBarreEan,
} from '../services/qrCode';
import { Categorie, Produit } from '../types';
import { genererId } from '../utils/format';

interface ModalCreationRapideProduitProps {
  ouvert: boolean;
  codeInitial: string;
  produits: Produit[];
  categories: Categorie[];
  devise: string;
  onCreer: (produit: Produit) => void;
  onFermer: () => void;
}

export default function ModalCreationRapideProduit({
  ouvert,
  codeInitial,
  produits,
  categories,
  devise,
  onCreer,
  onFermer,
}: ModalCreationRapideProduitProps) {
  const [nom, setNom] = useState('');
  const [categorieId, setCategorieId] = useState('');
  const [reference, setReference] = useState('');
  const [codeBarre, setCodeBarre] = useState('');
  const [prixAchat, setPrixAchat] = useState('0');
  const [prixVente, setPrixVente] = useState('');
  const [stock, setStock] = useState('1');
  const [seuil, setSeuil] = useState('3');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [erreur, setErreur] = useState('');
  const etaitOuvertRef = useRef(false);
  const produitsRef = useRef(produits);
  const categoriesRef = useRef(categories);
  produitsRef.current = produits;
  categoriesRef.current = categories;

  useEffect(() => {
    if (ouvert && !etaitOuvertRef.current) {
      setNom('');
      setCategorieId(categoriesRef.current[0]?.id ?? '');
      setReference(genererReferenceProduit(produitsRef.current));
      setCodeBarre(codeInitial.trim());
      setPrixAchat('0');
      setPrixVente('');
      setStock('1');
      setSeuil('3');
      setImageDataUrl('');
      setErreur('');
    }
    etaitOuvertRef.current = ouvert;
  }, [ouvert, codeInitial]);

  useScannerDouchette({
    actif: ouvert,
    onScan: (code) => {
      const propre = detecterProbableQwertyAzerty(code)
        ? corrigerQwertyVersAzerty(code)
        : code;
      setCodeBarre(propre);
      if (chargerPreferencesScan().sonActif) jouerBipScan('succes');
    },
  });

  if (!ouvert) return null;

  const verifEan = validerCodeBarreEan(codeBarre);

  const soumettre = (e: FormEvent) => {
    e.preventDefault();
    const nomPropre = nom.trim();
    const refPropre = reference.trim() || genererReferenceProduit(produits);
    const cbPropre = codeBarre.trim();
    const pa = Number(prixAchat || 0);
    const pv = Number(prixVente);
    const qteStock = Math.max(0, Math.floor(Number(stock) || 0));
    const qteSeuil = Math.max(0, Math.floor(Number(seuil) || 0));

    if (!nomPropre) {
      setErreur('Veuillez saisir le nom du produit.');
      return;
    }
    if (Number.isNaN(pv) || pv <= 0) {
      setErreur('Veuillez saisir un prix de vente valide (> 0).');
      return;
    }
    if (cbPropre) {
      const doublon = produits.find(
        (p) => p.codeBarre.trim() && p.codeBarre.trim().toLowerCase() === cbPropre.toLowerCase()
      );
      if (doublon) {
        setErreur(`Ce code-barres est déjà utilisé par "${doublon.nom}".`);
        return;
      }
    }

    const codesExistants = produits.map((p) => obtenirCodeQrProduit(p));
    const codeQr = genererCodeQr(refPropre, codesExistants);

    onCreer({
      id: genererId('prod'),
      reference: refPropre,
      codeBarre: cbPropre,
      codeQr,
      nom: nomPropre,
      description: '',
      categorieId: categorieId || categories[0]?.id || '',
      prixAchat: Number.isNaN(pa) || pa < 0 ? 0 : pa,
      prixVente: pv,
      stock: qteStock,
      seuil: qteSeuil,
      dateAjout: new Date().toISOString(),
      imageDataUrl: imageDataUrl || undefined,
    });
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-slate-950/70 p-4"
      onClick={onFermer}
    >
      <div
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl bg-white p-5 shadow-2xl dark:border dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <PlusCircle className="h-5 w-5 text-[#0A3072] dark:text-blue-400" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Création rapide d&apos;article
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                L&apos;article sera ajouté au catalogue et directement au panier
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

        <form onSubmit={soumettre} className="space-y-3">
          {erreur && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {erreur}
            </div>
          )}

          <ChampImageProduit
            valeur={imageDataUrl}
            nomProduit={nom}
            onChange={setImageDataUrl}
            compact
          />

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Nom du produit *
            </label>
            <input
              type="text"
              autoFocus
              required
              value={nom}
              onChange={(e) => setNom(e.target.value)}
              placeholder="Ex: Jus d'orange 50cl"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Code-barres scanné
              </label>
              <input
                type="text"
                value={codeBarre}
                onChange={(e) => setCodeBarre(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.code === 'NumpadEnter') {
                    e.preventDefault();
                    const val = e.currentTarget.value.trim();
                    if (val) {
                      setCodeBarre(
                        detecterProbableQwertyAzerty(val) ? corrigerQwertyVersAzerty(val) : val
                      );
                      if (chargerPreferencesScan().sonActif) jouerBipScan('succes');
                    }
                  }
                }}
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Catégorie
              </label>
              <select
                value={categorieId}
                onChange={(e) => setCategorieId(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nom}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!verifEan.valide && verifEan.message && (
            <div className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{verifEan.message}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Prix d&apos;achat ({devise})
              </label>
              <input
                type="number"
                min={0}
                value={prixAchat}
                onChange={(e) => setPrixAchat(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Prix de vente ({devise}) *
              </label>
              <input
                type="number"
                min={1}
                required
                value={prixVente}
                onChange={(e) => setPrixVente(e.target.value)}
                placeholder="Ex: 1000"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Référence
              </label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Stock initial
              </label>
              <input
                type="number"
                min={0}
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Seuil alerte
              </label>
              <input
                type="number"
                min={0}
                value={seuil}
                onChange={(e) => setSeuil(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onFermer}
              className="h-9 rounded-lg border border-slate-200 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0A3072] px-4 text-xs font-semibold text-white hover:bg-blue-900 dark:bg-blue-700 dark:hover:bg-blue-600"
            >
              <PlusCircle className="h-4 w-4" />
              Créer &amp; ajouter au panier
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
