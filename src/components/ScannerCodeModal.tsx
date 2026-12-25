import {
  ChangeEvent,
  FormEvent,
  KeyboardEvent as ReactKeyboardEvent,
  ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flashlight,
  FlashlightOff,
  History,
  ImageUp,
  Minus,
  Plus,
  PlusCircle,
  RotateCcw,
  ScanBarcode,
  ScanLine,
  SlidersHorizontal,
  SwitchCamera,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
} from 'lucide-react';
import { useScannerDouchette } from '../hooks/useScannerDouchette';
import { jouerBipScan } from '../services/audioScan';
import {
  ModeClavierDouchette,
  OPTIONS_CLAVIER_DOUCHETTE,
  OPTIONS_DELAI_SCAN,
  abonnerPreferencesScan,
  chargerPreferencesScan,
  sauvegarderPreferencesScan,
} from '../services/preferencesScan';
import {
  adapterCodeDouchette,
  corrigerQwertyVersAzerty,
  detecterProbableQwertyAzerty,
  normaliserCodeScanne,
} from '../services/qrCode';

export interface ResultatScan {
  statut: 'succes' | 'attention' | 'erreur';
  titre: string;
  detail?: string;
  produitId?: string;
  quantitePanier?: number;
  codeInconnu?: string;
}

interface EntreeHistoriqueScan {
  id: string;
  code: string;
  statut: 'succes' | 'attention' | 'erreur';
  titre: string;
  quantite: number;
  heure: string;
}

interface ScannerCodeModalProps {
  ouvert: boolean;
  titre?: string;
  sousTitre?: string;
  autoriserModeContinu?: boolean;
  modeContinuInitial?: boolean;
  respecterPreferenceContinu?: boolean;
  autoriserQuantite?: boolean;
  onCodeDetecte: (code: string, quantite: number) => ResultatScan | void;
  onAjusterQuantite?: (produitId: string, delta: number) => ResultatScan | void;
  onAnnulerDernier?: (produitId: string) => void;
  onCreerProduitInconnu?: (code: string) => void;
  onFermer: () => void;
  piedPage?: ReactNode;
}

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

interface BarcodeDetectorCtor {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
}

interface CapabilitiesEtendues extends MediaTrackCapabilities {
  torch?: boolean;
  zoom?: { min: number; max: number; step?: number };
  focusMode?: string[];
}

type FacingMode = 'environment' | 'user';

const MULTIPLICATEURS_QTE = [1, 2, 5, 6, 10, 12];

function creerDetecteurNatif(): BarcodeDetectorLike | null {
  const ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  if (!ctor) return null;
  try {
    return new ctor({
      formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'itf'],
    });
  } catch {
    try {
      return new ctor();
    } catch {
      return null;
    }
  }
}

function creerLecteurZxing(): BrowserMultiFormatReader {
  const hints = new Map<DecodeHintType, unknown>();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.QR_CODE,
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.UPC_A,
    BarcodeFormat.UPC_E,
    BarcodeFormat.CODE_128,
    BarcodeFormat.CODE_39,
    BarcodeFormat.ITF,
  ]);
  return new BrowserMultiFormatReader(hints);
}

function lireQrDepuisCanvas(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D
): string | null {
  if (canvas.width === 0 || canvas.height === 0) return null;
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const trouve = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: 'attemptBoth',
  });
  return trouve?.data ? normaliserCodeScanne(trouve.data) : null;
}

function lireMultiFormatZxing(
  lecteur: BrowserMultiFormatReader,
  canvas: HTMLCanvasElement
): string | null {
  try {
    const resultat = lecteur.decodeFromCanvas(canvas);
    const texte = resultat?.getText();
    return texte ? normaliserCodeScanne(texte) : null;
  } catch {
    return null;
  }
}

function heureCourte(): string {
  const d = new Date();
  return d.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function ScannerCodeModal({
  ouvert,
  titre = 'Scanner un produit',
  sousTitre = 'Scannez avec votre douchette USB ou saisissez le code',
  autoriserModeContinu = false,
  modeContinuInitial = false,
  respecterPreferenceContinu = false,
  autoriserQuantite = false,
  onCodeDetecte,
  onAjusterQuantite,
  onAnnulerDernier,
  onCreerProduitInconnu,
  onFermer,
  piedPage,
}: ScannerCodeModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inputImageRef = useRef<HTMLInputElement | null>(null);
  const inputDouchetteRef = useRef<HTMLInputElement | null>(null);
  const lecteurZxingRef = useRef<BrowserMultiFormatReader | null>(null);
  const callbackRef = useRef(onCodeDetecte);
  const onFermerRef = useRef(onFermer);
  const dernierCodeRef = useRef<{ valeur: string; moment: number }>({ valeur: '', moment: 0 });
  const compteurZxingRef = useRef(0);
  const timerFlashRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timerAutoScanRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafaleRef = useRef<{ nb: number; dernierMs: number; sommeDelta: number; derniereLen: number }>({
    nb: 0,
    dernierMs: 0,
    sommeDelta: 0,
    derniereLen: 0,
  });
  const deviceIdFallbackRef = useRef(false);

  const prefsInitiales = chargerPreferencesScan();

  const [cameraActivee, setCameraActivee] = useState(false);
  const [facingMode, setFacingMode] = useState<FacingMode>('environment');
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [deviceIdActif, setDeviceIdActif] = useState(prefsInitiales.deviceIdCamera);
  const [cameraPrete, setCameraPrete] = useState(false);
  const [erreurCamera, setErreurCamera] = useState('');
  const [torcheDisponible, setTorcheDisponible] = useState(false);
  const [torcheActive, setTorcheActive] = useState(false);
  const [zoomCaps, setZoomCaps] = useState<{ min: number; max: number; step: number } | null>(null);
  const [zoomValeur, setZoomValeur] = useState(1);

  const [sonActif, setSonActif] = useState(prefsInitiales.sonActif);
  const [delaiAntiDoublonMs, setDelaiAntiDoublonMs] = useState(prefsInitiales.delaiAntiDoublonMs);
  const [douchetteActive, setDouchetteActive] = useState(prefsInitiales.douchetteActive);
  const [modeClavierDouchette, setModeClavierDouchette] = useState<ModeClavierDouchette>(
    prefsInitiales.modeClavierDouchette
  );
  const [modeContinu, setModeContinu] = useState(
    autoriserModeContinu
      ? respecterPreferenceContinu
        ? prefsInitiales.modeContinu
        : modeContinuInitial
      : false
  );
  const [multiplicateur, setMultiplicateur] = useState(1);
  const [optionsOuvertes, setOptionsOuvertes] = useState(false);
  const [historiqueOuvert, setHistoriqueOuvert] = useState(false);
  const [historique, setHistorique] = useState<EntreeHistoriqueScan[]>([]);
  const [dernierResultat, setDernierResultat] = useState<ResultatScan | null>(null);
  const [flashCadre, setFlashCadre] = useState<'neutre' | 'succes' | 'erreur'>('neutre');
  const [saisieManuelle, setSaisieManuelle] = useState('');
  const [analyseImage, setAnalyseImage] = useState(false);
  const [cleRelance, setCleRelance] = useState(0);

  const modeContinuRef = useRef(modeContinu);
  const sonActifRef = useRef(sonActif);
  const delaiRef = useRef(delaiAntiDoublonMs);
  const multiplicateurRef = useRef(multiplicateur);
  const modeClavierRef = useRef(modeClavierDouchette);

  callbackRef.current = onCodeDetecte;
  onFermerRef.current = onFermer;
  modeContinuRef.current = modeContinu;
  sonActifRef.current = sonActif;
  delaiRef.current = delaiAntiDoublonMs;
  multiplicateurRef.current = multiplicateur;
  modeClavierRef.current = modeClavierDouchette;

  const arreterCamera = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraPrete(false);
    setTorcheActive(false);
    setTorcheDisponible(false);
    setZoomCaps(null);
  }, []);

  const declencherFlash = useCallback((type: 'succes' | 'erreur') => {
    setFlashCadre(type);
    if (timerFlashRef.current) {
      clearTimeout(timerFlashRef.current);
    }
    timerFlashRef.current = setTimeout(() => {
      setFlashCadre('neutre');
      timerFlashRef.current = null;
    }, 380);
  }, []);

  useEffect(() => {
    return () => {
      if (timerFlashRef.current) {
        clearTimeout(timerFlashRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!ouvert) return;
    const gererEchap = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        arreterCamera();
        onFermerRef.current();
      }
    };
    window.addEventListener('keydown', gererEchap);
    return () => window.removeEventListener('keydown', gererEchap);
  }, [ouvert, arreterCamera]);

  const traiterLecture = useCallback(
    (codeBrut: string, ignorerCooldown = false, quantiteForcee?: number) => {
      const propre = normaliserCodeScanne(codeBrut);
      if (!propre) return;

      const maintenant = Date.now();
      if (!ignorerCooldown) {
        const memeCode = dernierCodeRef.current.valeur.toLowerCase() === propre.toLowerCase();
        const delaiMin = memeCode ? delaiRef.current : 400;
        if (maintenant - dernierCodeRef.current.moment < delaiMin) {
          return;
        }
      }
      dernierCodeRef.current = { valeur: propre, moment: maintenant };

      const qte = quantiteForcee ?? (autoriserQuantite ? multiplicateurRef.current : 1);
      let codeEffectif = propre;
      let resultat = callbackRef.current(codeEffectif, qte);

      // Si une douchette QWERTY envoie un code sur un PC AZERTY, tente automatiquement la correction
      if (
        resultat?.statut === 'erreur' &&
        modeClavierRef.current === 'standard' &&
        detecterProbableQwertyAzerty(propre)
      ) {
        const corrige = corrigerQwertyVersAzerty(propre);
        if (corrige && corrige !== propre) {
          const resultatCorrige = callbackRef.current(corrige, qte);
          if (resultatCorrige && resultatCorrige.statut !== 'erreur') {
            codeEffectif = corrige;
            resultat = resultatCorrige;
          }
        }
      }

      const statut = resultat?.statut ?? 'succes';

      if (statut === 'succes') {
        declencherFlash('succes');
        if (sonActifRef.current) jouerBipScan('succes');
        navigator.vibrate?.(45);
      } else {
        declencherFlash('erreur');
        if (sonActifRef.current) jouerBipScan('erreur');
        navigator.vibrate?.([50, 40, 50]);
      }

      const finalRes: ResultatScan = resultat ?? {
        statut: 'succes',
        titre: 'Code détecté',
        detail: codeEffectif,
      };
      setDernierResultat(finalRes);

      setHistorique((prev) => [
        {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          code: codeEffectif,
          statut,
          titre: finalRes.titre,
          quantite: qte,
          heure: heureCourte(),
        },
        ...prev.slice(0, 7),
      ]);

      if (!modeContinuRef.current && statut === 'succes') {
        arreterCamera();
        setCameraActivee(false);
        onFermerRef.current();
      }
    },
    [arreterCamera, declencherFlash, autoriserQuantite]
  );

  // Réinitialise l'état transitoire à l'ouverture/fermeture
  useEffect(() => {
    if (!ouvert) {
      arreterCamera();
      setCameraActivee(false);
      setDernierResultat(null);
      setErreurCamera('');
      setSaisieManuelle('');
      setOptionsOuvertes(false);
      setHistoriqueOuvert(false);
      setMultiplicateur(1);
      dernierCodeRef.current = { valeur: '', moment: 0 };
      return;
    }

    const prefs = chargerPreferencesScan();
    setCameraActivee(false);
    setSonActif(prefs.sonActif);
    setDelaiAntiDoublonMs(prefs.delaiAntiDoublonMs);
    setDeviceIdActif(prefs.deviceIdCamera);
    setDouchetteActive(prefs.douchetteActive);
    setModeClavierDouchette(prefs.modeClavierDouchette);
    setModeContinu(
      autoriserModeContinu
        ? respecterPreferenceContinu
          ? prefs.modeContinu
          : modeContinuInitial
        : false
    );
    setHistorique([]);
  }, [ouvert, autoriserModeContinu, modeContinuInitial, respecterPreferenceContinu, arreterCamera]);

  // Donne automatiquement le focus au champ douchette quand la caméra est désactivée
  useEffect(() => {
    if (!ouvert || cameraActivee) return;
    const focus = () => inputDouchetteRef.current?.focus();
    const idRaf = requestAnimationFrame(focus);
    const idTimer = setTimeout(focus, 80);
    return () => {
      cancelAnimationFrame(idRaf);
      clearTimeout(idTimer);
    };
  }, [ouvert, cameraActivee]);

  useEffect(() => {
    return () => {
      if (timerAutoScanRef.current) {
        clearTimeout(timerAutoScanRef.current);
      }
    };
  }, []);

  // Synchronise les préférences douchette si modifiées depuis un autre onglet/écran
  useEffect(() => {
    return abonnerPreferencesScan((prefs) => {
      setDouchetteActive(prefs.douchetteActive);
      setModeClavierDouchette(prefs.modeClavierDouchette);
      setSonActif(prefs.sonActif);
      setDelaiAntiDoublonMs(prefs.delaiAntiDoublonMs);
    });
  }, []);

  // Permet aussi d'utiliser la douchette USB/Bluetooth directement quand la fenêtre est ouverte
  useScannerDouchette({
    actif: ouvert && douchetteActive,
    onScan: (code) => {
      traiterLecture(code, true);
    },
  });

  // Démarrage caméra uniquement sur demande explicite de l'utilisateur
  useEffect(() => {
    if (!ouvert || !cameraActivee) {
      arreterCamera();
      return;
    }

    let annule = false;
    let rafId = 0;
    let dernierTick = 0;
    let detectionEnCours = false;
    const detecteur = creerDetecteurNatif();
    if (!lecteurZxingRef.current) {
      lecteurZxingRef.current = creerLecteurZxing();
    }
    const lecteurZxing = lecteurZxingRef.current;

    const demarrer = async () => {
      arreterCamera();
      setErreurCamera('');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setErreurCamera(
          "La caméra n'est pas accessible sur ce navigateur. Utilisez l'import d'image ou la saisie manuelle ci-dessous."
        );
        return;
      }

      const contraintesVideo: MediaTrackConstraints = deviceIdActif
        ? {
            deviceId: { exact: deviceIdActif },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          }
        : {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          };

      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: contraintesVideo,
          audio: false,
        });
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          if (deviceIdActif && !deviceIdFallbackRef.current) {
            deviceIdFallbackRef.current = true;
            sauvegarderPreferencesScan({ deviceIdCamera: '' });
          }
        } catch (err) {
          if (annule) return;
          const nomErr = err instanceof DOMException ? err.name : '';
          if (nomErr === 'NotAllowedError' || nomErr === 'PermissionDeniedError') {
            setErreurCamera(
              "Accès à la caméra refusé. Autorisez la caméra dans le navigateur, ou importez une photo du code ci-dessous."
            );
          } else if (nomErr === 'NotFoundError' || nomErr === 'DevicesNotFoundError') {
            setErreurCamera(
              "Aucune caméra détectée sur cet appareil. Importez une image ou saisissez le code manuellement."
            );
          } else {
            setErreurCamera(
              "Impossible de démarrer la caméra. Utilisez l'import d'image ou la saisie manuelle."
            );
          }
          return;
        }
      }

      if (annule) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }

      streamRef.current = stream;

      const pisteVideo = stream.getVideoTracks()[0];
      if (pisteVideo && typeof pisteVideo.getCapabilities === 'function') {
        const caps = pisteVideo.getCapabilities() as CapabilitiesEtendues;
        setTorcheDisponible(Boolean(caps.torch));
        if (caps.zoom && caps.zoom.max > caps.zoom.min) {
          setZoomCaps({
            min: caps.zoom.min,
            max: Math.min(caps.zoom.max, 4),
            step: caps.zoom.step && caps.zoom.step > 0 ? caps.zoom.step : 0.1,
          });
          setZoomValeur(caps.zoom.min);
        }
        // Autofocus continu si supporté par le capteur
        if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
          void pisteVideo
            .applyConstraints({
              advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
            })
            .catch(() => {});
        }
      }

      if (typeof navigator.mediaDevices.enumerateDevices === 'function') {
        void navigator.mediaDevices
          .enumerateDevices()
          .then((devices) => {
            if (!annule) {
              setCameras(devices.filter((d) => d.kind === 'videoinput'));
            }
          })
          .catch(() => {});
      }

      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      try {
        await video.play();
      } catch {
        // Auto-play via muted + playsInline
      }
      if (annule) return;
      setCameraPrete(true);

      const boucle = (horodatage: number) => {
        if (annule) return;
        rafId = requestAnimationFrame(boucle);

        if (detectionEnCours || horodatage - dernierTick < 150) return;
        const v = videoRef.current;
        if (!v || v.readyState < 2 || v.videoWidth === 0 || v.videoHeight === 0) return;

        dernierTick = horodatage;
        detectionEnCours = true;

        void (async () => {
          try {
            let canvas = canvasRef.current;
            if (!canvas) {
              canvas = document.createElement('canvas');
              canvasRef.current = canvas;
            }

            // Découpage rectangulaire centré pour lire aussi bien les QR codes que les codes-barres 1D larges
            const vw = v.videoWidth;
            const vh = v.videoHeight;
            const largRoi = Math.max(1, Math.round(vw * 0.9));
            const hautRoi = Math.max(1, Math.round(vh * 0.74));
            const sx = Math.max(0, Math.round((vw - largRoi) / 2));
            const sy = Math.max(0, Math.round((vh - hautRoi) / 2));
            const ratio = Math.min(1, 720 / Math.max(largRoi, hautRoi));
            const dimW = Math.max(1, Math.round(largRoi * ratio));
            const dimH = Math.max(1, Math.round(hautRoi * ratio));

            if (canvas.width !== dimW || canvas.height !== dimH) {
              canvas.width = dimW;
              canvas.height = dimH;
            }

            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            let codeTrouve: string | null = null;

            if (ctx) {
              ctx.drawImage(v, sx, sy, largRoi, hautRoi, 0, 0, dimW, dimH);

              // 1. Voie rapide : détecteur natif (QR + EAN/UPC/Code128) sur la zone cadrée
              if (detecteur) {
                try {
                  const detections = await detecteur.detect(canvas);
                  const brut = detections.find((d) => d.rawValue?.trim())?.rawValue;
                  if (brut) codeTrouve = normaliserCodeScanne(brut);
                } catch {
                  // Bascule sur jsQR / ZXing
                }
              }

              // 2. Fallback QR rapide sur tous les navigateurs
              if (!codeTrouve) {
                codeTrouve = lireQrDepuisCanvas(canvas, ctx);
              }

              // 3. Fallback universel 1D + QR (Safari/iOS/Firefox ou formats manqués par BarcodeDetector)
              if (!codeTrouve) {
                const cadence = detecteur ? 3 : 2;
                compteurZxingRef.current = (compteurZxingRef.current + 1) % cadence;
                if (compteurZxingRef.current === 0) {
                  codeTrouve = lireMultiFormatZxing(lecteurZxing, canvas);
                }
              }
            }

            if (!annule && codeTrouve) {
              traiterLecture(codeTrouve, false);
            }
          } finally {
            detectionEnCours = false;
          }
        })();
      };

      rafId = requestAnimationFrame(boucle);
    };

    void demarrer();

    return () => {
      annule = true;
      cancelAnimationFrame(rafId);
      arreterCamera();
    };
  }, [ouvert, cameraActivee, facingMode, deviceIdActif, cleRelance, arreterCamera, traiterLecture]);

  const basculerSon = () => {
    setSonActif((prev) => {
      const suivant = !prev;
      sauvegarderPreferencesScan({ sonActif: suivant });
      return suivant;
    });
  };

  const changerModeContinu = (actif: boolean) => {
    setModeContinu(actif);
    if (respecterPreferenceContinu) {
      sauvegarderPreferencesScan({ modeContinu: actif });
    }
  };

  const changerDelai = (ms: number) => {
    setDelaiAntiDoublonMs(ms);
    sauvegarderPreferencesScan({ delaiAntiDoublonMs: ms });
  };

  const choisirCamera = (deviceId: string) => {
    setDeviceIdActif(deviceId);
    sauvegarderPreferencesScan({ deviceIdCamera: deviceId });
  };

  const basculerTorche = async () => {
    const piste = streamRef.current?.getVideoTracks()[0];
    if (!piste) return;
    const prochain = !torcheActive;
    try {
      await piste.applyConstraints({
        advanced: [{ torch: prochain } as MediaTrackConstraintSet],
      });
      setTorcheActive(prochain);
    } catch {
      setTorcheDisponible(false);
    }
  };

  const changerZoom = async (valeur: number) => {
    setZoomValeur(valeur);
    const piste = streamRef.current?.getVideoTracks()[0];
    if (!piste) return;
    try {
      await piste.applyConstraints({
        advanced: [{ zoom: valeur } as MediaTrackConstraintSet],
      });
    } catch {
      // Zoom non appliqué sur ce capteur
    }
  };

  const analyserImageImportee = async (e: ChangeEvent<HTMLInputElement>) => {
    const fichier = e.target.files?.[0];
    e.target.value = '';
    if (!fichier) return;

    setAnalyseImage(true);
    try {
      const url = URL.createObjectURL(fichier);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Image illisible'));
          el.src = url;
        });

        let codeTrouve: string | null = null;
        const detecteur = creerDetecteurNatif();
        if (detecteur) {
          try {
            const detections = await detecteur.detect(img);
            const brut = detections.find((d) => d.rawValue?.trim())?.rawValue;
            if (brut) codeTrouve = normaliserCodeScanne(brut);
          } catch {
            // Bascule ci-dessous
          }
        }

        const canvas = document.createElement('canvas');
        const maxDim = 1200;
        const ratio = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * ratio));
        canvas.height = Math.max(1, Math.round(img.height * ratio));
        const ctx = canvas.getContext('2d', { willReadFrequently: true });

        if (!codeTrouve && ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          codeTrouve = lireQrDepuisCanvas(canvas, ctx);
        }

        if (!codeTrouve && ctx) {
          if (!lecteurZxingRef.current) {
            lecteurZxingRef.current = creerLecteurZxing();
          }
          codeTrouve = lireMultiFormatZxing(lecteurZxingRef.current, canvas);
        }

        if (codeTrouve) {
          traiterLecture(codeTrouve, true);
        } else {
          declencherFlash('erreur');
          setDernierResultat({
            statut: 'erreur',
            titre: 'Aucun code détecté',
            detail: "Essayez une image plus nette ou mieux cadrée sur le code QR ou code-barres.",
          });
        }
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch {
      setDernierResultat({
        statut: 'erreur',
        titre: 'Image invalide',
        detail: 'Impossible de lire ce fichier image.',
      });
    } finally {
      setAnalyseImage(false);
    }
  };

  const reinitialiserRafale = () => {
    if (timerAutoScanRef.current) {
      clearTimeout(timerAutoScanRef.current);
      timerAutoScanRef.current = null;
    }
    rafaleRef.current = { nb: 0, dernierMs: 0, sommeDelta: 0, derniereLen: 0 };
  };

  const validerSaisieDouchette = (valeurForcee?: string) => {
    reinitialiserRafale();
    const brut = valeurForcee ?? inputDouchetteRef.current?.value ?? saisieManuelle;
    const propre = adapterCodeDouchette(brut, modeClavierDouchette);
    if (!propre) return;
    traiterLecture(propre, true);
    setSaisieManuelle('');
    if (inputDouchetteRef.current) {
      inputDouchetteRef.current.value = '';
    }
    if (!cameraActivee) {
      requestAnimationFrame(() => inputDouchetteRef.current?.focus());
    }
  };

  const soumettreCodeManuel = (e: FormEvent) => {
    e.preventDefault();
    validerSaisieDouchette();
  };

  const suivreRafaleValeur = (nouvelleValeur: string) => {
    const prev = rafaleRef.current;
    if (!douchetteActive || nouvelleValeur.length <= prev.derniereLen) {
      if (!nouvelleValeur) reinitialiserRafale();
      else rafaleRef.current.derniereLen = nouvelleValeur.length;
      return;
    }
    const ajout = nouvelleValeur.length - prev.derniereLen;
    const maintenant = Date.now();
    const delta = prev.dernierMs > 0 ? maintenant - prev.dernierMs : 0;
    if (prev.dernierMs > 0 && delta <= 250) {
      rafaleRef.current = {
        nb: prev.nb + ajout,
        dernierMs: maintenant,
        sommeDelta: prev.sommeDelta + delta,
        derniereLen: nouvelleValeur.length,
      };
    } else {
      rafaleRef.current = {
        nb: ajout,
        dernierMs: maintenant,
        sommeDelta: 0,
        derniereLen: nouvelleValeur.length,
      };
    }

    if (timerAutoScanRef.current) {
      clearTimeout(timerAutoScanRef.current);
    }
    // Auto-soumet si une douchette (y compris Alt+NumPad ou sans Entrée) remplit >= 6 caractères rapidement
    if (rafaleRef.current.nb >= 6 && nouvelleValeur.trim().length >= 6) {
      const nbTransitions = Math.max(1, rafaleRef.current.nb - 1);
      const moyenne = rafaleRef.current.sommeDelta / nbTransitions;
      if (moyenne <= 120) {
        timerAutoScanRef.current = setTimeout(() => {
          const val = inputDouchetteRef.current?.value ?? '';
          if (val.trim().length >= 6) {
            validerSaisieDouchette(val);
          }
        }, 400);
      }
    }
  };

  const gererToucheDouchette = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    const valeurActuelle = e.currentTarget.value;
    if (e.key === 'Enter' || e.code === 'NumpadEnter') {
      if (valeurActuelle.trim()) {
        e.preventDefault();
        validerSaisieDouchette(valeurActuelle);
      }
      return;
    }
    if (e.key === 'Tab' && valeurActuelle.trim()) {
      e.preventDefault();
      validerSaisieDouchette(valeurActuelle);
    }
  };

  const ajusterDernier = (delta: number) => {
    if (!dernierResultat?.produitId || !onAjusterQuantite) return;
    const maj = onAjusterQuantite(dernierResultat.produitId, delta);
    if (maj) {
      setDernierResultat(maj);
    }
  };

  if (!ouvert) return null;

  const couleurCoins =
    flashCadre === 'succes'
      ? 'border-emerald-400'
      : flashCadre === 'erreur'
        ? 'border-red-400'
        : 'border-white';

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-slate-950/75 p-3 sm:p-4"
      onClick={() => {
        arreterCamera();
        onFermer();
      }}
    >
      <div
        className="max-h-[95dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl bg-white p-4 shadow-2xl sm:p-5 dark:border dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête */}
        <div className="mb-3 flex items-start justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-start gap-2">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0A3072] text-white dark:bg-blue-700">
              <ScanLine className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{titre}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">{sousTitre}</p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={basculerSon}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              title={sonActif ? 'Couper le bip' : 'Activer le bip'}
              aria-label={sonActif ? 'Couper le bip sonore' : 'Activer le bip sonore'}
            >
              {sonActif ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setOptionsOuvertes((v) => !v)}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                optionsOuvertes
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
              }`}
              title="Réglages du scanner"
              aria-label="Réglages du scanner"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                arreterCamera();
                onFermer();
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              aria-label="Fermer le scanner"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Panneau réglages (délai anti-doublon + sélection caméra) */}
        {optionsOuvertes && (
          <div className="mb-3 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/70">
            <div>
              <div className="mb-1.5 font-semibold text-slate-700 dark:text-slate-200">
                Délai anti-doublon (même code)
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {OPTIONS_DELAI_SCAN.map((opt) => (
                  <button
                    key={opt.valeur}
                    type="button"
                    onClick={() => changerDelai(opt.valeur)}
                    className={`h-8 rounded-lg border font-mono text-xs font-semibold transition-colors ${
                      delaiAntiDoublonMs === opt.valeur
                        ? 'border-[#0A3072] bg-[#0A3072] text-white dark:border-blue-600 dark:bg-blue-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {cameraActivee && cameras.length > 1 && (
              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                  Caméra active
                </label>
                <select
                  value={deviceIdActif}
                  onChange={(e) => choisirCamera(e.target.value)}
                  className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="">Automatique (caméra arrière)</option>
                  {cameras.map((cam, idx) => (
                    <option key={cam.deviceId || idx} value={cam.deviceId}>
                      {cam.label || `Caméra ${idx + 1}`}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="border-t border-slate-200 pt-2.5 dark:border-slate-700">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Douchette USB / Bluetooth
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const suivant = !douchetteActive;
                    setDouchetteActive(suivant);
                    sauvegarderPreferencesScan({ douchetteActive: suivant });
                  }}
                  className={`h-7 rounded-md px-2.5 text-[11px] font-semibold transition-colors ${
                    douchetteActive
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-300 bg-white text-slate-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  {douchetteActive ? 'Active' : 'Désactivée'}
                </button>
              </div>

              {douchetteActive && (
                <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {OPTIONS_CLAVIER_DOUCHETTE.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setModeClavierDouchette(opt.id);
                        sauvegarderPreferencesScan({ modeClavierDouchette: opt.id });
                      }}
                      className={`rounded-lg border px-2 py-1.5 text-left text-[11px] transition-colors ${
                        modeClavierDouchette === opt.id
                          ? 'border-[#0A3072] bg-[#0A3072] text-white dark:border-blue-600 dark:bg-blue-700'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                      }`}
                    >
                      <div className="font-semibold">{opt.label}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Zone scanner externe (par défaut) ou caméra (opt-in) */}
        {!cameraActivee ? (
          <div
            onClick={() => inputDouchetteRef.current?.focus()}
            className={`relative flex w-full cursor-text flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-7 text-center transition-colors ${
              flashCadre === 'succes'
                ? 'border-emerald-500 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-950/40'
                : flashCadre === 'erreur'
                  ? 'border-red-500 bg-red-50 dark:border-red-500 dark:bg-red-950/40'
                  : douchetteActive
                    ? 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/20'
                    : 'border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50'
            }`}
          >
            <div
              className={`mb-3 flex h-14 w-14 items-center justify-center rounded-2xl ${
                douchetteActive
                  ? 'bg-[#0A3072] text-white dark:bg-blue-700'
                  : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
              }`}
            >
              <ScanBarcode className="h-7 w-7" />
            </div>
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {douchetteActive
                ? 'Scanner externe (douchette) prêt'
                : 'Mode douchette désactivé'}
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {douchetteActive
                ? 'Visez le code QR ou code-barres avec votre appareil de scan et appuyez sur la gâchette. La caméra de ce poste reste éteinte.'
                : 'Vous pouvez saisir le code ci-dessous ou réactiver votre douchette USB / Bluetooth.'}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {!douchetteActive && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDouchetteActive(true);
                    sauvegarderPreferencesScan({ douchetteActive: true });
                    inputDouchetteRef.current?.focus();
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0A3072] px-3 text-xs font-semibold text-white hover:bg-blue-900 dark:bg-blue-700 dark:hover:bg-blue-600"
                >
                  <ScanBarcode className="h-3.5 w-3.5" />
                  Activer la douchette
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCameraActivee(true);
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Camera className="h-3.5 w-3.5" />
                Utiliser la caméra
              </button>
            </div>
          </div>
        ) : (
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-slate-950">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full object-cover ${cameraPrete && !erreurCamera ? 'opacity-100' : 'opacity-0'}`}
            />

            {!erreurCamera && !cameraPrete && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-300">
                <Camera className="h-8 w-8 animate-pulse" />
                <span className="text-xs font-medium">Activation de la caméra…</span>
              </div>
            )}

            {erreurCamera && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-slate-900 p-5 text-center">
                <CameraOff className="h-9 w-9 text-slate-400" />
                <p className="text-xs leading-relaxed text-slate-200">{erreurCamera}</p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCleRelance((c) => c + 1)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Réessayer
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      arreterCamera();
                      setCameraActivee(false);
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-3 text-xs font-semibold text-white hover:bg-slate-700"
                  >
                    <ScanBarcode className="h-3.5 w-3.5" />
                    Retour douchette
                  </button>
                </div>
              </div>
            )}

            {/* Viseur superposé avec assombrissement hors zone (ROI) */}
            {cameraPrete && !erreurCamera && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
                <div className="relative h-[68%] w-[84%] rounded-lg shadow-[0_0_0_9999px_rgba(2,6,23,0.42)]">
                  <span
                    className={`absolute left-0 top-0 h-7 w-7 rounded-tl-lg border-l-4 border-t-4 transition-colors ${couleurCoins}`}
                  />
                  <span
                    className={`absolute right-0 top-0 h-7 w-7 rounded-tr-lg border-r-4 border-t-4 transition-colors ${couleurCoins}`}
                  />
                  <span
                    className={`absolute bottom-0 left-0 h-7 w-7 rounded-bl-lg border-b-4 border-l-4 transition-colors ${couleurCoins}`}
                  />
                  <span
                    className={`absolute bottom-0 right-0 h-7 w-7 rounded-br-lg border-b-4 border-r-4 transition-colors ${couleurCoins}`}
                  />
                  <div className="absolute inset-2 overflow-hidden">
                    <div className="qr-scan-line h-0.5 w-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
                  </div>
                </div>
              </div>
            )}

            {/* Contrôles flottants sur la vidéo */}
            {cameraPrete && !erreurCamera && (
              <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                {zoomCaps ? (
                  <div className="flex items-center gap-1.5 rounded-lg bg-slate-900/70 px-2.5 py-1.5 text-white backdrop-blur-sm">
                    <ZoomIn className="h-3.5 w-3.5 shrink-0" />
                    <input
                      type="range"
                      min={zoomCaps.min}
                      max={zoomCaps.max}
                      step={zoomCaps.step}
                      value={zoomValeur}
                      onChange={(e) => void changerZoom(Number(e.target.value))}
                      aria-label="Zoom caméra"
                      className="h-1 w-20 accent-emerald-400"
                    />
                    <span className="font-mono text-[10px] tabular-nums">{zoomValeur.toFixed(1)}×</span>
                  </div>
                ) : (
                  <span className="rounded-md bg-slate-900/55 px-2 py-0.5 text-[10px] font-medium text-white/90 backdrop-blur-sm">
                    QR · EAN · Code128
                  </span>
                )}

                <div className="flex items-center gap-1.5">
                  {torcheDisponible && (
                    <button
                      type="button"
                      onClick={() => void basculerTorche()}
                      className={`flex h-9 w-9 items-center justify-center rounded-lg backdrop-blur-sm transition-colors ${
                        torcheActive
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-900/70 text-white hover:bg-slate-900/90'
                      }`}
                      title={torcheActive ? 'Éteindre le flash' : 'Allumer le flash'}
                      aria-label={torcheActive ? 'Éteindre le flash' : 'Allumer le flash'}
                    >
                      {torcheActive ? (
                        <FlashlightOff className="h-4 w-4" />
                      ) : (
                        <Flashlight className="h-4 w-4" />
                      )}
                    </button>
                  )}
                  {(cameras.length > 1 || facingMode === 'user') && (
                    <button
                      type="button"
                      onClick={() => {
                        if (deviceIdActif) {
                          const idx = cameras.findIndex((c) => c.deviceId === deviceIdActif);
                          const suivante = cameras[(idx + 1) % cameras.length];
                          if (suivante) choisirCamera(suivante.deviceId);
                        } else {
                          setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
                        }
                      }}
                      className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900/70 text-white backdrop-blur-sm transition-colors hover:bg-slate-900/90"
                      title="Changer de caméra"
                      aria-label="Changer de caméra"
                    >
                      <SwitchCamera className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      arreterCamera();
                      setCameraActivee(false);
                    }}
                    className="flex h-9 items-center gap-1 rounded-lg bg-slate-900/75 px-2.5 text-[11px] font-semibold text-white backdrop-blur-sm transition-colors hover:bg-slate-900/95"
                    title="Couper la caméra et revenir à la douchette"
                    aria-label="Couper la caméra"
                  >
                    <CameraOff className="h-3.5 w-3.5" />
                    <span>Couper</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Barre d'options : mode continu/unique + import d'image */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          {autoriserModeContinu ? (
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => changerModeContinu(true)}
                className={`h-8 rounded-md px-2.5 text-xs font-semibold transition-colors ${
                  modeContinu
                    ? 'bg-[#0A3072] text-white shadow-sm dark:bg-blue-700'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                Scan continu
              </button>
              <button
                type="button"
                onClick={() => changerModeContinu(false)}
                className={`h-8 rounded-md px-2.5 text-xs font-semibold transition-colors ${
                  !modeContinu
                    ? 'bg-[#0A3072] text-white shadow-sm dark:bg-blue-700'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                1 article
              </button>
            </div>
          ) : (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Fermeture automatique après lecture
            </span>
          )}

          <div>
            <input
              ref={inputImageRef}
              type="file"
              accept="image/*"
              onChange={(e) => void analyserImageImportee(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={analyseImage}
              onClick={() => inputImageRef.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <ImageUp className="h-3.5 w-3.5" />
              {analyseImage ? 'Lecture…' : 'Importer image'}
            </button>
          </div>
        </div>

        {/* Multiplicateur de quantité par scan */}
        {autoriserQuantite && (
          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 dark:bg-slate-800/60">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Qté par scan :
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {MULTIPLICATEURS_QTE.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setMultiplicateur(q)}
                  className={`h-7 min-w-[2rem] rounded-md px-1.5 font-mono text-[11px] font-bold transition-colors ${
                    multiplicateur === q
                      ? 'bg-[#0A3072] text-white dark:bg-blue-700'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                  }`}
                >
                  ×{q}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Retour visuel du dernier scan */}
        {dernierResultat && (
          <div
            role={dernierResultat.statut === 'succes' ? 'status' : 'alert'}
            className={`mt-3 rounded-xl border px-3 py-2.5 text-xs ${
              dernierResultat.statut === 'succes'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                : dernierResultat.statut === 'attention'
                  ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200'
                  : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-start gap-2">
                {dernierResultat.statut === 'succes' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="truncate font-bold">{dernierResultat.titre}</div>
                  {dernierResultat.detail && (
                    <div className="truncate opacity-90">{dernierResultat.detail}</div>
                  )}
                </div>
              </div>

              {dernierResultat.statut === 'succes' && dernierResultat.produitId && (
                <div className="flex shrink-0 items-center gap-1">
                  {onAjusterQuantite && (
                    <>
                      <button
                        type="button"
                        onClick={() => ajusterDernier(-1)}
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-300"
                        aria-label="Retirer 1"
                        title="Retirer 1"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => ajusterDernier(1)}
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-300"
                        aria-label="Ajouter 1"
                        title="Ajouter 1"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                  {onAnnulerDernier && (
                    <button
                      type="button"
                      onClick={() => {
                        onAnnulerDernier(dernierResultat.produitId!);
                        setDernierResultat(null);
                      }}
                      className="h-7 shrink-0 rounded-md border border-emerald-300 bg-white px-2 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-300"
                    >
                      Annuler
                    </button>
                  )}
                </div>
              )}
            </div>

            {dernierResultat.statut === 'erreur' &&
              dernierResultat.codeInconnu &&
              onCreerProduitInconnu && (
                <button
                  type="button"
                  onClick={() => {
                    const code = dernierResultat.codeInconnu!;
                    arreterCamera();
                    onCreerProduitInconnu(code);
                  }}
                  className="mt-2 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-[#0A3072] px-3 text-xs font-semibold text-white hover:bg-blue-900 dark:bg-blue-700 dark:hover:bg-blue-600"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  Créer ce produit ({dernierResultat.codeInconnu})
                </button>
              )}
          </div>
        )}

        {/* Historique compact des derniers scans */}
        {historique.length > 0 && (
          <div className="mt-2.5">
            <button
              type="button"
              onClick={() => setHistoriqueOuvert((v) => !v)}
              className="flex w-full items-center justify-between rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <span className="inline-flex items-center gap-1.5">
                <History className="h-3.5 w-3.5" />
                Derniers scans ({historique.length})
              </span>
              {historiqueOuvert ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
            {historiqueOuvert && (
              <div className="mt-1 max-h-32 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/70 dark:divide-slate-800 dark:border-slate-700 dark:bg-slate-800/40">
                {historique.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          h.statut === 'succes'
                            ? 'bg-emerald-500'
                            : h.statut === 'attention'
                              ? 'bg-amber-500'
                              : 'bg-red-500'
                        }`}
                      />
                      <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                        {h.titre}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      {h.quantite > 1 && <span className="font-bold">×{h.quantite}</span>}
                      <span>{h.heure}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Saisie manuelle ou douchette */}
        <form onSubmit={soumettreCodeManuel} className="mt-3 flex gap-2">
          <input
            ref={inputDouchetteRef}
            type="text"
            value={saisieManuelle}
            onChange={(e) => {
              const nouvelle = e.target.value;
              suivreRafaleValeur(nouvelle);
              setSaisieManuelle(nouvelle);
            }}
            onKeyDown={gererToucheDouchette}
            autoComplete="off"
            spellCheck={false}
            placeholder={
              douchetteActive
                ? 'Scannez avec votre douchette ou saisissez le code…'
                : 'Ou saisir le code QR / code-barres…'
            }
            className="h-10 min-w-0 flex-1 rounded-lg border-2 border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-xs placeholder:text-slate-400 focus:border-[#0A3072] focus:outline-none dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={!saisieManuelle.trim()}
            className="h-10 shrink-0 rounded-lg bg-[#0A3072] px-3.5 text-xs font-semibold text-white hover:bg-blue-900 disabled:opacity-40 dark:bg-blue-700 dark:hover:bg-blue-600"
          >
            Valider
          </button>
        </form>
        {douchetteActive && (
          <p className="mt-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
            Champ sélectionné automatiquement : scannez directement avec votre douchette USB
            {modeClavierDouchette === 'qwerty_vers_azerty' ? ' (correction AZERTY active).' : '.'}
          </p>
        )}

        {/* Pied de page optionnel */}
        {piedPage && (
          <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">{piedPage}</div>
        )}
      </div>
    </div>
  );
}
