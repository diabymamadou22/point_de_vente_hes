import { FormEvent, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ScanBarcode,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  DiagnosticScanDouchette,
  DiagnosticToucheDouchette,
  useScannerDouchette,
} from '../hooks/useScannerDouchette';
import { jouerBipScan } from '../services/audioScan';
import {
  OPTIONS_CLAVIER_DOUCHETTE,
  OPTIONS_SUFFIXE_DOUCHETTE,
  OPTIONS_VITESSE_DOUCHETTE,
  PreferencesScan,
  chargerPreferencesScan,
  sauvegarderPreferencesScan,
} from '../services/preferencesScan';
import {
  adapterCodeDouchette,
  corrigerQwertyVersAzerty,
  detecterProbableQwertyAzerty,
  trouverProduitParCodeScanne,
  trouverVenteParCodeScanne,
} from '../services/qrCode';
import { Produit, Vente } from '../types';

interface SectionDouchetteParametresProps {
  produits: ReadonlyArray<Produit>;
  ventes: ReadonlyArray<Vente>;
  onMessageSucces: (msg: string) => void;
}

interface ResultatTest {
  codeBrut: string;
  codeTraite: string;
  suffixe: 'Enter' | 'Tab' | 'Manuel';
  intervalleMoyenMs: number;
  nomCorrespondance: string | null;
  typeCorrespondance: 'produit' | 'vente' | null;
  suggestionAzerty: boolean;
  codeCorrigeSuggere: string;
}

export default function SectionDouchetteParametres({
  produits,
  ventes,
  onMessageSucces,
}: SectionDouchetteParametresProps) {
  const [prefs, setPrefs] = useState<PreferencesScan>(() => chargerPreferencesScan());
  const [testActif, setTestActif] = useState(false);
  const [saisieTest, setSaisieTest] = useState('');
  const [dernierTest, setDernierTest] = useState<ResultatTest | null>(null);
  const [diagBrut, setDiagBrut] = useState<{
    nbTouches: number;
    derniereTouche: string;
    tampon: string;
    deltaMs: number;
    raison?: string;
  } | null>(null);
  const inputTestRef = useRef<HTMLInputElement | null>(null);

  const majPrefs = (partiel: Partial<PreferencesScan>, message?: string) => {
    const suivant = sauvegarderPreferencesScan(partiel);
    setPrefs(suivant);
    if (message) onMessageSucces(message);
  };

  const analyserScanTest = (
    codeBrut: string,
    codeTraite: string,
    suffixe: 'Enter' | 'Tab' | 'Manuel',
    intervalleMoyenMs: number
  ) => {
    const produit = trouverProduitParCodeScanne(produits, codeTraite);
    const vente = produit ? null : trouverVenteParCodeScanne(ventes, codeTraite);
    const suggestionAzerty =
      prefs.modeClavierDouchette === 'standard' &&
      !produit &&
      !vente &&
      detecterProbableQwertyAzerty(codeBrut);
    const codeCorrigeSuggere = suggestionAzerty ? corrigerQwertyVersAzerty(codeBrut) : '';

    if (prefs.sonActif) {
      jouerBipScan(produit || vente ? 'succes' : 'erreur');
    }

    setDernierTest({
      codeBrut,
      codeTraite,
      suffixe,
      intervalleMoyenMs,
      nomCorrespondance: produit
        ? `${produit.nom} (${produit.reference})`
        : vente
          ? `Facture ${vente.numeroFacture} · ${vente.clientNom}`
          : null,
      typeCorrespondance: produit ? 'produit' : vente ? 'vente' : null,
      suggestionAzerty,
      codeCorrigeSuggere,
    });
  };

  useScannerDouchette({
    actif: testActif,
    forcerEcoute: true,
    onToucheDiagnostic: (info: DiagnosticToucheDouchette) => {
      setDiagBrut((prev) => ({
        nbTouches: (prev?.nbTouches ?? 0) + 1,
        derniereTouche: info.key === ' ' ? 'Espace' : info.key,
        tampon: info.tampon,
        deltaMs: info.deltaMs,
        raison: info.ignoreRaison,
      }));
    },
    onScan: (_code, diag: DiagnosticScanDouchette) => {
      analyserScanTest(diag.codeBrut, diag.codeTraite, diag.suffixe, diag.intervalleMoyenMs);
    },
  });

  const soumettreTestManuel = (e: FormEvent) => {
    e.preventDefault();
    const brut = (inputTestRef.current?.value ?? saisieTest).trim();
    if (!brut) return;
    const traite = adapterCodeDouchette(brut, prefs.modeClavierDouchette);
    analyserScanTest(brut, traite, 'Manuel', 0);
    setSaisieTest('');
    if (inputTestRef.current) inputTestRef.current.value = '';
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-5">
      <div className="mb-3 flex flex-col gap-3 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#0A3072] dark:bg-blue-950/60 dark:text-blue-400">
            <ScanBarcode className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 sm:text-base">
              Lecteur / Douchette QR &amp; Codes-barres
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Compatible douchettes USB, Bluetooth et 2,4 GHz en mode clavier (HID) — sans pilote.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <button
            type="button"
            onClick={() =>
              majPrefs(
                { sonActif: !prefs.sonActif },
                !prefs.sonActif ? 'Bip sonore de scan activé.' : 'Bip sonore de scan coupé.'
              )
            }
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            title={prefs.sonActif ? 'Couper le bip sonore' : 'Activer le bip sonore'}
          >
            {prefs.sonActif ? (
              <Volume2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-slate-400" />
            )}
            {prefs.sonActif ? 'Bip actif' : 'Muet'}
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={prefs.douchetteActive}
            aria-label="Activer ou désactiver la douchette QR"
            onClick={() =>
              majPrefs(
                { douchetteActive: !prefs.douchetteActive },
                !prefs.douchetteActive
                  ? 'Écoute de la douchette activée sur toute l’application.'
                  : 'Écoute de la douchette désactivée.'
              )
            }
            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
              prefs.douchetteActive ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                prefs.douchetteActive ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Réglages matériels */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div>
          <div className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
            Disposition clavier de la douchette
          </div>
          <div className="space-y-1.5">
            {OPTIONS_CLAVIER_DOUCHETTE.map((opt) => {
              const actif = prefs.modeClavierDouchette === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    majPrefs(
                      { modeClavierDouchette: opt.id },
                      opt.id === 'qwerty_vers_azerty'
                        ? 'Correction QWERTY → AZERTY activée pour la douchette.'
                        : 'Disposition clavier douchette réglée sur Standard.'
                    )
                  }
                  className={`w-full rounded-lg border px-3 py-2 text-left transition-colors ${
                    actif
                      ? 'border-[#0A3072] bg-[#0A3072] text-white dark:border-blue-600 dark:bg-blue-700'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="text-xs font-semibold">{opt.label}</div>
                  <div
                    className={`text-[11px] ${
                      actif ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {opt.detail}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
            Touche de fin (suffixe envoyé)
          </div>
          <div className="space-y-1.5">
            {OPTIONS_SUFFIXE_DOUCHETTE.map((opt) => {
              const actif = prefs.suffixeDouchette === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    majPrefs(
                      { suffixeDouchette: opt.id },
                      `Touche de fin réglée sur : ${opt.label}.`
                    )
                  }
                  className={`flex h-9 w-full items-center justify-between rounded-lg border px-3 text-xs font-semibold transition-colors ${
                    actif
                      ? 'border-[#0A3072] bg-[#0A3072] text-white dark:border-blue-600 dark:bg-blue-700'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{opt.label}</span>
                  {actif && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
            Vitesse de transmission
          </div>
          <div className="space-y-1.5">
            {OPTIONS_VITESSE_DOUCHETTE.map((opt) => {
              const actif = prefs.vitesseDouchette === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    majPrefs(
                      { vitesseDouchette: opt.id },
                      `Vitesse douchette réglée sur : ${opt.label}.`
                    )
                  }
                  className={`flex h-9 w-full items-center justify-between rounded-lg border px-3 text-xs transition-colors ${
                    actif
                      ? 'border-[#0A3072] bg-[#0A3072] text-white dark:border-blue-600 dark:bg-blue-700'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="font-semibold">{opt.label}</span>
                  <span
                    className={`font-mono text-[11px] ${
                      actif ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {opt.detail}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Zone de test en direct */}
      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-800/50">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Tester mon appareil en direct
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Branchez votre douchette USB / Bluetooth, activez le mode test puis scannez une
              étiquette QR ou un code-barres.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const prochain = !testActif;
              setTestActif(prochain);
              if (prochain) {
                setDernierTest(null);
                setDiagBrut({ nbTouches: 0, derniereTouche: '—', tampon: '', deltaMs: 0 });
                inputTestRef.current?.blur();
              } else {
                setDiagBrut(null);
              }
            }}
            className={`inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
              testActif
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-[#0A3072] text-white hover:bg-blue-900 dark:bg-blue-700 dark:hover:bg-blue-600'
            }`}
          >
            <ScanBarcode className="h-3.5 w-3.5" />
            {testActif ? 'Écoute active… (Arrêter)' : 'Démarrer le test'}
          </button>
        </div>

        {testActif && diagBrut && (
          <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2.5 text-[11px] text-blue-950 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-100">
            {diagBrut.nbTouches === 0 ? (
              <div>
                <strong>En attente d’un signal de la douchette…</strong> Appuyez maintenant sur la
                gâchette sur un code-barres.
                <br />
                <span className="text-blue-800 dark:text-blue-300">
                  Si ce message ne change pas : testez la douchette dans le <strong>Bloc-notes</strong>{' '}
                  Windows. Si rien ne s’écrit, votre douchette est probablement en mode{' '}
                  <strong>USB-COM (série)</strong> au lieu de <strong>USB-HID (clavier)</strong> :
                  scannez le code de réglage <em>USB-HID / Clavier</em> sur sa notice papier.
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono">
                <span>
                  Signal reçu : <strong>{diagBrut.nbTouches}</strong> touche(s)
                </span>
                <span>
                  Dernière : <strong>{diagBrut.derniereTouche}</strong>
                </span>
                {diagBrut.deltaMs > 0 && (
                  <span>
                    Délai : <strong>{diagBrut.deltaMs} ms</strong>
                  </span>
                )}
                {diagBrut.tampon && (
                  <span>
                    Tampon : <strong>{diagBrut.tampon}</strong>
                  </span>
                )}
                {diagBrut.raison && (
                  <span className="font-sans font-semibold text-amber-700 dark:text-amber-300">
                    ({diagBrut.raison})
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        <form onSubmit={soumettreTestManuel} className="mt-3 flex gap-2">
          <input
            ref={inputTestRef}
            type="text"
            value={saisieTest}
            onChange={(e) => setSaisieTest(e.target.value)}
            onKeyDown={(e) => {
              if ((e.key === 'Tab' || e.code === 'NumpadEnter') && e.currentTarget.value.trim()) {
                e.preventDefault();
                const brut = e.currentTarget.value.trim();
                const traite = adapterCodeDouchette(brut, prefs.modeClavierDouchette);
                analyserScanTest(brut, traite, e.key === 'Tab' ? 'Tab' : 'Manuel', 0);
                setSaisieTest('');
                if (inputTestRef.current) inputTestRef.current.value = '';
              }
            }}
            placeholder="Ou cliquez ici et scannez / collez un code pour le tester…"
            className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          <button
            type="submit"
            disabled={!saisieTest.trim()}
            className="h-9 shrink-0 rounded-lg bg-slate-800 px-3 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-40 dark:bg-slate-700 dark:hover:bg-slate-600"
          >
            Tester
          </button>
        </form>

        {dernierTest && (
          <div
            className={`mt-3 rounded-lg border p-3 text-xs ${
              dernierTest.typeCorrespondance
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                {dernierTest.typeCorrespondance ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                )}
                <div className="space-y-0.5">
                  <div className="font-bold">
                    {dernierTest.nomCorrespondance
                      ? `Reconnu : ${dernierTest.nomCorrespondance}`
                      : 'Code reçu, mais aucun produit ni facture correspondant'}
                  </div>
                  <div className="font-mono text-[11px] opacity-90">
                    Reçu : <span className="font-semibold">{dernierTest.codeBrut}</span>
                    {dernierTest.codeTraite !== dernierTest.codeBrut && (
                      <>
                        {' → '}
                        Corrigé : <span className="font-semibold">{dernierTest.codeTraite}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 font-mono text-[10px] opacity-80">
                <span>Suffixe : {dernierTest.suffixe}</span>
                {dernierTest.intervalleMoyenMs > 0 && (
                  <span>Vitesse : {dernierTest.intervalleMoyenMs} ms/car.</span>
                )}
              </div>
            </div>

            {dernierTest.suggestionAzerty && (
              <div className="mt-2.5 flex flex-col gap-2 border-t border-amber-200 pt-2 sm:flex-row sm:items-center sm:justify-between dark:border-amber-800/60">
                <span className="text-[11px]">
                  Ce scan semble venir d’une douchette <strong>QWERTY</strong> sur un clavier{' '}
                  <strong>AZERTY</strong> (code corrigé :{' '}
                  <span className="font-mono font-bold">{dernierTest.codeCorrigeSuggere}</span>).
                </span>
                <button
                  type="button"
                  onClick={() => {
                    majPrefs(
                      { modeClavierDouchette: 'qwerty_vers_azerty' },
                      'Correction QWERTY → AZERTY activée.'
                    );
                    analyserScanTest(
                      dernierTest.codeBrut,
                      dernierTest.codeCorrigeSuggere,
                      dernierTest.suffixe,
                      dernierTest.intervalleMoyenMs
                    );
                  }}
                  className="inline-flex h-7 shrink-0 items-center justify-center rounded-md bg-amber-600 px-2.5 text-[11px] font-semibold text-white hover:bg-amber-700"
                >
                  Activer la correction AZERTY
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Conseils courts de branchement */}
      <ul className="mt-3 grid grid-cols-1 gap-2 text-[11px] text-slate-500 sm:grid-cols-3 dark:text-slate-400">
        <li className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/30">
          <strong className="text-slate-700 dark:text-slate-200">USB / 2,4 GHz :</strong>{' '}
          Branchez le câble ou le récepteur dongle, la douchette fonctionne immédiatement sans
          installation.
        </li>
        <li className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/30">
          <strong className="text-slate-700 dark:text-slate-200">Bluetooth :</strong> Jumelez la
          douchette en mode clavier (HID) et sélectionnez la vitesse « Bluetooth / lent » si besoin.
        </li>
        <li className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/30">
          <strong className="text-slate-700 dark:text-slate-200">QR codes :</strong> Choisissez un
          lecteur <strong>2D</strong> (imager CMOS) pour lire les QR codes et codes-barres (y
          compris sur écran).
        </li>
      </ul>
    </section>
  );
}
