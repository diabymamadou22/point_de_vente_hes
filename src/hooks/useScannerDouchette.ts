import { useEffect, useRef } from 'react';
import {
  DELAIS_VITESSE_DOUCHETTE_MS,
  PreferencesScan,
  abonnerPreferencesScan,
  chargerPreferencesScan,
} from '../services/preferencesScan';
import { adapterCodeDouchette, normaliserCodeScanne } from '../services/qrCode';

export interface DiagnosticScanDouchette {
  codeBrut: string;
  codeTraite: string;
  suffixe: 'Enter' | 'Tab';
  intervalleMoyenMs: number;
  longueur: number;
  horodatage: number;
}

export interface DiagnosticToucheDouchette {
  key: string;
  code: string;
  deltaMs: number;
  tampon: string;
  ignoreRaison?: string;
}

interface OptionsScannerDouchette {
  actif: boolean;
  onScan: (code: string, diagnostic: DiagnosticScanDouchette) => void;
  onToucheDiagnostic?: (info: DiagnosticToucheDouchette) => void;
  delaiMaxEntreTouchesMs?: number;
  longueurMin?: number;
  ignorerSiChampActif?: boolean;
  forcerEcoute?: boolean;
  modeClavierOverride?: PreferencesScan['modeClavierDouchette'];
  suffixeOverride?: PreferencesScan['suffixeDouchette'];
}

const TOUCHES_MODIFICATRICES = new Set([
  'Shift',
  'CapsLock',
  'NumLock',
  'ScrollLock',
  'Dead',
  'AltGraph',
  'Process',
  'Unidentified',
]);

/**
 * Détecte les scans d'une douchette USB/Bluetooth/2.4GHz (frappes rapides terminées par Entrée ou Tab).
 * Lit automatiquement les préférences enregistrées (activation, disposition AZERTY, suffixe, vitesse).
 */
export function useScannerDouchette({
  actif,
  onScan,
  onToucheDiagnostic,
  delaiMaxEntreTouchesMs,
  longueurMin = 4,
  ignorerSiChampActif = true,
  forcerEcoute = false,
  modeClavierOverride,
  suffixeOverride,
}: OptionsScannerDouchette): void {
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;
  const onToucheDiagRef = useRef(onToucheDiagnostic);
  onToucheDiagRef.current = onToucheDiagnostic;
  const prefsRef = useRef<PreferencesScan>(chargerPreferencesScan());

  useEffect(() => {
    prefsRef.current = chargerPreferencesScan();
    return abonnerPreferencesScan((suivant) => {
      prefsRef.current = suivant;
    });
  }, []);

  useEffect(() => {
    if (!actif) return;

    let tampon = '';
    let dernierTemps = 0;
    let intervalles: number[] = [];
    let altNumBuffer = '';

    const reinitialiserTampon = () => {
      tampon = '';
      intervalles = [];
      dernierTemps = 0;
      altNumBuffer = '';
    };

    const ajouterCaractere = (char: string, maintenant: number, delta: number, delaiMax: number) => {
      const delaiCoupure = Math.max(delaiMax * 2, 400);
      if (dernierTemps > 0 && delta > delaiCoupure) {
        tampon = '';
        intervalles = [];
      } else if (dernierTemps > 0) {
        intervalles.push(delta);
      }
      dernierTemps = maintenant;
      tampon += char;
    };

    const gererRelachement = (e: KeyboardEvent) => {
      if (e.key !== 'Alt' && e.code !== 'AltLeft' && e.code !== 'AltRight') return;
      if (!altNumBuffer) return;

      const prefs = prefsRef.current;
      if (!forcerEcoute && !prefs.douchetteActive) {
        altNumBuffer = '';
        return;
      }

      const codeNum = Number(altNumBuffer);
      altNumBuffer = '';
      if (Number.isInteger(codeNum) && codeNum >= 32 && codeNum <= 255) {
        const char = String.fromCharCode(codeNum);
        const delaiMax =
          delaiMaxEntreTouchesMs ?? DELAIS_VITESSE_DOUCHETTE_MS[prefs.vitesseDouchette] ?? 250;
        const maintenant = Date.now();
        const delta = dernierTemps > 0 ? maintenant - dernierTemps : 0;
        ajouterCaractere(char, maintenant, delta, delaiMax);
        onToucheDiagRef.current?.({
          key: char,
          code: `Alt+${codeNum}`,
          deltaMs: delta,
          tampon,
        });
      }
    };

    const gererTouche = (e: KeyboardEvent) => {
      const prefs = prefsRef.current;
      if (!forcerEcoute && !prefs.douchetteActive) {
        reinitialiserTampon();
        return;
      }

      const maintenant = Date.now();
      const delta = dernierTemps > 0 ? maintenant - dernierTemps : 0;

      // Décodage Alt+NumPad utilisé par les douchettes réglées sur "Enable Numeric Keypad" (Windows FR/AZERTY)
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const matchNumpad = /^Numpad([0-9])$/.exec(e.code);
        if (matchNumpad) {
          if (ignorerSiChampActif) {
            const cible = e.target as HTMLElement | null;
            if (
              cible &&
              (cible.tagName === 'INPUT' ||
                cible.tagName === 'TEXTAREA' ||
                cible.tagName === 'SELECT' ||
                cible.isContentEditable)
            ) {
              altNumBuffer = '';
              return;
            }
          }
          altNumBuffer += matchNumpad[1];
          e.preventDefault();
          return;
        }
        if (e.key === 'Alt' || e.code === 'AltLeft' || e.code === 'AltRight') {
          return;
        }
      }

      if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing || e.repeat) {
        onToucheDiagRef.current?.({
          key: e.key,
          code: e.code,
          deltaMs: delta,
          tampon,
          ignoreRaison: e.repeat ? 'répétition' : 'modificateur',
        });
        return;
      }
      if (TOUCHES_MODIFICATRICES.has(e.key)) return;

      if (ignorerSiChampActif) {
        const cible = e.target as HTMLElement | null;
        if (
          cible &&
          (cible.tagName === 'INPUT' ||
            cible.tagName === 'TEXTAREA' ||
            cible.tagName === 'SELECT' ||
            cible.isContentEditable)
        ) {
          reinitialiserTampon();
          onToucheDiagRef.current?.({
            key: e.key,
            code: e.code,
            deltaMs: delta,
            tampon: '',
            ignoreRaison: 'champ actif',
          });
          return;
        }
      }

      const delaiMax =
        delaiMaxEntreTouchesMs ?? DELAIS_VITESSE_DOUCHETTE_MS[prefs.vitesseDouchette] ?? 250;
      const suffixeConfig = suffixeOverride ?? prefs.suffixeDouchette;
      const modeClavier = modeClavierOverride ?? prefs.modeClavierDouchette;

      const estToucheEntree = e.key === 'Enter' || e.code === 'NumpadEnter';
      const estSuffixeEntree =
        estToucheEntree && (suffixeConfig === 'entree' || suffixeConfig === 'entree_tab');
      const estSuffixeTab =
        e.key === 'Tab' && (suffixeConfig === 'tab' || suffixeConfig === 'entree_tab');

      if (estSuffixeEntree || estSuffixeTab) {
        const brut = normaliserCodeScanne(tampon);
        const intervalleMoyenMs =
          intervalles.length > 0
            ? Math.round(intervalles.reduce((acc, v) => acc + v, 0) / intervalles.length)
            : 0;
        const delaiSuffixeMax = Math.max(delaiMax * 4, 800);
        const rythmeScanValide =
          intervalles.length === 0 || intervalleMoyenMs <= delaiMax;

        if (dernierTemps > 0 && (delta > delaiSuffixeMax || !rythmeScanValide)) {
          onToucheDiagRef.current?.({
            key: e.key,
            code: e.code,
            deltaMs: delta,
            tampon: brut,
            ignoreRaison: delta > delaiSuffixeMax ? 'délai suffixe dépassé' : 'frappe trop lente',
          });
          reinitialiserTampon();
          return;
        }

        onToucheDiagRef.current?.({
          key: e.key,
          code: e.code,
          deltaMs: delta,
          tampon: brut,
          ignoreRaison: brut.length < longueurMin ? `trop court (<${longueurMin})` : undefined,
        });

        reinitialiserTampon();

        if (brut.length >= longueurMin) {
          const traite = adapterCodeDouchette(brut, modeClavier);
          if (traite.length >= longueurMin) {
            e.preventDefault();
            e.stopPropagation();
            onScanRef.current(traite, {
              codeBrut: brut,
              codeTraite: traite,
              suffixe: estSuffixeTab ? 'Tab' : 'Enter',
              intervalleMoyenMs,
              longueur: brut.length,
              horodatage: maintenant,
            });
          }
        }
        return;
      }

      if (e.key === 'Tab') {
        reinitialiserTampon();
        return;
      }

      if (e.key.length === 1) {
        ajouterCaractere(e.key, maintenant, delta, delaiMax);
      }

      onToucheDiagRef.current?.({
        key: e.key,
        code: e.code,
        deltaMs: delta,
        tampon,
      });
    };

    window.addEventListener('keydown', gererTouche, true);
    window.addEventListener('keyup', gererRelachement, true);
    return () => {
      window.removeEventListener('keydown', gererTouche, true);
      window.removeEventListener('keyup', gererRelachement, true);
    };
  }, [
    actif,
    delaiMaxEntreTouchesMs,
    longueurMin,
    ignorerSiChampActif,
    forcerEcoute,
    modeClavierOverride,
    suffixeOverride,
  ]);
}
