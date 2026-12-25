import { Produit } from '../types';

const PREFIXE_QR = 'FS';
const PREFIXES_URI_ACCEPTES = ['FLASHSHOP:', 'FSQR:', 'FS:'];

/**
 * Nettoie un segment de référence pour produire un code QR alphanumérique court
 * (facile et rapide à lire même avec une caméra d'entrée de gamme).
 */
function nettoyerSegmentReference(reference: string): string {
  const sansAccents = reference
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  const propre = sansAccents
    .replace(/[^A-Z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 20);
  return propre || 'PRD';
}

function suffixeAleatoire(longueur = 4): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let resultat = '';
  for (let i = 0; i < longueur; i++) {
    resultat += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return resultat;
}

/**
 * Génère la prochaine référence produit libre (ex: PRD-011) en évitant les doublons.
 */
export function genererReferenceProduit(produits: ReadonlyArray<Pick<Produit, 'reference'>>): string {
  const existantes = new Set(
    produits.map((p) => p.reference.trim().toUpperCase()).filter(Boolean)
  );
  let numero = produits.length + 1;
  while (existantes.has(`PRD-${String(numero).padStart(3, '0')}`)) {
    numero++;
  }
  return `PRD-${String(numero).padStart(3, '0')}`;
}

/**
 * Génère un code QR unique à partir de la référence du produit (ex: FS-TEL-001).
 * Si un code identique existe déjà ou si `forcerAleatoire` est vrai, ajoute un suffixe unique.
 */
export function genererCodeQr(
  reference: string,
  existants: Iterable<string> = [],
  forcerAleatoire = false
): string {
  const vus = new Set<string>();
  for (const code of existants) {
    const propre = code.trim().toUpperCase();
    if (propre) vus.add(propre);
  }

  const segment = nettoyerSegmentReference(reference);
  const base = segment.startsWith(`${PREFIXE_QR}-`) ? segment : `${PREFIXE_QR}-${segment}`;

  if (!forcerAleatoire && !vus.has(base)) {
    return base;
  }

  let tentative = 0;
  while (tentative < 50) {
    const candidat = `${base}-${suffixeAleatoire(4)}`;
    if (!vus.has(candidat)) {
      return candidat;
    }
    tentative++;
  }

  return `${base}-${Date.now().toString(36).toUpperCase()}`;
}

/**
 * Retourne le code QR actif d'un produit, en le dérivant automatiquement s'il est absent.
 */
export function obtenirCodeQrProduit(produit: Pick<Produit, 'reference' | 'codeQr'>): string {
  const existant = produit.codeQr?.trim();
  if (existant) return existant;
  return genererCodeQr(produit.reference);
}

/**
 * Garantit que chaque produit de la liste possède un code QR unique.
 */
export function assurerCodesQrProduits(produits: Produit[]): Produit[] {
  const vus = new Set<string>();
  return produits.map((produit) => {
    const existant = produit.codeQr?.trim();
    if (existant && !vus.has(existant.toUpperCase())) {
      vus.add(existant.toUpperCase());
      return existant === produit.codeQr ? produit : { ...produit, codeQr: existant };
    }
    const nouveauCode = genererCodeQr(produit.reference || produit.id, vus);
    vus.add(nouveauCode.toUpperCase());
    return { ...produit, codeQr: nouveauCode };
  });
}

/**
 * Nettoie une chaîne lue par caméra ou lecteur douchette USB/Bluetooth.
 */
export function normaliserCodeScanne(codeBrut: string): string {
  return codeBrut
    .replace(/[\r\n\t\0]+/g, '')
    .trim();
}

/**
 * Table inverse : lorsqu'une douchette USB/Bluetooth configurée en QWERTY (US)
 * envoie des touches sur un ordinateur en AZERTY (FR), l'OS produit des caractères
 * décalés (ex: "FS)TEL)àà&" au lieu de "FS-TEL-001").
 */
const CARTE_FR_VERS_US_DOUCHETTE: Readonly<Record<string, string>> = {
  // Rangée des chiffres (non-Shift US -> FR)
  '&': '1',
  é: '2',
  '"': '3',
  "'": '4',
  '(': '5',
  '-': '6',
  è: '7',
  _: '8',
  ç: '9',
  à: '0',
  // Tiret / underscore
  ')': '-',
  '°': '_',
  // Lettres inversées entre QWERTY et AZERTY
  a: 'q',
  A: 'Q',
  q: 'a',
  Q: 'A',
  z: 'w',
  Z: 'W',
  w: 'z',
  W: 'Z',
  // M / ponctuations utiles pour les QR codes (FS-VENTE:..., JSON, références)
  ',': 'm',
  '?': 'M',
  m: ';',
  M: ':',
  ';': ',',
  '.': '<',
  ':': '.',
  '/': '>',
  '!': '/',
  '§': '?',
  '^': '[',
  '¨': '{',
  '$': ']',
  '£': '}',
  ù: "'",
  '%': '"',
};

/**
 * Corrige une chaîne saisie par une douchette QWERTY sur un système AZERTY.
 */
export function corrigerQwertyVersAzerty(codeBrut: string): string {
  const propre = normaliserCodeScanne(codeBrut);
  if (!propre) return '';
  let resultat = '';
  for (const ch of propre) {
    resultat += CARTE_FR_VERS_US_DOUCHETTE[ch] ?? ch;
  }
  return resultat;
}

/**
 * Applique le mode clavier choisi pour la douchette.
 */
export function adapterCodeDouchette(
  codeBrut: string,
  modeClavier: 'standard' | 'qwerty_vers_azerty' = 'standard'
): string {
  const propre = normaliserCodeScanne(codeBrut);
  if (!propre) return '';
  return modeClavier === 'qwerty_vers_azerty' ? corrigerQwertyVersAzerty(propre) : propre;
}

/**
 * Détecte si un scan brut ressemble fortement à un code envoyé par une douchette
 * QWERTY sur un clavier AZERTY (chiffres transformés en &é"'(-è_çà, tiret en ), etc.).
 */
export function detecterProbableQwertyAzerty(codeBrut: string): boolean {
  const propre = normaliserCodeScanne(codeBrut);
  if (propre.length < 4) return false;
  const contientMarqueursAzerty = /[&é"'è_çà)¨£]/.test(propre);
  if (!contientMarqueursAzerty) return false;
  const corrige = corrigerQwertyVersAzerty(propre);
  return (
    /^\d{6,14}$/.test(corrige) ||
    /^FS[-:]/i.test(corrige) ||
    /^[A-Z0-9-]{4,}$/i.test(corrige) ||
    (corrige.startsWith('{') && corrige.endsWith('}'))
  );
}

function extraireCandidatsCode(codePropre: string): string[] {
  const candidats: string[] = [codePropre];
  const maj = codePropre.toUpperCase();

  for (const prefixe of PREFIXES_URI_ACCEPTES) {
    if (maj.startsWith(prefixe)) {
      const reste = codePropre.slice(prefixe.length).trim();
      if (reste) candidats.push(reste);
    }
  }

  if (codePropre.startsWith('{') && codePropre.endsWith('}')) {
    try {
      const parsed = JSON.parse(codePropre) as Record<string, unknown>;
      for (const cle of ['codeQr', 'code', 'qr', 'codeBarre', 'reference', 'ref', 'id']) {
        const val = parsed[cle];
        if (typeof val === 'string' && val.trim()) {
          candidats.push(val.trim());
        }
      }
    } catch {
      // Chaîne JSON invalide : on conserve le texte brut
    }
  }

  return Array.from(new Set(candidats.map((c) => c.toLowerCase()).filter(Boolean)));
}

/**
 * Recherche un produit correspondant exactement à un code QR, code-barres, référence ou ID scanné.
 */
export function trouverProduitParCodeScanne(
  produits: ReadonlyArray<Produit>,
  codeBrut: string
): Produit | null {
  const codePropre = normaliserCodeScanne(codeBrut);
  if (!codePropre) return null;

  const candidats = extraireCandidatsCode(codePropre);

  for (const candidat of candidats) {
    const parQr = produits.find(
      (p) => obtenirCodeQrProduit(p).trim().toLowerCase() === candidat
    );
    if (parQr) return parQr;
  }

  for (const candidat of candidats) {
    const parBarre = produits.find(
      (p) => p.codeBarre.trim() !== '' && p.codeBarre.trim().toLowerCase() === candidat
    );
    if (parBarre) return parBarre;
  }

  for (const candidat of candidats) {
    const parRef = produits.find(
      (p) => p.reference.trim().toLowerCase() === candidat
    );
    if (parRef) return parRef;
  }

  for (const candidat of candidats) {
    const parId = produits.find((p) => p.id.trim().toLowerCase() === candidat);
    if (parId) return parId;
  }

  return null;
}

export interface ResultatValidationCodeBarre {
  valide: boolean;
  format?: 'EAN-13' | 'EAN-8' | 'UPC-A';
  cleAttendue?: number;
  message?: string;
}

/**
 * Calcule le chiffre de contrôle GS1 (EAN-13, EAN-8, UPC-A).
 */
function calculerCleGs1(chiffresSansCle: string): number {
  let somme = 0;
  for (let i = 0; i < chiffresSansCle.length; i++) {
    const d = Number(chiffresSansCle[chiffresSansCle.length - 1 - i]);
    somme += d * (i % 2 === 0 ? 3 : 1);
  }
  return (10 - (somme % 10)) % 10;
}

/**
 * Vérifie la somme de contrôle d'un code-barres numérique EAN-8, UPC-A ou EAN-13.
 * Les codes internes alphanumériques ou d'une autre longueur sont acceptés sans erreur.
 */
export function validerCodeBarreEan(codeBrut: string): ResultatValidationCodeBarre {
  const propre = normaliserCodeScanne(codeBrut);
  if (!propre) return { valide: true };
  if (!/^\d+$/.test(propre)) return { valide: true };

  let format: 'EAN-13' | 'EAN-8' | 'UPC-A' | undefined;
  if (propre.length === 13) format = 'EAN-13';
  else if (propre.length === 8) format = 'EAN-8';
  else if (propre.length === 12) format = 'UPC-A';
  if (!format) return { valide: true };

  const cleAttendue = calculerCleGs1(propre.slice(0, -1));
  const cleActuelle = Number(propre[propre.length - 1]);
  if (cleAttendue === cleActuelle) {
    return { valide: true, format, cleAttendue };
  }

  return {
    valide: false,
    format,
    cleAttendue,
    message: `Clé de contrôle ${format} invalide (dernier chiffre attendu : ${cleAttendue}). Vérifiez votre saisie.`,
  };
}

const PREFIXES_VENTE_QR = ['FS-VENTE:', 'FSVENTE:', 'VENTE:', 'FAC:'];

/**
 * Retourne la valeur encodée dans le QR code d'un reçu / d'une facture de vente.
 */
export function genererCodeQrVente(numeroFacture: string): string {
  return `FS-VENTE:${normaliserCodeScanne(numeroFacture).toUpperCase()}`;
}

/**
 * Extrait un numéro de facture potentiel depuis un code scanné (préfixé ou JSON).
 */
export function extraireCandidatsNumeroVente(codeBrut: string): string[] {
  const codePropre = normaliserCodeScanne(codeBrut);
  if (!codePropre) return [];
  const candidats: string[] = [codePropre];
  const maj = codePropre.toUpperCase();

  for (const prefixe of PREFIXES_VENTE_QR) {
    if (maj.startsWith(prefixe)) {
      const reste = codePropre.slice(prefixe.length).trim();
      if (reste) candidats.push(reste);
    }
  }

  if (codePropre.startsWith('{') && codePropre.endsWith('}')) {
    try {
      const parsed = JSON.parse(codePropre) as Record<string, unknown>;
      for (const cle of ['numeroFacture', 'facture', 'vente', 'id']) {
        const val = parsed[cle];
        if (typeof val === 'string' && val.trim()) {
          candidats.push(val.trim());
        }
      }
    } catch {
      // JSON invalide ignoré
    }
  }

  return Array.from(new Set(candidats.map((c) => c.toLowerCase()).filter(Boolean)));
}

/**
 * Retrouve une vente à partir du QR code imprimé sur un reçu ou de son numéro de facture.
 */
export function trouverVenteParCodeScanne<T extends { id: string; numeroFacture: string }>(
  ventes: ReadonlyArray<T>,
  codeBrut: string
): T | null {
  const candidats = extraireCandidatsNumeroVente(codeBrut);
  for (const candidat of candidats) {
    const parNumero = ventes.find(
      (v) => v.numeroFacture.trim().toLowerCase() === candidat
    );
    if (parNumero) return parNumero;
  }
  for (const candidat of candidats) {
    const parId = ventes.find((v) => v.id.trim().toLowerCase() === candidat);
    if (parId) return parId;
  }
  return null;
}

