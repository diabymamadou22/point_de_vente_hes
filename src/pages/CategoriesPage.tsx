import { FormEvent, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { Categorie, Produit } from '../types';
import { genererId } from '../utils/format';

interface CategoriesPageProps {
  categories: Categorie[];
  produits: Produit[];
  onAjouterCategorie: (categorie: Categorie) => void;
  onModifierCategorie: (categorie: Categorie) => void;
  onSupprimerCategorie: (id: string) => void;
}

export default function CategoriesPage({
  categories,
  produits,
  onAjouterCategorie,
  onModifierCategorie,
  onSupprimerCategorie,
}: CategoriesPageProps) {
  const toast = useToast();
  const [nom, setNom] = useState('');
  const [description, setDescription] = useState('');
  const [categorieEnEdition, setCategorieEnEdition] = useState<Categorie | null>(null);
  const [messageErreur, setMessageErreur] = useState('');

  const compterProduits = (categorieId: string) =>
    produits.filter((p) => p.categorieId === categorieId).length;

  const demarrerEdition = (cat: Categorie) => {
    setCategorieEnEdition(cat);
    setNom(cat.nom);
    setDescription(cat.description);
    setMessageErreur('');
  };

  const annulerEdition = () => {
    setCategorieEnEdition(null);
    setNom('');
    setDescription('');
    setMessageErreur('');
  };

  const soumettre = (e: FormEvent) => {
    e.preventDefault();
    const nomPropre = nom.trim();
    if (!nomPropre) {
      setMessageErreur('Le nom de la catégorie est obligatoire.');
      return;
    }

    const doublon = categories.some(
      (c) =>
        c.id !== categorieEnEdition?.id &&
        c.nom.trim().toLowerCase() === nomPropre.toLowerCase()
    );
    if (doublon) {
      setMessageErreur(`La catégorie "${nomPropre}" existe déjà.`);
      return;
    }

    if (categorieEnEdition) {
      onModifierCategorie({
        ...categorieEnEdition,
        nom: nomPropre,
        description: description.trim(),
      });
    } else {
      onAjouterCategorie({
        id: genererId('cat'),
        nom: nomPropre,
        description: description.trim(),
      });
    }

    annulerEdition();
  };

  const tenterSuppression = (cat: Categorie) => {
    const nb = compterProduits(cat.id);
    if (nb > 0) {
      const msg = `Impossible de supprimer "${cat.nom}" : ${nb} produit(s) utilisent encore cette catégorie.`;
      setMessageErreur(msg);
      toast.erreur('Suppression refusée', msg);
      return;
    }
    setMessageErreur('');
    onSupprimerCategorie(cat.id);
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      {/* Formulaire d'ajout / modification */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-1">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {categorieEnEdition ? 'Modifier la catégorie' : 'Nouvelle catégorie'}
          </h2>
          {categorieEnEdition && (
            <button
              type="button"
              onClick={annulerEdition}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <form onSubmit={soumettre} className="space-y-4">
          {messageErreur && (
            <div className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border dark:border-red-800/70 dark:bg-red-950/40 dark:text-red-300">
              {messageErreur}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Nom de la catégorie *
            </label>
            <input
              type="text"
              required
              value={nom}
              onChange={(e) => setNom(e.target.value)}
              placeholder="Ex: Jus naturels"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Jus frais, nectars, boissons gazeuses, eaux..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              {categorieEnEdition ? 'Mettre à jour' : 'Ajouter'}
            </button>
            {categorieEnEdition && (
              <button
                type="button"
                onClick={annulerEdition}
                className="h-9 rounded-lg border border-slate-200 px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 sm:text-sm"
              >
                Annuler
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Liste des catégories */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
        <div className="border-b border-slate-200 px-4 py-3.5 dark:border-slate-800 sm:px-5 sm:py-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Liste des catégories ({categories.length})
          </h2>
        </div>

        {/* Vue cartes mobile (< md) */}
        <div className="divide-y divide-slate-100 dark:divide-slate-800 md:hidden">
          {categories.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Aucune catégorie enregistrée.
            </p>
          ) : (
            categories.map((cat) => (
              <div key={cat.id} className="flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {cat.nom}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {cat.description || '—'}
                  </div>
                  <div className="mt-1 font-mono text-xs font-semibold text-blue-700 tabular-nums dark:text-blue-400">
                    {compterProduits(cat.id)} produit(s)
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => demarrerEdition(cat)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
                    aria-label={`Modifier ${cat.nom}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => tenterSuppression(cat)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-600 text-white hover:bg-red-700"
                    aria-label={`Supprimer ${cat.nom}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="bg-[#0D357A] text-xs font-semibold text-white dark:bg-slate-800 dark:text-slate-100">
                <th className="px-4 py-3">Nom</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3 text-right">Produits</th>
                <th className="px-4 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {categories.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    Aucune catégorie enregistrée.
                  </td>
                </tr>
              ) : (
                categories.map((cat) => (
                  <tr key={cat.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/60">
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100">
                      {cat.nom}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                      {cat.description || '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-slate-800 tabular-nums dark:text-slate-200">
                      {compterProduits(cat.id)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => demarrerEdition(cat)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
                          title="Modifier"
                          aria-label={`Modifier ${cat.nom}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => tenterSuppression(cat)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-red-600 text-white hover:bg-red-700"
                          title="Supprimer"
                          aria-label={`Supprimer ${cat.nom}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
