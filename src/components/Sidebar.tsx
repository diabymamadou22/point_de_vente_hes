import {
  BarChart3,
  Boxes,
  CreditCard,
  History,
  Home,
  LayoutGrid,
  Moon,
  Package,
  PanelLeftClose,
  Settings,
  ShoppingCart,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import { peutAccederPage } from '../services/auth';
import { PageId, ParametresBoutique, RoleUtilisateur, ThemeApparence } from '../types';

interface SidebarProps {
  pageActive: PageId;
  role: RoleUtilisateur;
  onChangerPage: (page: PageId) => void;
  parametres: ParametresBoutique;
  theme: ThemeApparence;
  onChangerTheme: (theme: ThemeApparence) => void;
  ouvertMobile: boolean;
  onFermerMobile: () => void;
  masqueDesktop?: boolean;
  onBasculerMasqueDesktop?: () => void;
}

const ELEMENTS_MENU: { id: PageId; label: string; icone: typeof Home }[] = [
  { id: 'dashboard', label: 'Tableau de bord', icone: Home },
  { id: 'produits', label: 'Produits', icone: Package },
  { id: 'categories', label: 'Catégories', icone: LayoutGrid },
  { id: 'caisse', label: 'Ventes (Caisse)', icone: ShoppingCart },
  { id: 'credits', label: 'Crédits', icone: CreditCard },
  { id: 'historique', label: 'Historique des ventes', icone: History },
  { id: 'stocks', label: 'Stocks', icone: Boxes },
  { id: 'depenses', label: 'Dépenses', icone: Wallet },
  { id: 'rapports', label: 'Rapports', icone: BarChart3 },
  { id: 'parametres', label: 'Paramètres', icone: Settings },
];

export default function Sidebar({
  pageActive,
  role,
  onChangerPage,
  parametres,
  theme,
  onChangerTheme,
  ouvertMobile,
  onFermerMobile,
  masqueDesktop = false,
  onBasculerMasqueDesktop,
}: SidebarProps) {
  const selectionner = (page: PageId) => {
    onChangerPage(page);
    onFermerMobile();
  };

  const menuAutorise = ELEMENTS_MENU.filter((item) => peutAccederPage(role, item.id));
  const estThemeSombre = theme === 'sombre';

  return (
    <>
      {ouvertMobile && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 dark:bg-slate-950/75 lg:hidden"
          onClick={onFermerMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`no-print pt-safe pb-safe fixed inset-y-0 left-0 z-40 flex w-64 flex-col justify-between border-r border-slate-200 bg-white text-slate-900 shadow-xl transition-transform duration-200 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 lg:shadow-none ${
          ouvertMobile ? 'translate-x-0' : '-translate-x-full'
        } ${
          masqueDesktop
            ? 'lg:hidden'
            : 'lg:sticky lg:top-0 lg:h-dvh lg:shrink-0 lg:translate-x-0'
        }`}
      >
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {/* En-tête de la marque */}
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-5 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <img
                src={parametres.logoDataUrl || '/pwa-192x192.png'}
                alt={`Logo ${parametres.nomBoutique}`}
                referrerPolicy="no-referrer"
                className="h-10 w-10 shrink-0 rounded-xl border border-slate-200 bg-slate-50 object-contain dark:border-slate-700 dark:bg-slate-800"
              />
              <div className="min-w-0">
                <div className="truncate text-lg font-bold tracking-tight text-slate-950 dark:text-white">
                  {parametres.nomBoutique}
                </div>
                <div className="truncate text-xs font-medium text-slate-600 dark:text-slate-300">
                  {parametres.sousTitre}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onFermerMobile}
              className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white lg:hidden"
              aria-label="Fermer le menu"
            >
              <X className="h-5 w-5" />
            </button>
            {onBasculerMasqueDesktop && (
              <button
                type="button"
                onClick={onBasculerMasqueDesktop}
                className="hidden rounded-lg p-1.5 text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white lg:inline-flex"
                title="Masquer le menu"
                aria-label="Masquer le menu"
              >
                <PanelLeftClose className="h-5 w-5" />
              </button>
            )}
          </div>

          {/* Sélecteur de thème juste sous le logo / en-tête */}
          <div className="border-b border-slate-200 px-3 py-2.5 dark:border-slate-800">
            <div
              role="group"
              aria-label="Thème d'affichage"
              className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
            >
              <button
                type="button"
                onClick={() => onChangerTheme('clair')}
                aria-pressed={!estThemeSombre}
                className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors ${
                  !estThemeSombre
                    ? 'bg-white text-slate-950 shadow-sm'
                    : 'text-slate-700 hover:bg-slate-200 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white'
                }`}
              >
                <Sun className="h-3.5 w-3.5 shrink-0" />
                Clair
              </button>
              <button
                type="button"
                onClick={() => onChangerTheme('sombre')}
                aria-pressed={estThemeSombre}
                className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors ${
                  estThemeSombre
                    ? 'bg-[#0A3072] text-white shadow-sm'
                    : 'text-slate-700 hover:bg-slate-200 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white'
                }`}
              >
                <Moon className="h-3.5 w-3.5 shrink-0" />
                Sombre
              </button>
            </div>
          </div>

          {/* Menu principal filtré selon le rôle */}
          <nav className="space-y-1 px-3 py-3" aria-label="Navigation principale">
            {menuAutorise.map((item) => {
              const Icone = item.icone;
              const estActif =
                pageActive === item.id ||
                (item.id === 'parametres' && pageActive === 'utilisateurs');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectionner(item.id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors whitespace-nowrap ${
                    estActif
                      ? 'bg-[#0A3072] font-semibold text-white shadow-sm dark:bg-orange-500 dark:text-white'
                      : 'font-semibold text-slate-950 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icone
                    className={`h-4 w-4 shrink-0 ${
                      estActif ? 'text-white' : 'text-slate-700 dark:text-slate-300'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </aside>
    </>
  );
}
