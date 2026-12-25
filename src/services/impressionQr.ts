import JsBarcode from 'jsbarcode';
import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { Produit } from '../types';
import { formatPrix } from '../utils/format';
import { FormatEtiquetteQr } from './preferencesScan';
import { obtenirCodeQrProduit, validerCodeBarreEan } from './qrCode';

export interface OptionsEtiquetteQr {
  format?: FormatEtiquetteQr;
  afficherPrix?: boolean;
  afficherBoutique?: boolean;
  afficherRef?: boolean;
  afficherCodeBarre1D?: boolean;
}

export interface EntreeImpressionEtiquette {
  produit: Produit;
  quantite: number;
}

function nomFichierSecurise(texte: string): string {
  return (
    texte
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'produit'
  );
}

function nettoyerTextePdf(texte: string): string {
  return texte.replace(/\u202f|\u00a0/g, ' ');
}

function resoudreOptions(options?: OptionsEtiquetteQr): Required<OptionsEtiquetteQr> {
  return {
    format: options?.format ?? 'a4-3x5',
    afficherPrix: options?.afficherPrix ?? true,
    afficherBoutique: options?.afficherBoutique ?? true,
    afficherRef: options?.afficherRef ?? true,
    afficherCodeBarre1D: options?.afficherCodeBarre1D ?? false,
  };
}

/**
 * Génère une image PNG (Data URL) d'un code QR net sur fond blanc.
 */
export async function genererImageQrDataUrl(valeur: string, taille = 240): Promise<string> {
  const propre = valeur.trim();
  if (!propre) return '';
  return QRCode.toDataURL(propre, {
    width: taille,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
  });
}

/**
 * Génère un code-barres 1D PNG (Data URL) compatible douchettes laser classiques.
 * Utilise EAN-13 si la valeur est un EAN-13 valide, sinon CODE128.
 */
export function genererImageCodeBarreDataUrl(valeur: string): string {
  const propre = valeur.trim();
  if (!propre) return '';
  if (typeof document === 'undefined') return '';

  const check = validerCodeBarreEan(propre);
  const format = check.valide && check.format === 'EAN-13' ? 'EAN13' : 'CODE128';

  try {
    const canvas = document.createElement('canvas');
    JsBarcode(canvas, propre, {
      format,
      width: 2,
      height: 52,
      displayValue: false,
      margin: 4,
      background: '#FFFFFF',
      lineColor: '#0F172A',
    });
    return canvas.toDataURL('image/png');
  } catch {
    try {
      const canvas = document.createElement('canvas');
      JsBarcode(canvas, propre, {
        format: 'CODE128',
        width: 2,
        height: 52,
        displayValue: false,
        margin: 4,
        background: '#FFFFFF',
        lineColor: '#0F172A',
      });
      return canvas.toDataURL('image/png');
    } catch {
      return '';
    }
  }
}

function tronquerTexteCanvas(
  ctx: CanvasRenderingContext2D,
  texte: string,
  largeurMax: number
): string {
  if (ctx.measureText(texte).width <= largeurMax) return texte;
  let courant = texte;
  while (courant.length > 3 && ctx.measureText(`${courant}…`).width > largeurMax) {
    courant = courant.slice(0, -1);
  }
  return `${courant.trimEnd()}…`;
}

function valeurCodeBarreProduit(produit: Produit): string {
  return produit.codeBarre.trim() || obtenirCodeQrProduit(produit);
}

/**
 * Génère une étiquette QR complète en PNG Data URL.
 */
export async function genererEtiquetteQrPngDataUrl(
  produit: Produit,
  devise: string,
  nomBoutique = 'FLASH-SHOP',
  options?: OptionsEtiquetteQr
): Promise<string> {
  const opts = resoudreOptions(options);
  const codeQr = obtenirCodeQrProduit(produit);
  const qrDataUrl = await genererImageQrDataUrl(codeQr, 360);
  const cbDataUrl = opts.afficherCodeBarre1D
    ? genererImageCodeBarreDataUrl(valeurCodeBarreProduit(produit))
    : '';

  const canvas = document.createElement('canvas');
  canvas.width = 520;
  canvas.height = opts.afficherCodeBarre1D ? 720 : 650;
  const ctx = canvas.getContext('2d');
  if (!ctx) return qrDataUrl;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);

  let yCourant = 48;

  if (opts.afficherBoutique) {
    ctx.fillStyle = '#0A3072';
    ctx.fillRect(14, 14, canvas.width - 28, 66);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 25px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      tronquerTexteCanvas(ctx, (nomBoutique || 'FLASH-SHOP').toUpperCase(), canvas.width - 80),
      canvas.width / 2,
      47
    );
    yCourant = 118;
  } else {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    yCourant = 68;
  }

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 25px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    tronquerTexteCanvas(ctx, produit.nom, canvas.width - 72),
    canvas.width / 2,
    yCourant
  );

  const tailleQr = opts.afficherBoutique ? 320 : 350;
  const yQr = yCourant + 26;
  await new Promise<void>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, (canvas.width - tailleQr) / 2, yQr, tailleQr, tailleQr);
      resolve();
    };
    img.onerror = () => reject(new Error('Impossible de charger le QR code'));
    img.src = qrDataUrl;
  });

  let yBas = yQr + tailleQr + 24;

  ctx.fillStyle = '#475569';
  ctx.font = '600 21px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(codeQr, canvas.width / 2, yBas);
  yBas += 24;

  if (cbDataUrl) {
    await new Promise<void>((resolve) => {
      const imgCb = new Image();
      imgCb.onload = () => {
        ctx.drawImage(imgCb, 80, yBas, canvas.width - 160, 56);
        resolve();
      };
      imgCb.onerror = () => resolve();
      imgCb.src = cbDataUrl;
    });
    yBas += 68;
  }

  if (opts.afficherPrix || opts.afficherRef) {
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(56, yBas);
    ctx.lineTo(canvas.width - 56, yBas);
    ctx.stroke();
    yBas += 16;

    if (opts.afficherPrix) {
      ctx.fillStyle = '#0A3072';
      ctx.font = '800 35px system-ui, -apple-system, sans-serif';
      ctx.fillText(formatPrix(produit.prixVente, devise), canvas.width / 2, yBas + 24);
      yBas += 50;
    }

    if (opts.afficherRef) {
      ctx.fillStyle = '#64748B';
      ctx.font = '500 17px ui-monospace, SFMono-Regular, monospace';
      const refText = `Réf. ${produit.reference}${produit.codeBarre ? ` · CB ${produit.codeBarre}` : ''}`;
      ctx.fillText(tronquerTexteCanvas(ctx, refText, canvas.width - 80), canvas.width / 2, yBas + 8);
    }
  }

  return canvas.toDataURL('image/png');
}

/**
 * Télécharge une étiquette QR prête à imprimer ou partager au format PNG.
 */
export async function telechargerEtiquetteQrPng(
  produit: Produit,
  devise: string,
  nomBoutique = 'FLASH-SHOP',
  options?: OptionsEtiquetteQr
): Promise<void> {
  const dataUrl = await genererEtiquetteQrPngDataUrl(produit, devise, nomBoutique, options);
  const lien = document.createElement('a');
  lien.href = dataUrl;
  lien.download = `QR_${nomFichierSecurise(produit.reference || produit.nom)}.png`;
  document.body.appendChild(lien);
  lien.click();
  document.body.removeChild(lien);
}

function dessinerEtiquetteDansPdf(
  doc: jsPDF,
  x: number,
  y: number,
  largeur: number,
  hauteur: number,
  produit: Produit,
  devise: string,
  nomBoutique: string,
  qrImg: string | undefined,
  cbImg: string | undefined,
  opts: Required<OptionsEtiquetteQr>,
  estThermique: boolean
): void {
  const centreX = x + largeur / 2;
  const codeQr = obtenirCodeQrProduit(produit);
  const compact = hauteur < 35 || largeur < 48;

  if (!estThermique) {
    doc.setDrawColor(180, 190, 205);
    doc.setLineWidth(0.22);
    doc.setLineDashPattern([1.2, 1.2], 0);
    doc.roundedRect(x, y, largeur, hauteur, 1.8, 1.8);
    doc.setLineDashPattern([], 0);
  } else {
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.rect(x + 0.6, y + 0.6, largeur - 1.2, hauteur - 1.2);
  }

  let yCourant = y + (estThermique ? 1.5 : 1.2);

  if (opts.afficherBoutique) {
    const hBandeau = estThermique ? 3.8 : compact ? 4.4 : 5.4;
    doc.setFillColor(10, 48, 114);
    doc.roundedRect(x + 0.6, y + 0.6, largeur - 1.2, hBandeau, 1, 1, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(estThermique ? 5.2 : compact ? 5.4 : 6.5);
    const boutiqueTxt = nettoyerTextePdf((nomBoutique || 'FLASH-SHOP').toUpperCase());
    doc.text(boutiqueTxt.slice(0, compact ? 20 : 28), centreX, y + 0.6 + hBandeau * 0.68, {
      align: 'center',
    });
    yCourant = y + 0.6 + hBandeau + (estThermique ? 2.6 : 3.2);
  } else {
    yCourant = y + (estThermique ? 3.4 : 4.2);
  }

  // Nom produit
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(estThermique ? 5.8 : compact ? 6.2 : 7.5);
  const nomCoupe = doc.splitTextToSize(nettoyerTextePdf(produit.nom), largeur - 3.5);
  const premiereLigne = Array.isArray(nomCoupe) ? String(nomCoupe[0] ?? '') : String(nomCoupe);
  doc.text(premiereLigne, centreX, yCourant, { align: 'center' });
  yCourant += estThermique ? 1.2 : 1.6;

  // Calcul hauteur disponible pour QR + éléments bas
  const hCodeTexte = 2.8;
  const hCb = opts.afficherCodeBarre1D && cbImg ? (estThermique ? 6 : compact ? 6.5 : 8) : 0;
  const hPrix = opts.afficherPrix ? (estThermique ? 3.8 : compact ? 4.4 : 5.2) : 0;
  const hRef = opts.afficherRef && !estThermique ? 2.8 : 0;
  const margeBas = estThermique ? 1.6 : 1.8;

  const espaceDispoQr = Math.max(
    10,
    y + hauteur - margeBas - yCourant - hCodeTexte - hCb - hPrix - hRef
  );
  const tailleQr = Math.min(espaceDispoQr, largeur - (estThermique ? 10 : 12), estThermique ? 18 : 34);

  if (estThermique && opts.afficherCodeBarre1D && cbImg) {
    // Sur thermique : QR à gauche, prix/code à droite, code-barres 1D pleine largeur en bas
    const qrSide = Math.min(12.5, Math.max(8, y + hauteur - yCourant - 8.5));
    if (qrImg) {
      doc.addImage(qrImg, 'PNG', x + 2.5, yCourant, qrSide, qrSide);
    }
    const xTexte = x + qrSide + 4;
    const largTexte = largeur - qrSide - 6;
    doc.setFont('courier', 'bold');
    doc.setFontSize(5);
    doc.setTextColor(71, 85, 105);
    doc.text(codeQr, xTexte + largTexte / 2, yCourant + qrSide * 0.35, {
      align: 'center',
      maxWidth: largTexte,
    });
    if (opts.afficherPrix) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(10, 48, 114);
      doc.text(
        nettoyerTextePdf(formatPrix(produit.prixVente, devise)),
        xTexte + largTexte / 2,
        yCourant + qrSide * 0.78,
        { align: 'center', maxWidth: largTexte }
      );
    }
    const yCb = yCourant + qrSide + 1.2;
    doc.addImage(cbImg, 'PNG', x + 3, yCb, largeur - 6, Math.max(5.2, y + hauteur - yCb - 1.5));
    return;
  }

  if (qrImg) {
    doc.addImage(qrImg, 'PNG', centreX - tailleQr / 2, yCourant, tailleQr, tailleQr);
  }
  yCourant += tailleQr + 2.6;

  // Code QR texte
  doc.setTextColor(71, 85, 105);
  doc.setFont('courier', 'bold');
  doc.setFontSize(estThermique ? 5.2 : compact ? 5.4 : 6.4);
  doc.text(codeQr, centreX, yCourant, { align: 'center' });
  yCourant += estThermique ? 1.2 : 1.5;

  // Code-barres 1D optionnel
  if (opts.afficherCodeBarre1D && cbImg) {
    const largeurCb = Math.min(largeur - 6, 44);
    doc.addImage(cbImg, 'PNG', centreX - largeurCb / 2, yCourant, largeurCb, hCb - 1);
    yCourant += hCb + 0.6;
  }

  // Prix
  if (opts.afficherPrix) {
    doc.setTextColor(10, 48, 114);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(estThermique ? 7.8 : compact ? 7.8 : 9.4);
    doc.text(
      nettoyerTextePdf(formatPrix(produit.prixVente, devise)),
      centreX,
      yCourant + (estThermique ? 2 : 2.6),
      { align: 'center' }
    );
    yCourant += hPrix;
  }

  // Référence (sur A4)
  if (opts.afficherRef && !estThermique) {
    doc.setTextColor(100, 116, 139);
    doc.setFont('courier', 'normal');
    doc.setFontSize(compact ? 4.8 : 5.4);
    const refTxt = `Réf. ${produit.reference}`;
    doc.text(refTxt, centreX, Math.min(y + hauteur - 1.5, yCourant + 1.2), { align: 'center' });
  }
}

/**
 * Génère et télécharge une planche PDF (A4 multi-grilles ou rouleau thermique)
 * avec quantités personnalisées par produit.
 */
export async function telechargerPlancheQrPersonnaliseePdf(
  entrees: ReadonlyArray<EntreeImpressionEtiquette>,
  devise: string,
  nomBoutique = 'FLASH-SHOP',
  options?: OptionsEtiquetteQr,
  nomFichier?: string
): Promise<number> {
  const opts = resoudreOptions(options);
  const listeEtiquettes: Produit[] = [];
  for (const e of entrees) {
    const qte = Math.max(0, Math.min(120, Math.floor(e.quantite)));
    for (let i = 0; i < qte; i++) {
      listeEtiquettes.push(e.produit);
    }
  }
  if (listeEtiquettes.length === 0) return 0;

  const cacheQr = new Map<string, string>();
  const cacheCb = new Map<string, string>();
  for (const p of new Set(listeEtiquettes)) {
    const codeQr = obtenirCodeQrProduit(p);
    if (!cacheQr.has(codeQr)) {
      cacheQr.set(codeQr, await genererImageQrDataUrl(codeQr, 280));
    }
    if (opts.afficherCodeBarre1D) {
      const valCb = valeurCodeBarreProduit(p);
      if (!cacheCb.has(valCb)) {
        cacheCb.set(valCb, genererImageCodeBarreDataUrl(valCb));
      }
    }
  }

  let doc: jsPDF;
  const estThermique =
    opts.format === 'thermique-50x30' || opts.format === 'thermique-40x30';

  if (estThermique) {
    const largeurMm = opts.format === 'thermique-50x30' ? 50 : 40;
    const hauteurMm = 30;
    doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: [largeurMm, hauteurMm],
    });

    listeEtiquettes.forEach((produit, index) => {
      if (index > 0) doc.addPage([largeurMm, hauteurMm], 'landscape');
      const codeQr = obtenirCodeQrProduit(produit);
      const valCb = valeurCodeBarreProduit(produit);
      dessinerEtiquetteDansPdf(
        doc,
        0,
        0,
        largeurMm,
        hauteurMm,
        produit,
        devise,
        nomBoutique,
        cacheQr.get(codeQr),
        cacheCb.get(valCb),
        opts,
        true
      );
    });
  } else {
    doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const grille =
      opts.format === 'a4-4x6'
        ? { colonnes: 4, lignes: 6, margeX: 9, margeY: 10, gapX: 3.5, gapY: 3.5 }
        : opts.format === 'a4-2x4'
          ? { colonnes: 2, lignes: 4, margeX: 12, margeY: 12, gapX: 6, gapY: 6 }
          : { colonnes: 3, lignes: 5, margeX: 12, margeY: 12, gapX: 5, gapY: 5 };

    const parPage = grille.colonnes * grille.lignes;
    const largeurCarte =
      (210 - grille.margeX * 2 - grille.gapX * (grille.colonnes - 1)) / grille.colonnes;
    const hauteurCarte =
      (297 - grille.margeY * 2 - grille.gapY * (grille.lignes - 1)) / grille.lignes;

    listeEtiquettes.forEach((produit, index) => {
      if (index > 0 && index % parPage === 0) {
        doc.addPage();
      }
      const pos = index % parPage;
      const col = pos % grille.colonnes;
      const lig = Math.floor(pos / grille.colonnes);
      const x = grille.margeX + col * (largeurCarte + grille.gapX);
      const y = grille.margeY + lig * (hauteurCarte + grille.gapY);
      const codeQr = obtenirCodeQrProduit(produit);
      const valCb = valeurCodeBarreProduit(produit);

      dessinerEtiquetteDansPdf(
        doc,
        x,
        y,
        largeurCarte,
        hauteurCarte,
        produit,
        devise,
        nomBoutique,
        cacheQr.get(codeQr),
        cacheCb.get(valCb),
        opts,
        false
      );
    });
  }

  const produitsUniques = new Set(listeEtiquettes.map((p) => p.id));
  const suffixeFormat = opts.format.replace('-', '_');
  const cibleNom =
    nomFichier ||
    (produitsUniques.size === 1
      ? `Etiquettes_${nomFichierSecurise(listeEtiquettes[0].reference)}_${suffixeFormat}.pdf`
      : `Planche_QR_${nomFichierSecurise(nomBoutique)}_${suffixeFormat}_${new Date().toISOString().slice(0, 10)}.pdf`);
  doc.save(cibleNom);
  return listeEtiquettes.length;
}

/**
 * Raccourci rétro-compatible pour imprimer N exemplaires identiques par produit.
 */
export async function telechargerPlancheQrPdf(
  produits: ReadonlyArray<Produit>,
  devise: string,
  nomBoutique = 'FLASH-SHOP',
  exemplairesParProduit = 1,
  nomFichier?: string,
  options?: OptionsEtiquetteQr
): Promise<void> {
  if (produits.length === 0) return;
  const entrees = produits.map((produit) => ({
    produit,
    quantite: exemplairesParProduit,
  }));
  await telechargerPlancheQrPersonnaliseePdf(entrees, devise, nomBoutique, options, nomFichier);
}

/**
 * Lance l'impression directe du navigateur ; si l'iframe bloque window.print(),
 * ou si un format thermique / plusieurs exemplaires est demandé, génère le PDF prêt à imprimer.
 */
export async function imprimerOuTelechargerEtiquetteQr(
  produit: Produit,
  devise: string,
  nomBoutique = 'FLASH-SHOP',
  exemplaires = 1,
  options?: OptionsEtiquetteQr
): Promise<'print' | 'pdf_download'> {
  const estThermique =
    options?.format === 'thermique-50x30' || options?.format === 'thermique-40x30';
  if (exemplaires > 1 || estThermique) {
    await telechargerPlancheQrPdf([produit], devise, nomBoutique, exemplaires, undefined, options);
    return 'pdf_download';
  }

  if (window.self === window.top) {
    window.print();
    return 'print';
  }

  let declenche = false;
  const marquer = () => {
    declenche = true;
  };
  window.addEventListener('beforeprint', marquer);
  try {
    window.print();
  } catch {
    // Bascule sur PDF si l'iframe bloque l'impression
  } finally {
    window.removeEventListener('beforeprint', marquer);
  }

  if (declenche) {
    return 'print';
  }

  await telechargerPlancheQrPdf([produit], devise, nomBoutique, 1, undefined, options);
  return 'pdf_download';
}
