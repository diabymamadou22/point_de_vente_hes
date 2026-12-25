import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { FormatImpression } from '../components/FactureImprimable';
import { DesignFactureA4, ParametresBoutique, Vente } from '../types';
import { formatDateCourte, formatDateHeure, formatPrix } from '../utils/format';
import {
  LogoPdfResolu,
  ajouterLogoDansPdf,
  obtenirLogoPdfSync,
  prechargerLogoPdf,
} from './logoPdf';
import { genererCodeQrVente } from './qrCode';

function dessinerQrVectorielPdf(
  doc: jsPDF,
  valeur: string,
  x: number,
  y: number,
  tailleMm: number
): void {
  try {
    const qr = QRCode.create(valeur, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const data = qr.modules.data;
    const moduleSize = tailleMm / count;

    doc.setFillColor(255, 255, 255);
    doc.rect(x - 1, y - 1, tailleMm + 2, tailleMm + 2, 'F');
    doc.setFillColor(15, 23, 42);
    for (let row = 0; row < count; row++) {
      for (let col = 0; col < count; col++) {
        if (data[row * count + col]) {
          doc.rect(x + col * moduleSize, y + row * moduleSize, moduleSize, moduleSize, 'F');
        }
      }
    }
  } catch {
    // Ignore si génération QR impossible
  }
}

function getPaletteA4(design: DesignFactureA4) {
  switch (design) {
    case 'moderne_emeraude':
      return {
        minimal: false,
        enteteFond: [6, 95, 70] as const,
        enteteBord: [52, 211, 153] as const,
        enteteTitre: [255, 255, 255] as const,
        enteteSous: [209, 250, 229] as const,
        enteteLabel: [110, 231, 183] as const,
        tableFond: [6, 95, 70] as const,
        tableTexte: [255, 255, 255] as const,
        carteFond: [240, 253, 244] as const,
        carteBord: [167, 243, 208] as const,
        totalTexte: [6, 95, 70] as const,
      };
    case 'prestige_noir':
      return {
        minimal: false,
        enteteFond: [15, 23, 42] as const,
        enteteBord: [245, 158, 11] as const,
        enteteTitre: [255, 255, 255] as const,
        enteteSous: [203, 213, 225] as const,
        enteteLabel: [251, 191, 36] as const,
        tableFond: [15, 23, 42] as const,
        tableTexte: [252, 211, 77] as const,
        carteFond: [255, 251, 235] as const,
        carteBord: [253, 230, 138] as const,
        totalTexte: [15, 23, 42] as const,
      };
    case 'minimal_epure':
      return {
        minimal: true,
        enteteFond: [255, 255, 255] as const,
        enteteBord: [30, 41, 59] as const,
        enteteTitre: [15, 23, 42] as const,
        enteteSous: [100, 116, 139] as const,
        enteteLabel: [71, 85, 105] as const,
        tableFond: [241, 245, 249] as const,
        tableTexte: [30, 41, 59] as const,
        carteFond: [255, 255, 255] as const,
        carteBord: [203, 213, 225] as const,
        totalTexte: [15, 23, 42] as const,
      };
    case 'classique_bleu':
    default:
      return {
        minimal: false,
        enteteFond: [10, 48, 114] as const,
        enteteBord: [249, 115, 22] as const,
        enteteTitre: [255, 255, 255] as const,
        enteteSous: [219, 234, 254] as const,
        enteteLabel: [253, 186, 116] as const,
        tableFond: [13, 53, 122] as const,
        tableTexte: [255, 255, 255] as const,
        carteFond: [248, 250, 252] as const,
        carteBord: [226, 232, 240] as const,
        totalTexte: [10, 48, 114] as const,
      };
  }
}

function genererPdfA4(
  vente: Vente,
  parametres: ParametresBoutique,
  design: DesignFactureA4,
  logo: LogoPdfResolu | null
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const devise = parametres.devise || 'FCFA';
  const paye = vente.estCredit ? Math.min(vente.total, vente.montantPaye ?? 0) : vente.total;
  const reste = Math.max(0, vente.total - paye);
  const estSolde = reste <= 0;
  const nbArticles = vente.lignes.reduce((s, l) => s + l.quantite, 0);
  const messagePied =
    parametres.piedFacture?.trim() || 'Merci pour votre confiance et à bientôt !';
  const palette = getPaletteA4(design);

  // Bandeau en-tête selon le design choisi
  doc.setFillColor(palette.enteteFond[0], palette.enteteFond[1], palette.enteteFond[2]);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setFillColor(palette.enteteBord[0], palette.enteteBord[1], palette.enteteBord[2]);
  doc.rect(0, 34, 210, palette.minimal ? 0.8 : 1.8, 'F');

  let xTitre = 14;
  if (logo) {
    doc.setFillColor(
      palette.minimal ? 248 : 255,
      palette.minimal ? 250 : 255,
      palette.minimal ? 252 : 255
    );
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(14, 7, 20, 20, 2.5, 2.5, palette.minimal ? 'FD' : 'F');
    if (ajouterLogoDansPdf(doc, logo, 15, 8, 18)) {
      xTitre = 38;
    }
  }

  doc.setTextColor(palette.enteteTitre[0], palette.enteteTitre[1], palette.enteteTitre[2]);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(parametres.nomBoutique || 'FLASH-SHOP', xTitre, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(palette.enteteSous[0], palette.enteteSous[1], palette.enteteSous[2]);
  doc.text(parametres.sousTitre || '', xTitre, 21);
  doc.text(`${parametres.adresse} · Tél : ${parametres.telephone}`, xTitre, 27);

  // Référence facture à droite
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(palette.enteteLabel[0], palette.enteteLabel[1], palette.enteteLabel[2]);
  doc.text(vente.estCredit ? 'FACTURE À CRÉDIT' : 'FACTURE DE VENTE', 196, 13, {
    align: 'right',
  });
  doc.setFontSize(13);
  doc.setTextColor(palette.enteteTitre[0], palette.enteteTitre[1], palette.enteteTitre[2]);
  doc.text(vente.numeroFacture, 196, 20, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(palette.enteteSous[0], palette.enteteSous[1], palette.enteteSous[2]);
  doc.text(formatDateHeure(vente.date), 196, 26, { align: 'right' });

  // Encadrés Client & Règlement
  let y = 44;
  doc.setFillColor(palette.carteFond[0], palette.carteFond[1], palette.carteFond[2]);
  doc.setDrawColor(palette.carteBord[0], palette.carteBord[1], palette.carteBord[2]);
  doc.roundedRect(14, y, 88, 22, 2, 2, 'FD');
  doc.roundedRect(108, y, 88, 22, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('FACTURÉ À', 18, y + 6);
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(vente.clientNom || 'Client comptoir', 18, y + 12.5);
  if (vente.clientTelephone) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`Tél : ${vente.clientTelephone}`, 18, y + 18);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('RÈGLEMENT & STATUT', 112, y + 6);
  doc.setFontSize(9);
  doc.setTextColor(
    !vente.estCredit || estSolde ? 5 : 194,
    !vente.estCredit || estSolde ? 150 : 65,
    !vente.estCredit || estSolde ? 105 : 12
  );
  const statutTxt = !vente.estCredit ? 'PAYÉE' : estSolde ? 'CRÉDIT SOLDÉ' : 'CRÉDIT EN COURS';
  doc.text(statutTxt, 192, y + 6, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`Mode : ${vente.estCredit ? 'Crédit client' : vente.modePaiement}`, 112, y + 11.5);
  const auteurVente = vente.vendeur || parametres.nomGerant;
  if (vente.estCredit && vente.dateEcheanceCredit) {
    doc.setTextColor(194, 65, 12);
    doc.text(`Échéance : ${formatDateCourte(vente.dateEcheanceCredit)}`, 112, y + 16);
    doc.setTextColor(51, 65, 85);
    doc.text(`Établi par : ${auteurVente}`, 112, y + 20.3);
  } else {
    doc.text(`Établi par : ${auteurVente}`, 112, y + 18);
  }

  // Tableau des articles
  y += 30;
  doc.setFillColor(palette.tableFond[0], palette.tableFond[1], palette.tableFond[2]);
  doc.rect(14, y, 182, 8.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(palette.tableTexte[0], palette.tableTexte[1], palette.tableTexte[2]);
  doc.text('Réf.', 17, y + 5.7);
  doc.text('Désignation', 42, y + 5.7);
  doc.text('Qté', 128, y + 5.7, { align: 'right' });
  doc.text('Prix unit.', 160, y + 5.7, { align: 'right' });
  doc.text('Montant', 193, y + 5.7, { align: 'right' });
  y += 8.5;

  vente.lignes.forEach((l, idx) => {
    const lignesNom = doc.splitTextToSize(l.nomProduit, 74) as string[];
    const hauteurLigne = Math.max(7.5, lignesNom.length * 4.5 + 3);
    if (y + hauteurLigne > 250) {
      doc.addPage();
      y = 18;
    }

    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(14, y, 182, hauteurLigne, 'F');
    }
    doc.setDrawColor(241, 245, 249);
    doc.line(14, y + hauteurLigne, 196, y + hauteurLigne);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(l.reference || '—', 17, y + 5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(lignesNom, 42, y + 5);

    doc.setFont('helvetica', 'normal');
    doc.text(String(l.quantite), 128, y + 5, { align: 'right' });
    doc.text(formatPrix(l.prixUnitaire, devise), 160, y + 5, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.text(formatPrix(l.sousTotal, devise), 193, y + 5, { align: 'right' });

    y += hauteurLigne;
  });

  // Bloc totaux + versements crédit
  y += 8;
  if (y > 240) {
    doc.addPage();
    y = 18;
  }

  if (vente.estCredit && vente.paiementsCredit && vente.paiementsCredit.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(`VERSEMENTS ENREGISTRÉS (${vente.paiementsCredit.length})`, 14, y + 4);
    let yPay = y + 9;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    vente.paiementsCredit.slice(0, 6).forEach((p) => {
      doc.setTextColor(71, 85, 105);
      doc.text(`${formatDateHeure(p.date)} · ${p.modePaiement}`, 14, yPay);
      doc.setTextColor(5, 150, 105);
      doc.text(`+${formatPrix(p.montant, devise)}`, 114, yPay, { align: 'right' });
      yPay += 4.8;
    });
  }

  const aRemise = (vente.remise ?? 0) > 0;
  const decalageRemise = aRemise ? 11 : 0;
  const hauteurBoxTotaux = (vente.estCredit ? 30 : 18) + decalageRemise;
  doc.setFillColor(palette.carteFond[0], palette.carteFond[1], palette.carteFond[2]);
  doc.setDrawColor(palette.carteBord[0], palette.carteBord[1], palette.carteBord[2]);
  doc.roundedRect(122, y, 74, hauteurBoxTotaux, 2, 2, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text("Nombre d'articles", 126, y + 6);
  doc.text(String(nbArticles), 192, y + 6, { align: 'right' });

  if (aRemise) {
    const brut = vente.sousTotalBrut ?? vente.total + (vente.remise ?? 0);
    doc.text('Sous-total', 126, y + 11.5);
    doc.text(formatPrix(brut, devise), 192, y + 11.5, { align: 'right' });
    doc.setTextColor(225, 29, 72);
    doc.text('Remise', 126, y + 16.5);
    doc.text(`-${formatPrix(vente.remise ?? 0, devise)}`, 192, y + 16.5, { align: 'right' });
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(palette.totalTexte[0], palette.totalTexte[1], palette.totalTexte[2]);
  doc.text('TOTAL', 126, y + 13.5 + decalageRemise);
  doc.text(formatPrix(vente.total, devise), 192, y + 13.5 + decalageRemise, { align: 'right' });

  if (vente.estCredit) {
    doc.setFontSize(8.5);
    doc.setTextColor(5, 150, 105);
    doc.text('Montant payé', 126, y + 20.5 + decalageRemise);
    doc.text(formatPrix(paye, devise), 192, y + 20.5 + decalageRemise, { align: 'right' });

    doc.setFontSize(9.5);
    doc.setTextColor(234, 88, 12);
    doc.text('Reste à payer', 126, y + 26.5 + decalageRemise);
    doc.text(formatPrix(reste, devise), 192, y + 26.5 + decalageRemise, { align: 'right' });
  }

  // Signatures & Pied de page (saut de page automatique si le bas déborde)
  let ySig = Math.max(y + hauteurBoxTotaux + 18, 250);
  if (ySig > 252) {
    doc.addPage();
    ySig = 32;
  }
  doc.setDrawColor(203, 213, 225);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('Signature du client', 55, ySig, { align: 'center' });
  doc.line(24, ySig + 14, 86, ySig + 14);

  doc.text(`Cachet & Signature ${parametres.nomBoutique}`, 155, ySig, { align: 'center' });
  doc.line(124, ySig + 14, 186, ySig + 14);

  // QR code de vérification du reçu en bas à droite
  const qrVente = genererCodeQrVente(vente.numeroFacture);
  dessinerQrVectorielPdf(doc, qrVente, 174, ySig + 17, 19);
  doc.setFont('courier', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Vérif. reçu', 183.5, ySig + 38.5, { align: 'center' });

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(messagePied, 92, ySig + 25, { align: 'center', maxWidth: 150 });

  return doc;
}

function genererPdfA5(
  vente: Vente,
  parametres: ParametresBoutique,
  logo: LogoPdfResolu | null
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a5' });
  const devise = parametres.devise || 'FCFA';
  const paye = vente.estCredit ? Math.min(vente.total, vente.montantPaye ?? 0) : vente.total;
  const reste = Math.max(0, vente.total - paye);
  const messagePied =
    parametres.piedFacture?.trim() || 'Merci pour votre confiance et à bientôt !';

  let xBoutique = 10;
  if (logo) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(10, 10, 12.5, 12.5, 1.5, 1.5, 'FD');
    if (ajouterLogoDansPdf(doc, logo, 10.75, 10.75, 11)) {
      xBoutique = 25.5;
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(10, 48, 114);
  doc.text(parametres.nomBoutique || 'FLASH-SHOP', xBoutique, 14.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(parametres.sousTitre || '', xBoutique, 18.8);
  doc.text(`${parametres.adresse} · ${parametres.telephone}`, xBoutique, 22.8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(10, 48, 114);
  doc.text(vente.numeroFacture, 138, 14.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(formatDateHeure(vente.date), 138, 19, { align: 'right' });
  doc.text(vente.estCredit ? 'Crédit client' : vente.modePaiement, 138, 23, { align: 'right' });

  doc.setDrawColor(10, 48, 114);
  doc.setLineWidth(0.6);
  doc.line(10, 27, 138, 27);

  let y = 33;
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(10, y, 128, 9, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  const echeanceA5 =
    vente.estCredit && vente.dateEcheanceCredit
      ? ` · Échéance : ${formatDateCourte(vente.dateEcheanceCredit)}`
      : '';
  const infoClient = `${
    vente.clientTelephone
      ? `Client : ${vente.clientNom} (${vente.clientTelephone})`
      : `Client : ${vente.clientNom}`
  }${echeanceA5}`;
  doc.text(infoClient, 13, y + 6);

  y += 14;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('Article', 10, y);
  doc.text('Qté', 86, y, { align: 'right' });
  doc.text('P.U.', 111, y, { align: 'right' });
  doc.text('Total', 138, y, { align: 'right' });
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(10, y + 2, 138, y + 2);
  y += 6.5;

  vente.lignes.forEach((l) => {
    const lignesNom = doc.splitTextToSize(l.nomProduit, 66) as string[];
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(lignesNom, 10, y);
    doc.text(String(l.quantite), 86, y, { align: 'right' });
    doc.text(formatPrix(l.prixUnitaire, devise), 111, y, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.text(formatPrix(l.sousTotal, devise), 138, y, { align: 'right' });
    y += Math.max(6, lignesNom.length * 4.2 + 2);
  });

  doc.line(10, y + 1, 138, y + 1);
  y += 7;
  if ((vente.remise ?? 0) > 0) {
    const brut = vente.sousTotalBrut ?? vente.total + (vente.remise ?? 0);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text('Sous-total', 10, y);
    doc.text(formatPrix(brut, devise), 138, y, { align: 'right' });
    y += 4.8;
    doc.setTextColor(225, 29, 72);
    doc.text('Remise', 10, y);
    doc.text(`-${formatPrix(vente.remise ?? 0, devise)}`, 138, y, { align: 'right' });
    y += 5.5;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(10, 48, 114);
  doc.text('TOTAL À PAYER', 10, y);
  doc.text(formatPrix(vente.total, devise), 138, y, { align: 'right' });

  if (vente.estCredit) {
    y += 6;
    doc.setFontSize(8.5);
    doc.setTextColor(5, 150, 105);
    doc.text('Montant payé', 10, y);
    doc.text(formatPrix(paye, devise), 138, y, { align: 'right' });
    y += 5;
    doc.setTextColor(234, 88, 12);
    doc.text('Reste à payer', 10, y);
    doc.text(formatPrix(reste, devise), 138, y, { align: 'right' });
  }

  const qrA5 = genererCodeQrVente(vente.numeroFacture);
  let yPiedA5 = y + 10;
  if (yPiedA5 > 180) {
    doc.addPage();
    yPiedA5 = 20;
  }
  dessinerQrVectorielPdf(doc, qrA5, 121, yPiedA5, 16);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(messagePied, 64, Math.min(198, yPiedA5 + 8), { align: 'center', maxWidth: 102 });

  return doc;
}

function genererPdfTicketThermique(
  vente: Vente,
  parametres: ParametresBoutique,
  logo: LogoPdfResolu | null,
  largeurMm: 58 | 80
): jsPDF {
  const est58 = largeurMm === 58;
  const marge = est58 ? 3.5 : 5;
  const centre = largeurMm / 2;
  const droite = largeurMm - marge;
  const largeurUtile = largeurMm - marge * 2;
  const separateur = est58
    ? '------------------------------'
    : '------------------------------------------';
  const devise = parametres.devise || 'FCFA';
  const paye = vente.estCredit ? Math.min(vente.total, vente.montantPaye ?? 0) : vente.total;
  const reste = Math.max(0, vente.total - paye);
  const messagePied =
    parametres.piedFacture?.trim() || 'Merci pour votre confiance et à bientôt !';

  const aRemiseTicket = (vente.remise ?? 0) > 0;
  const hauteurEstimee = Math.max(
    est58 ? 148 : 158,
    (est58 ? 112 : 122) +
      vente.lignes.length * (est58 ? 12 : 11) +
      (vente.estCredit ? 18 : 0) +
      (vente.estCredit && vente.dateEcheanceCredit ? 5 : 0) +
      (aRemiseTicket ? 9 : 0) +
      (vente.vendeur ? 4 : 0)
  );
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [largeurMm, hauteurEstimee],
  });

  // Noir pur pour une impression thermique nette sur machine POS
  doc.setTextColor(0, 0, 0);

  let y = est58 ? 6 : 8;
  const tailleLogo = est58 ? 10 : 12;
  if (logo && ajouterLogoDansPdf(doc, logo, centre - tailleLogo / 2, y, tailleLogo)) {
    y += tailleLogo + 3;
  }

  doc.setFont('courier', 'bold');
  doc.setFontSize(est58 ? 9.5 : 11);
  doc.setTextColor(0, 0, 0);
  doc.text((parametres.nomBoutique || 'FLASH-SHOP').toUpperCase(), centre, y, { align: 'center' });
  y += est58 ? 3.8 : 4.2;

  doc.setFont('courier', 'normal');
  doc.setFontSize(est58 ? 6.5 : 7.5);
  if (parametres.sousTitre) {
    doc.text(parametres.sousTitre, centre, y, { align: 'center', maxWidth: largeurUtile });
    y += est58 ? 3.2 : 3.6;
  }
  doc.text(parametres.adresse || '', centre, y, { align: 'center', maxWidth: largeurUtile });
  y += est58 ? 3.2 : 3.6;
  doc.text(`Tél: ${parametres.telephone}`, centre, y, { align: 'center' });
  y += 3.8;

  doc.text(separateur, centre, y, { align: 'center' });
  y += 3.8;

  doc.text(`N° Facture: ${vente.numeroFacture}`, marge, y);
  y += est58 ? 3.3 : 3.8;
  doc.text(`Date: ${formatDateHeure(vente.date)}`, marge, y);
  y += est58 ? 3.3 : 3.8;
  doc.text(`Client: ${vente.clientNom}`, marge, y, { maxWidth: largeurUtile });
  y += est58 ? 3.3 : 3.8;
  if (vente.clientTelephone) {
    doc.text(`Tél client: ${vente.clientTelephone}`, marge, y);
    y += est58 ? 3.3 : 3.8;
  }
  doc.text(`Règlement: ${vente.estCredit ? 'Crédit' : vente.modePaiement}`, marge, y);
  y += est58 ? 3.5 : 4;
  if (vente.estCredit && vente.dateEcheanceCredit) {
    doc.setFont('courier', 'bold');
    doc.text(`Échéance: ${formatDateCourte(vente.dateEcheanceCredit)}`, marge, y);
    doc.setFont('courier', 'normal');
    y += est58 ? 3.5 : 4;
  }
  if (vente.vendeur) {
    doc.text(`Vendeur: ${vente.vendeur}`, marge, y);
    y += est58 ? 3.5 : 4;
  }

  doc.text(separateur, centre, y, { align: 'center' });
  y += 3.8;

  vente.lignes.forEach((l) => {
    doc.setFont('courier', 'bold');
    doc.setFontSize(est58 ? 6.8 : 7.5);
    const noms = doc.splitTextToSize(l.nomProduit, largeurUtile) as string[];
    doc.text(noms, marge, y);
    y += noms.length * (est58 ? 3.1 : 3.5);

    doc.setFont('courier', 'normal');
    doc.text(`${l.quantite} x ${formatPrix(l.prixUnitaire, devise)}`, marge, y);
    doc.setFont('courier', 'bold');
    doc.text(formatPrix(l.sousTotal, devise), droite, y, { align: 'right' });
    y += est58 ? 4 : 4.5;
  });

  doc.setFont('courier', 'normal');
  doc.text(separateur, centre, y, { align: 'center' });
  y += 4.2;

  if (aRemiseTicket) {
    const brut = vente.sousTotalBrut ?? vente.total + (vente.remise ?? 0);
    doc.setFont('courier', 'normal');
    doc.setFontSize(est58 ? 7 : 8);
    doc.text('SOUS-TOTAL', marge, y);
    doc.text(formatPrix(brut, devise), droite, y, { align: 'right' });
    y += est58 ? 3.5 : 4;
    doc.text('REMISE', marge, y);
    doc.text(`-${formatPrix(vente.remise ?? 0, devise)}`, droite, y, { align: 'right' });
    y += est58 ? 3.8 : 4.2;
  }

  doc.setFont('courier', 'bold');
  doc.setFontSize(est58 ? 8.8 : 10);
  doc.text('TOTAL', marge, y);
  doc.text(formatPrix(vente.total, devise), droite, y, { align: 'right' });

  if (vente.estCredit) {
    y += est58 ? 4 : 4.5;
    doc.setFontSize(est58 ? 7 : 8);
    doc.text('PAYÉ', marge, y);
    doc.text(formatPrix(paye, devise), droite, y, { align: 'right' });
    y += est58 ? 3.8 : 4.2;
    doc.text('RESTE À PAYER', marge, y);
    doc.text(formatPrix(reste, devise), droite, y, { align: 'right' });
  }

  y += est58 ? 4.2 : 5;
  doc.setFont('courier', 'normal');
  doc.setFontSize(est58 ? 6.2 : 7);
  doc.text(separateur, centre, y, { align: 'center' });
  y += 3.2;

  const tailleQr = est58 ? 18 : 22;
  dessinerQrVectorielPdf(doc, genererCodeQrVente(vente.numeroFacture), centre - tailleQr / 2, y, tailleQr);
  y += tailleQr + 3.2;
  doc.setTextColor(0, 0, 0);
  doc.setFontSize(est58 ? 6 : 6.5);
  doc.text('Scannez pour retrouver ce reçu', centre, y, { align: 'center' });
  y += 3.8;
  doc.setFontSize(est58 ? 6.5 : 7);
  doc.text(messagePied, centre, y, { align: 'center', maxWidth: largeurUtile });

  return doc;
}

function creerDocumentPdf(
  vente: Vente,
  parametres: ParametresBoutique,
  format: FormatImpression,
  logo: LogoPdfResolu | null,
  designA4?: DesignFactureA4
): jsPDF {
  const designEffectif = designA4 ?? parametres.designFactureA4 ?? 'classique_bleu';
  if (format === 'a4_pro') return genererPdfA4(vente, parametres, designEffectif, logo);
  if (format === 'a5_compact') return genererPdfA5(vente, parametres, logo);
  return genererPdfTicketThermique(vente, parametres, logo, format === 'ticket_58' ? 58 : 80);
}

function ouvrirOuTelechargerPdf(doc: jsPDF, nomFichier: string): 'pdf_tab' | 'pdf_download' {
  doc.autoPrint();
  try {
    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    const lien = document.createElement('a');
    lien.href = url;
    lien.target = '_blank';
    lien.rel = 'noopener noreferrer';
    document.body.appendChild(lien);
    lien.click();
    document.body.removeChild(lien);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return 'pdf_tab';
  } catch {
    doc.save(nomFichier);
    return 'pdf_download';
  }
}

/**
 * Génère et télécharge directement la facture au format PDF selon le modèle choisi.
 */
export function telechargerPdfFacture(
  vente: Vente,
  parametres: ParametresBoutique,
  format: FormatImpression,
  designA4?: DesignFactureA4
): void {
  const logoSync = obtenirLogoPdfSync(parametres.logoDataUrl);
  if (logoSync) {
    const doc = creerDocumentPdf(vente, parametres, format, logoSync, designA4);
    doc.save(`${vente.numeroFacture}_${format}.pdf`);
    return;
  }

  void prechargerLogoPdf(parametres.logoDataUrl).then((logoCharge) => {
    const doc = creerDocumentPdf(vente, parametres, format, logoCharge, designA4);
    doc.save(`${vente.numeroFacture}_${format}.pdf`);
  });
}

/**
 * Lance l'impression directe du navigateur ; si l'environnement (aperçu iframe) bloque window.print(),
 * ouvre directement la facture PDF avec déclenchement d'impression dans un nouvel onglet.
 */
export function imprimerOuTelechargerFacture(
  vente: Vente,
  parametres: ParametresBoutique,
  format: FormatImpression,
  designA4?: DesignFactureA4
): 'print' | 'pdf_tab' | 'pdf_download' {
  const root = document.documentElement;
  root.setAttribute('data-print-format', format);

  const idStylePage = 'flash-shop-print-page';
  const ancienStyle = document.getElementById(idStylePage);
  if (ancienStyle) ancienStyle.remove();

  const stylePage = document.createElement('style');
  stylePage.id = idStylePage;
  if (format === 'ticket_80') {
    stylePage.textContent = '@page { size: 80mm auto; margin: 0mm; }';
  } else if (format === 'ticket_58') {
    stylePage.textContent = '@page { size: 58mm auto; margin: 0mm; }';
  } else if (format === 'a5_compact') {
    stylePage.textContent = '@page { size: A5 portrait; margin: 8mm; }';
  } else {
    stylePage.textContent = '@page { size: A4 portrait; margin: 10mm; }';
  }
  document.head.appendChild(stylePage);

  const nettoyerFormat = () => {
    root.removeAttribute('data-print-format');
    document.getElementById(idStylePage)?.remove();
    window.removeEventListener('afterprint', nettoyerFormat);
  };
  window.addEventListener('afterprint', nettoyerFormat);
  setTimeout(nettoyerFormat, 8000);

  // Hors iframe (onglet navigateur normal, PWA installée ou machine POS) : impression directe
  if (window.self === window.top) {
    window.print();
    return 'print';
  }

  let avantImpressionDeclenche = false;
  const marquerImpression = () => {
    avantImpressionDeclenche = true;
  };

  window.addEventListener('beforeprint', marquerImpression);
  try {
    window.print();
  } catch {
    // Bascule ci-dessous si l'iframe bloque window.print()
  } finally {
    window.removeEventListener('beforeprint', marquerImpression);
  }

  if (avantImpressionDeclenche) {
    return 'print';
  }

  nettoyerFormat();
  const nomFichier = `${vente.numeroFacture}_${format}.pdf`;
  const logoSync = obtenirLogoPdfSync(parametres.logoDataUrl);
  if (logoSync) {
    const doc = creerDocumentPdf(vente, parametres, format, logoSync, designA4);
    return ouvrirOuTelechargerPdf(doc, nomFichier);
  }

  void prechargerLogoPdf(parametres.logoDataUrl).then((logoCharge) => {
    const doc = creerDocumentPdf(vente, parametres, format, logoCharge, designA4);
    ouvrirOuTelechargerPdf(doc, nomFichier);
  });
  return 'pdf_tab';
}
