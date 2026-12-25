import { useEffect, useMemo, useRef, useState } from 'react';
import Header from './components/Header';
import MobileBottomNav from './components/MobileBottomNav';
import Sidebar from './components/Sidebar';
import { useToast } from './context/ToastContext';
import CategoriesPage from './pages/CategoriesPage';
import ConnexionPage from './pages/ConnexionPage';
import CreditsPage from './pages/CreditsPage';
import DashboardPage from './pages/DashboardPage';
import DepensesPage from './pages/DepensesPage';
import HistoriqueVentesPage from './pages/HistoriqueVentesPage';
import ParametresPage from './pages/ParametresPage';
import ProduitsPage from './pages/ProduitsPage';
import RapportsPage from './pages/RapportsPage';
import StocksPage from './pages/StocksPage';
import UtilisateursPage from './pages/UtilisateursPage';
import VentesCaissePage from './pages/VentesCaissePage';
import {
  authentifierUtilisateur,
  chargerSession,
  getPageDefautRole,
  peutAccederPage,
  sauvegarderSession,
} from './services/auth';
import {
  aSauvegardeLocalStorage,
  chargerBase,
  demanderStockagePersistant,
  sauvegarderBase,
  verifierRestaurationLocale,
} from './services/database';
import { verifierDepenseAutorisee } from './services/depenses';
import { prechargerLogoPdf } from './services/logoPdf';
import { genererCodeQr, obtenirCodeQrProduit } from './services/qrCode';
import {
  ApportCaisse,
  BaseDonnees,
  Categorie,
  Depense,
  MouvementStock,
  PageId,
  PaiementCredit,
  ParametresBoutique,
  Produit,
  SessionUtilisateur,
  ThemeApparence,
  Utilisateur,
  Vente,
} from './types';
import { genererId, getStatutStock } from './utils/format';

export default function App() {
  const toast = useToast();
  // Chargement initial de la base locale et de la session
  const [donnees, setDonnees] = useState<BaseDonnees>(() => chargerBase());
  const [session, setSession] = useState<SessionUtilisateur | null>(() => chargerSession());
  const [pageActive, setPageActive] = useState<PageId>(() => {
    const s = chargerSession();
    return s ? getPageDefautRole(s.role) : 'produits';
  });
  const [menuMobileOuvert, setMenuMobileOuvert] = useState(false);
  const [menuDesktopMasque, setMenuDesktopMasque] = useState<boolean>(() => {
    try {
      return localStorage.getItem('flash_shop_sidebar_masquee') === '1';
    } catch {
      return false;
    }
  });

  const basculerMenuDesktop = () => {
    setMenuDesktopMasque((prev) => {
      const suivant = !prev;
      try {
        localStorage.setItem('flash_shop_sidebar_masquee', suivant ? '1' : '0');
      } catch {
        // Ignoré si le stockage local est bloqué
      }
      return suivant;
    });
  };

  const pretPourSauvegardeRef = useRef<boolean>(aSauvegardeLocalStorage());
  const donneesRef = useRef<BaseDonnees>(donnees);
  donneesRef.current = donnees;

  // Demande de stockage persistant + restauration depuis IndexedDB si nécessaire
  useEffect(() => {
    void demanderStockagePersistant();
    if (pretPourSauvegardeRef.current) {
      return;
    }
    let annule = false;
    void verifierRestaurationLocale()
      .then((restauree) => {
        if (annule) return;
        pretPourSauvegardeRef.current = true;
        if (restauree) {
          setDonnees(restauree);
        } else {
          sauvegarderBase(donneesRef.current);
        }
      })
      .catch(() => {
        if (!annule) {
          pretPourSauvegardeRef.current = true;
        }
      });
    return () => {
      annule = true;
    };
  }, []);

  // Sauvegarde automatique dans localStorage et IndexedDB à chaque modification
  useEffect(() => {
    if (!pretPourSauvegardeRef.current) return;
    sauvegarderBase(donnees);
  }, [donnees]);

  // Sauvegarde de la session active
  useEffect(() => {
    sauvegarderSession(session);
  }, [session]);

  // Précharge le logo (par défaut ou personnalisé) pour l'impression et les PDF
  useEffect(() => {
    void prechargerLogoPdf(donnees.parametres.logoDataUrl);
  }, [donnees.parametres.logoDataUrl]);

  // Synchronise la classe .dark sur <html>, color-scheme et la couleur système
  const appliquerThemeDom = (theme: ThemeApparence) => {
    const estSombre = theme === 'sombre';
    const root = document.documentElement;
    root.classList.toggle('dark', estSombre);
    document.body.classList.remove('dark');
    root.style.colorScheme = estSombre ? 'dark' : 'light';
    const metaScheme = document.querySelector('meta[name="color-scheme"]');
    if (metaScheme) {
      metaScheme.setAttribute('content', estSombre ? 'dark' : 'light');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', estSombre ? '#0f172a' : '#0A3072');
    }
  };

  useEffect(() => {
    appliquerThemeDom(donnees.parametres.theme === 'sombre' ? 'sombre' : 'clair');
  }, [donnees.parametres.theme]);

  // Active le mode tactile agrandi lorsque la boutique utilise une machine POS
  useEffect(() => {
    document.documentElement.classList.toggle('mode-pdv', Boolean(donnees.parametres.modePdv));
  }, [donnees.parametres.modePdv]);

  // Liste des produits ayant atteint ou dépassé leur seuil minimal
  const produitsEnAlerte = useMemo(
    () => donnees.produits.filter((p) => getStatutStock(p.stock, p.seuil) !== 'en_stock'),
    [donnees.produits]
  );

  // --- Authentification ---
  const gererConnexion = (nomUtilisateur: string, motDePasse: string): boolean => {
    const nouvelleSession = authentifierUtilisateur(
      nomUtilisateur,
      motDePasse,
      donnees.utilisateurs,
      donnees.parametres.codeMaitreAdmin
    );
    if (!nouvelleSession) {
      return false;
    }
    setSession(nouvelleSession);
    setPageActive(getPageDefautRole(nouvelleSession.role));
    return true;
  };

  const gererDeconnexion = () => {
    setSession(null);
    setMenuMobileOuvert(false);
  };

  const changerPage = (page: PageId) => {
    if (!session) return;
    if (peutAccederPage(session.role, page)) {
      setPageActive(page);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  };

  // --- Opérations CRUD Produits ---
  const ajouterProduit = (produit: Produit) => {
    setDonnees((prev) => {
      const codesExistants = prev.produits.map((p) => obtenirCodeQrProduit(p));
      const codeQr =
        produit.codeQr?.trim() || genererCodeQr(produit.reference || produit.id, codesExistants);
      return {
        ...prev,
        produits: [{ ...produit, codeQr }, ...prev.produits],
      };
    });
  };

  const modifierProduit = (produitModifie: Produit) => {
    setDonnees((prev) => {
      const codesExistants = prev.produits
        .filter((p) => p.id !== produitModifie.id)
        .map((p) => obtenirCodeQrProduit(p));
      const codeQr =
        produitModifie.codeQr?.trim() ||
        genererCodeQr(produitModifie.reference || produitModifie.id, codesExistants);
      return {
        ...prev,
        produits: prev.produits.map((p) =>
          p.id === produitModifie.id ? { ...produitModifie, codeQr } : p
        ),
      };
    });
  };

  const supprimerProduit = (id: string) => {
    const cible = donnees.produits.find((p) => p.id === id);
    setDonnees((prev) => ({
      ...prev,
      produits: prev.produits.filter((p) => p.id !== id),
    }));
    toast.succes(
      'Produit supprimé',
      cible ? `${cible.nom} a été retiré du catalogue.` : 'Produit supprimé.'
    );
  };

  // --- Opérations CRUD Catégories ---
  const ajouterCategorie = (categorie: Categorie) => {
    setDonnees((prev) => ({
      ...prev,
      categories: [...prev.categories, categorie],
    }));
  };

  const modifierCategorie = (categorieModifiee: Categorie) => {
    setDonnees((prev) => ({
      ...prev,
      categories: prev.categories.map((c) =>
        c.id === categorieModifiee.id ? categorieModifiee : c
      ),
    }));
  };

  const supprimerCategorie = (id: string) => {
    const cible = donnees.categories.find((c) => c.id === id);
    setDonnees((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c.id !== id),
    }));
    toast.succes(
      'Catégorie supprimée',
      cible ? `"${cible.nom}" a été supprimée.` : 'Catégorie supprimée.'
    );
  };

  // --- Ventes & Suppression du Chiffre d'affaires ---
  const validerVente = (vente: Vente) => {
    setDonnees((prev) => {
      const quantitesVendues = new Map<string, number>();
      for (const ligne of vente.lignes) {
        quantitesVendues.set(
          ligne.produitId,
          (quantitesVendues.get(ligne.produitId) ?? 0) + ligne.quantite
        );
      }

      const produitsMisAJour = prev.produits.map((produit) => {
        const qte = quantitesVendues.get(produit.id);
        if (!qte) return produit;
        return {
          ...produit,
          stock: Math.max(0, produit.stock - qte),
        };
      });

      return {
        ...prev,
        produits: produitsMisAJour,
        ventes: [vente, ...prev.ventes],
      };
    });
  };

  const supprimerVente = (id: string) => {
    const cible = donnees.ventes.find((v) => v.id === id);
    setDonnees((prev) => {
      const venteASupprimer = prev.ventes.find((v) => v.id === id);
      if (!venteASupprimer) return prev;

      const quantitesParProduit = new Map<string, number>();
      for (const ligne of venteASupprimer.lignes) {
        quantitesParProduit.set(
          ligne.produitId,
          (quantitesParProduit.get(ligne.produitId) ?? 0) + ligne.quantite
        );
      }

      const produitsRestaures = prev.produits.map((p) => {
        const qte = quantitesParProduit.get(p.id);
        return qte ? { ...p, stock: p.stock + qte } : p;
      });

      const maintenant = new Date().toISOString();
      const mouvementsRetour: MouvementStock[] = venteASupprimer.lignes.map((ligne) => ({
        id: genererId('mvt'),
        produitId: ligne.produitId,
        nomProduit: ligne.nomProduit,
        type: 'entree',
        quantite: ligne.quantite,
        motif: `Annulation facture ${venteASupprimer.numeroFacture}`,
        date: maintenant,
      }));

      return {
        ...prev,
        produits: produitsRestaures,
        ventes: prev.ventes.filter((v) => v.id !== id),
        mouvementsStock: [...mouvementsRetour, ...prev.mouvementsStock],
      };
    });
    toast.succes(
      'Facture annulée',
      cible
        ? `${cible.numeroFacture} supprimée et stock restauré.`
        : 'Facture supprimée et stock restauré.'
    );
  };

  const supprimerChiffreAffaires = () => {
    setDonnees((prev) => ({
      ...prev,
      ventes: [],
    }));
    toast.succes("Chiffre d'affaires réinitialisé", 'Toutes les factures ont été supprimées.');
  };

  const enregistrerPaiementCredit = (venteId: string, paiement: PaiementCredit) => {
    setDonnees((prev) => ({
      ...prev,
      ventes: prev.ventes.map((v) => {
        if (v.id !== venteId) return v;
        const payeActuel = v.montantPaye ?? 0;
        const nouveauPaye = Math.min(v.total, payeActuel + paiement.montant);
        return {
          ...v,
          montantPaye: nouveauPaye,
          paiementsCredit: [...(v.paiementsCredit ?? []), paiement],
        };
      }),
    }));
  };

  const modifierEcheanceCredit = (venteId: string, nouvelleDate?: string) => {
    setDonnees((prev) => ({
      ...prev,
      ventes: prev.ventes.map((v) =>
        v.id === venteId
          ? {
              ...v,
              dateEcheanceCredit: nouvelleDate?.trim() || undefined,
            }
          : v
      ),
    }));
  };

  // --- Mouvement de stock manuel (entrée ou sortie) ---
  const enregistrerMouvementStock = (mouvement: MouvementStock) => {
    setDonnees((prev) => {
      const produitsMisAJour = prev.produits.map((p) => {
        if (p.id !== mouvement.produitId) return p;
        const nouveauStock =
          mouvement.type === 'entree'
            ? p.stock + mouvement.quantite
            : Math.max(0, p.stock - mouvement.quantite);
        return { ...p, stock: nouveauStock };
      });

      return {
        ...prev,
        produits: produitsMisAJour,
        mouvementsStock: [mouvement, ...prev.mouvementsStock],
      };
    });
    toast.succes(
      mouvement.type === 'entree' ? 'Entrée de stock enregistrée' : 'Sortie de stock enregistrée',
      `${mouvement.nomProduit} (${mouvement.type === 'entree' ? '+' : '-'}${mouvement.quantite}).`
    );
  };

  const enregistrerMouvementsStockLot = (mouvements: MouvementStock[]) => {
    if (mouvements.length === 0) return;
    setDonnees((prev) => {
      const deltas = new Map<string, number>();
      for (const m of mouvements) {
        const d = m.type === 'entree' ? m.quantite : -m.quantite;
        deltas.set(m.produitId, (deltas.get(m.produitId) ?? 0) + d);
      }
      const produitsMisAJour = prev.produits.map((p) => {
        const d = deltas.get(p.id);
        if (!d) return p;
        return { ...p, stock: Math.max(0, p.stock + d) };
      });
      return {
        ...prev,
        produits: produitsMisAJour,
        mouvementsStock: [...mouvements, ...prev.mouvementsStock],
      };
    });
    toast.succes(
      'Inventaire appliqué',
      `${mouvements.length} ajustement(s) de stock enregistré(s).`
    );
  };

  // --- Dépenses & Apports de caisse ---
  const ajouterDepense = (depense: Depense) => {
    const verif = verifierDepenseAutorisee(
      depense.montant,
      donnees.ventes,
      donnees.depenses,
      donnees.parametres.devise,
      donnees.apportsCaisse ?? []
    );
    if (!verif.autorise) {
      return;
    }
    setDonnees((prev) => {
      const recheck = verifierDepenseAutorisee(
        depense.montant,
        prev.ventes,
        prev.depenses,
        prev.parametres.devise,
        prev.apportsCaisse ?? []
      );
      if (!recheck.autorise) return prev;
      return {
        ...prev,
        depenses: [depense, ...prev.depenses],
      };
    });
  };

  const supprimerDepense = (id: string) => {
    const cible = donnees.depenses.find((d) => d.id === id);
    setDonnees((prev) => ({
      ...prev,
      depenses: prev.depenses.filter((d) => d.id !== id),
    }));
    toast.succes('Dépense supprimée', cible ? `"${cible.libelle}" supprimée.` : undefined);
  };

  const ajouterApportCaisse = (apport: ApportCaisse) => {
    setDonnees((prev) => ({
      ...prev,
      apportsCaisse: [apport, ...(prev.apportsCaisse ?? [])],
    }));
  };

  const supprimerApportCaisse = (id: string) => {
    const cible = (donnees.apportsCaisse ?? []).find((a) => a.id === id);
    setDonnees((prev) => ({
      ...prev,
      apportsCaisse: (prev.apportsCaisse ?? []).filter((a) => a.id !== id),
    }));
    toast.succes('Apport supprimé', cible ? `"${cible.libelle}" supprimé.` : undefined);
  };

  const restaurerBase = (nouvelleBase: BaseDonnees) => {
    setDonnees(nouvelleBase);
  };

  // --- Utilisateurs & Paramètres ---
  const ajouterUtilisateur = (utilisateur: Utilisateur) => {
    setDonnees((prev) => ({
      ...prev,
      utilisateurs: [...prev.utilisateurs, utilisateur],
    }));
  };

  const modifierUtilisateur = (utilisateurModifie: Utilisateur) => {
    setDonnees((prev) => ({
      ...prev,
      utilisateurs: prev.utilisateurs.map((u) =>
        u.id === utilisateurModifie.id ? utilisateurModifie : u
      ),
    }));
    setSession((prev) =>
      prev && prev.id === utilisateurModifie.id
        ? {
            id: utilisateurModifie.id,
            nom: utilisateurModifie.nom,
            nomUtilisateur: utilisateurModifie.nomUtilisateur,
            role: utilisateurModifie.role,
          }
        : prev
    );
  };

  const supprimerUtilisateur = (id: string) => {
    const cible = donnees.utilisateurs.find((u) => u.id === id);
    setDonnees((prev) => ({
      ...prev,
      utilisateurs: prev.utilisateurs.filter((u) => u.id !== id),
    }));
    toast.succes(
      'Utilisateur supprimé',
      cible ? `Compte "@${cible.nomUtilisateur || cible.nom}" supprimé.` : undefined
    );
  };

  const sauvegarderParametres = (parametres: ParametresBoutique) => {
    setDonnees((prev) => ({
      ...prev,
      parametres,
    }));
  };

  const changerTheme = (nouveauTheme: ThemeApparence) => {
    appliquerThemeDom(nouveauTheme);
    const themeActuel = donnees.parametres.theme ?? 'clair';
    if (themeActuel === nouveauTheme) return;
    setDonnees((prev) => ({
      ...prev,
      parametres: {
        ...prev.parametres,
        theme: nouveauTheme,
      },
    }));
  };

  // Écran de connexion si aucune session n'est active
  if (!session) {
    return <ConnexionPage parametres={donnees.parametres} onConnexion={gererConnexion} />;
  }

  const pageCourante = peutAccederPage(session.role, pageActive)
    ? pageActive
    : getPageDefautRole(session.role);

  return (
    <div className="flex min-h-[100dvh] w-full overflow-x-clip bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <Sidebar
        pageActive={pageCourante}
        role={session.role}
        onChangerPage={changerPage}
        parametres={donnees.parametres}
        theme={donnees.parametres.theme ?? 'clair'}
        onChangerTheme={changerTheme}
        ouvertMobile={menuMobileOuvert}
        onFermerMobile={() => setMenuMobileOuvert(false)}
        masqueDesktop={menuDesktopMasque}
        onBasculerMasqueDesktop={basculerMenuDesktop}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          pageActive={pageCourante}
          session={session}
          produitsEnAlerte={produitsEnAlerte}
          onOuvrirMenu={() => setMenuMobileOuvert(true)}
          menuDesktopMasque={menuDesktopMasque}
          onBasculerMenuDesktop={basculerMenuDesktop}
          onAllerPage={changerPage}
          onDeconnexion={gererDeconnexion}
        />

        <main className="flex-1 p-3 pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] sm:p-6 lg:pb-6">
          {pageCourante === 'dashboard' && (
            <DashboardPage
              donnees={donnees}
              role={session.role}
              onAllerPage={changerPage}
            />
          )}

          {pageCourante === 'produits' && (
            <ProduitsPage
              produits={donnees.produits}
              categories={donnees.categories}
              devise={donnees.parametres.devise}
              nomBoutique={donnees.parametres.nomBoutique}
              lectureSeule={session.role === 'caissier'}
              onAjouterProduit={ajouterProduit}
              onModifierProduit={modifierProduit}
              onSupprimerProduit={supprimerProduit}
            />
          )}

          {pageCourante === 'categories' && (
            <CategoriesPage
              categories={donnees.categories}
              produits={donnees.produits}
              onAjouterCategorie={ajouterCategorie}
              onModifierCategorie={modifierCategorie}
              onSupprimerCategorie={supprimerCategorie}
            />
          )}

          {pageCourante === 'caisse' && (
            <VentesCaissePage
              produits={donnees.produits}
              categories={donnees.categories}
              ventes={donnees.ventes}
              parametres={donnees.parametres}
              nombreVentesExistantes={donnees.ventes.length}
              vendeurNom={session.nomUtilisateur || session.nom}
              onValiderVente={validerVente}
              onAjouterProduit={ajouterProduit}
              onModifierProduit={modifierProduit}
              peutModifierProduit={session.role !== 'caissier'}
            />
          )}

          {pageCourante === 'credits' && (
            <CreditsPage
              ventes={donnees.ventes}
              parametres={donnees.parametres}
              role={session.role}
              onEnregistrerPaiementCredit={enregistrerPaiementCredit}
              onModifierEcheanceCredit={modifierEcheanceCredit}
              onSupprimerVente={supprimerVente}
              onSauvegarderParametres={sauvegarderParametres}
            />
          )}

          {pageCourante === 'historique' && (
            <HistoriqueVentesPage
              ventes={donnees.ventes}
              parametres={donnees.parametres}
              role={session.role}
              onSupprimerVente={supprimerVente}
              onSupprimerChiffreAffaires={supprimerChiffreAffaires}
            />
          )}

          {pageCourante === 'stocks' && (
            <StocksPage
              produits={donnees.produits}
              mouvements={donnees.mouvementsStock}
              devise={donnees.parametres.devise}
              nomBoutique={donnees.parametres.nomBoutique}
              onEnregistrerMouvement={enregistrerMouvementStock}
              onEnregistrerMouvementsLot={enregistrerMouvementsStockLot}
            />
          )}

          {pageCourante === 'depenses' && (
            <DepensesPage
              depenses={donnees.depenses}
              apportsCaisse={donnees.apportsCaisse ?? []}
              ventes={donnees.ventes}
              devise={donnees.parametres.devise}
              utilisateurNom={session.nomUtilisateur || session.nom}
              onAjouterDepense={ajouterDepense}
              onSupprimerDepense={supprimerDepense}
              onAjouterApportCaisse={ajouterApportCaisse}
              onSupprimerApportCaisse={supprimerApportCaisse}
            />
          )}

          {pageCourante === 'rapports' && (
            <RapportsPage
              donnees={donnees}
              role={session.role}
              onSupprimerChiffreAffaires={supprimerChiffreAffaires}
            />
          )}

          {pageCourante === 'utilisateurs' && (
            <UtilisateursPage
              utilisateurs={donnees.utilisateurs}
              utilisateurConnecteId={session.id}
              codeMaitreAdmin={donnees.parametres.codeMaitreAdmin}
              onAjouterUtilisateur={ajouterUtilisateur}
              onModifierUtilisateur={modifierUtilisateur}
              onSupprimerUtilisateur={supprimerUtilisateur}
              onRetourParametres={() => changerPage('parametres')}
            />
          )}

          {pageCourante === 'parametres' && (
            <ParametresPage
              donnees={donnees}
              onSauvegarderParametres={sauvegarderParametres}
              onRestaurerBase={restaurerBase}
              onAllerUtilisateurs={() => changerPage('utilisateurs')}
            />
          )}
        </main>
      </div>

      <MobileBottomNav
        pageActive={pageCourante}
        role={session.role}
        onChangerPage={changerPage}
        onOuvrirMenu={() => setMenuMobileOuvert(true)}
      />
    </div>
  );
}
