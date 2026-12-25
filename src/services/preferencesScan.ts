export type FormatEtiquetteQr =
  | 'a4-3x5'
  | 'a4-4x6'
  | 'a4-2x4'
  | 'thermique-50x30'
  | 'thermique-40x30';

export type ModeClavierDouchette = 'standard' | 'qwerty_vers_azerty';
export type SuffixeDouchette = 'entree' | 'tab' | 'entree_tab';
export type ProfilVitesseDouchette = 'rapide' | 'standard' | 'bluetooth';

export interface PreferencesScan {
  sonActif: boolean;
  modeContinu: boolean;
  delaiAntiDoublonMs: number;
  deviceIdCamera: string;
  formatEtiquette: FormatEtiquetteQr;
  afficherPrixEtiquette: boolean;
  afficherBoutiqueEtiquette: boolean;
  afficherRefEtiquette: boolean;
  afficherCodeBarre1DEtiquette: boolean;
  douchetteActive: boolean;
  modeClavierDouchette: ModeClavierDouchette;
  suffixeDouchette: SuffixeDouchette;
  vitesseDouchette: ProfilVitesseDouchette;
}

const CLE_STOCKAGE = 'flashshop_scan_prefs_v1';
const EVENEMENT_PREFS_SCAN = 'flashshop:scan-prefs-change';

export const PREFERENCES_SCAN_DEFAUT: PreferencesScan = {
  sonActif: true,
  modeContinu: true,
  delaiAntiDoublonMs: 1600,
  deviceIdCamera: '',
  formatEtiquette: 'a4-3x5',
  afficherPrixEtiquette: true,
  afficherBoutiqueEtiquette: true,
  afficherRefEtiquette: true,
  afficherCodeBarre1DEtiquette: false,
  douchetteActive: true,
  modeClavierDouchette: 'standard',
  suffixeDouchette: 'entree_tab',
  vitesseDouchette: 'standard',
};

export const DELAIS_VITESSE_DOUCHETTE_MS: Record<ProfilVitesseDouchette, number> = {
  rapide: 120,
  standard: 250,
  bluetooth: 350,
};

export const OPTIONS_CLAVIER_DOUCHETTE: ReadonlyArray<{
  id: ModeClavierDouchette;
  label: string;
  detail: string;
}> = [
  { id: 'standard', label: 'Standard (AZERTY / normal)', detail: 'La douchette envoie déjà les bons caractères' },
  {
    id: 'qwerty_vers_azerty',
    label: 'Corriger QWERTY → AZERTY',
    detail: 'Pour douchette US branchée sur un PC AZERTY',
  },
];

export const OPTIONS_SUFFIXE_DOUCHETTE: ReadonlyArray<{
  id: SuffixeDouchette;
  label: string;
}> = [
  { id: 'entree_tab', label: 'Entrée ou Tab' },
  { id: 'entree', label: 'Entrée uniquement' },
  { id: 'tab', label: 'Tab uniquement' },
];

export const OPTIONS_VITESSE_DOUCHETTE: ReadonlyArray<{
  id: ProfilVitesseDouchette;
  label: string;
  detail: string;
}> = [
  { id: 'rapide', label: 'USB rapide', detail: '120 ms max' },
  { id: 'standard', label: 'Standard / 2,4 GHz', detail: '250 ms max' },
  { id: 'bluetooth', label: 'Bluetooth / lent', detail: '350 ms max' },
];

export const OPTIONS_DELAI_SCAN = [
  { valeur: 800, label: '0,8 s' },
  { valeur: 1200, label: '1,2 s' },
  { valeur: 1600, label: '1,6 s' },
  { valeur: 2500, label: '2,5 s' },
] as const;

export const OPTIONS_FORMAT_ETIQUETTE: Array<{
  id: FormatEtiquetteQr;
  label: string;
  detail: string;
  estThermique: boolean;
}> = [
  { id: 'a4-3x5', label: 'A4 Standard (3×5)', detail: '15 / page · 59×51 mm', estThermique: false },
  { id: 'a4-4x6', label: 'A4 Compact (4×6)', detail: '24 / page · 46×42 mm', estThermique: false },
  { id: 'a4-2x4', label: 'A4 Grand (2×4)', detail: '8 / page · 90×63 mm', estThermique: false },
  { id: 'thermique-50x30', label: 'Thermique 50×30', detail: '1 / étiquette (rouleau)', estThermique: true },
  { id: 'thermique-40x30', label: 'Thermique 40×30', detail: '1 / étiquette (rouleau)', estThermique: true },
];

const FORMATS_VALIDES = new Set<FormatEtiquetteQr>(OPTIONS_FORMAT_ETIQUETTE.map((o) => o.id));
const MODES_CLAVIER_VALIDES = new Set<ModeClavierDouchette>(['standard', 'qwerty_vers_azerty']);
const SUFFIXES_VALIDES = new Set<SuffixeDouchette>(['entree', 'tab', 'entree_tab']);
const VITESSES_VALIDES = new Set<ProfilVitesseDouchette>(['rapide', 'standard', 'bluetooth']);

export function chargerPreferencesScan(): PreferencesScan {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...PREFERENCES_SCAN_DEFAUT };
  }
  try {
    const brut = window.localStorage.getItem(CLE_STOCKAGE);
    if (!brut) return { ...PREFERENCES_SCAN_DEFAUT };
    const parsed = JSON.parse(brut) as Partial<PreferencesScan>;
    const format =
      parsed.formatEtiquette && FORMATS_VALIDES.has(parsed.formatEtiquette)
        ? parsed.formatEtiquette
        : PREFERENCES_SCAN_DEFAUT.formatEtiquette;
    const delai =
      typeof parsed.delaiAntiDoublonMs === 'number' &&
      parsed.delaiAntiDoublonMs >= 400 &&
      parsed.delaiAntiDoublonMs <= 5000
        ? parsed.delaiAntiDoublonMs
        : PREFERENCES_SCAN_DEFAUT.delaiAntiDoublonMs;
    const modeClavierDouchette =
      parsed.modeClavierDouchette && MODES_CLAVIER_VALIDES.has(parsed.modeClavierDouchette)
        ? parsed.modeClavierDouchette
        : PREFERENCES_SCAN_DEFAUT.modeClavierDouchette;
    const suffixeDouchette =
      parsed.suffixeDouchette && SUFFIXES_VALIDES.has(parsed.suffixeDouchette)
        ? parsed.suffixeDouchette
        : PREFERENCES_SCAN_DEFAUT.suffixeDouchette;
    const vitesseDouchette =
      parsed.vitesseDouchette && VITESSES_VALIDES.has(parsed.vitesseDouchette)
        ? parsed.vitesseDouchette
        : PREFERENCES_SCAN_DEFAUT.vitesseDouchette;

    return {
      sonActif:
        typeof parsed.sonActif === 'boolean'
          ? parsed.sonActif
          : PREFERENCES_SCAN_DEFAUT.sonActif,
      modeContinu:
        typeof parsed.modeContinu === 'boolean'
          ? parsed.modeContinu
          : PREFERENCES_SCAN_DEFAUT.modeContinu,
      delaiAntiDoublonMs: delai,
      deviceIdCamera: typeof parsed.deviceIdCamera === 'string' ? parsed.deviceIdCamera : '',
      formatEtiquette: format,
      afficherPrixEtiquette:
        typeof parsed.afficherPrixEtiquette === 'boolean'
          ? parsed.afficherPrixEtiquette
          : PREFERENCES_SCAN_DEFAUT.afficherPrixEtiquette,
      afficherBoutiqueEtiquette:
        typeof parsed.afficherBoutiqueEtiquette === 'boolean'
          ? parsed.afficherBoutiqueEtiquette
          : PREFERENCES_SCAN_DEFAUT.afficherBoutiqueEtiquette,
      afficherRefEtiquette:
        typeof parsed.afficherRefEtiquette === 'boolean'
          ? parsed.afficherRefEtiquette
          : PREFERENCES_SCAN_DEFAUT.afficherRefEtiquette,
      afficherCodeBarre1DEtiquette:
        typeof parsed.afficherCodeBarre1DEtiquette === 'boolean'
          ? parsed.afficherCodeBarre1DEtiquette
          : PREFERENCES_SCAN_DEFAUT.afficherCodeBarre1DEtiquette,
      douchetteActive:
        typeof parsed.douchetteActive === 'boolean'
          ? parsed.douchetteActive
          : PREFERENCES_SCAN_DEFAUT.douchetteActive,
      modeClavierDouchette,
      suffixeDouchette,
      vitesseDouchette,
    };
  } catch {
    return { ...PREFERENCES_SCAN_DEFAUT };
  }
}

export function sauvegarderPreferencesScan(partiel: Partial<PreferencesScan>): PreferencesScan {
  const courant = chargerPreferencesScan();
  const suivant: PreferencesScan = { ...courant, ...partiel };
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(CLE_STOCKAGE, JSON.stringify(suivant));
      window.dispatchEvent(new CustomEvent<PreferencesScan>(EVENEMENT_PREFS_SCAN, { detail: suivant }));
    } catch {
      // Stockage indisponible ou plein : on ignore silencieusement
    }
  }
  return suivant;
}

export function abonnerPreferencesScan(callback: (prefs: PreferencesScan) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const gererChangement = (e: Event) => {
    const custom = e as CustomEvent<PreferencesScan>;
    callback(custom.detail ?? chargerPreferencesScan());
  };
  const gererStorage = (e: StorageEvent) => {
    if (e.key === CLE_STOCKAGE) {
      callback(chargerPreferencesScan());
    }
  };
  window.addEventListener(EVENEMENT_PREFS_SCAN, gererChangement);
  window.addEventListener('storage', gererStorage);
  return () => {
    window.removeEventListener(EVENEMENT_PREFS_SCAN, gererChangement);
    window.removeEventListener('storage', gererStorage);
  };
}
