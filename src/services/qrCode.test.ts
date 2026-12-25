import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assurerCodesQrProduits,
  corrigerQwertyVersAzerty,
  detecterProbableQwertyAzerty,
  genererCodeQr,
  genererCodeQrVente,
  genererReferenceProduit,
  trouverProduitParCodeScanne,
  trouverVenteParCodeScanne,
  validerCodeBarreEan,
} from './qrCode';
import { Produit } from '../types';

const produitsMock: Produit[] = [
  {
    id: 'prod-1',
    reference: 'TEL-001',
    codeBarre: '880609500101',
    codeQr: 'FS-TEL-001',
    nom: 'Samsung Galaxy A55',
    description: '',
    categorieId: 'cat-tel',
    prixAchat: 280000,
    prixVente: 320000,
    stock: 10,
    seuil: 3,
    dateAjout: '2026-10-01T00:00:00.000Z',
  },
  {
    id: 'prod-2',
    reference: 'CHG-025',
    codeBarre: '',
    nom: 'Chargeur 25W',
    description: '',
    categorieId: 'cat-acc',
    prixAchat: 5000,
    prixVente: 7500,
    stock: 20,
    seuil: 5,
    dateAjout: '2026-10-02T00:00:00.000Z',
  },
];

test('genererCodeQr formate et évite les doublons', () => {
  assert.equal(genererCodeQr('tel-001'), 'FS-TEL-001');
  const sansDoublon = genererCodeQr('TEL-001', ['FS-TEL-001']);
  assert.notEqual(sansDoublon, 'FS-TEL-001');
  assert.ok(sansDoublon.startsWith('FS-TEL-001-'));
});

test('genererReferenceProduit saute les références déjà prises', () => {
  const ref = genererReferenceProduit([
    { reference: 'PRD-001' },
    { reference: 'PRD-003' },
  ]);
  assert.equal(ref, 'PRD-004');
});

test('assurerCodesQrProduits attribue un code QR unique aux produits sans code ou en doublon', () => {
  const normalises = assurerCodesQrProduits([
    produitsMock[0],
    produitsMock[1],
    { ...produitsMock[1], id: 'prod-3', reference: 'CHG-025', codeQr: 'FS-CHG-025' },
  ]);
  assert.equal(normalises[0].codeQr, 'FS-TEL-001');
  assert.equal(normalises[1].codeQr, 'FS-CHG-025');
  assert.ok(normalises[2].codeQr && normalises[2].codeQr !== 'FS-CHG-025');
});

test('trouverProduitParCodeScanne reconnaît QR, code-barres, référence, préfixe et JSON', () => {
  assert.equal(trouverProduitParCodeScanne(produitsMock, 'fs-tel-001\r\n')?.id, 'prod-1');
  assert.equal(trouverProduitParCodeScanne(produitsMock, '880609500101')?.id, 'prod-1');
  assert.equal(trouverProduitParCodeScanne(produitsMock, 'CHG-025')?.id, 'prod-2');
  assert.equal(trouverProduitParCodeScanne(produitsMock, 'FS-CHG-025')?.id, 'prod-2');
  assert.equal(trouverProduitParCodeScanne(produitsMock, 'FLASHSHOP:FS-TEL-001')?.id, 'prod-1');
  assert.equal(
    trouverProduitParCodeScanne(produitsMock, '{"reference":"CHG-025"}')?.id,
    'prod-2'
  );
  assert.equal(trouverProduitParCodeScanne(produitsMock, 'INCONNU-999'), null);
});

test('validerCodeBarreEan détecte les clés de contrôle invalides', () => {
  assert.equal(validerCodeBarreEan('').valide, true);
  assert.equal(validerCodeBarreEan('ABC-123').valide, true);
  assert.equal(validerCodeBarreEan('4006381333931').valide, true);
  const invalide = validerCodeBarreEan('4006381333932');
  assert.equal(invalide.valide, false);
  assert.equal(invalide.format, 'EAN-13');
  assert.equal(invalide.cleAttendue, 1);
  assert.equal(validerCodeBarreEan('96385074').valide, true);
  assert.equal(validerCodeBarreEan('96385075').valide, false);
});

test('trouverVenteParCodeScanne retrouve une facture via QR préfixé ou numéro', () => {
  const ventes = [
    { id: 'vnt-1', numeroFacture: 'FS-2026-0001' },
    { id: 'vnt-2', numeroFacture: 'FS-2026-0002' },
  ];
  assert.equal(genererCodeQrVente('fs-2026-0001'), 'FS-VENTE:FS-2026-0001');
  assert.equal(trouverVenteParCodeScanne(ventes, 'FS-VENTE:FS-2026-0002')?.id, 'vnt-2');
  assert.equal(trouverVenteParCodeScanne(ventes, 'fs-2026-0001')?.id, 'vnt-1');
  assert.equal(trouverVenteParCodeScanne(ventes, 'FS-2026-9999'), null);
});

test('corrigerQwertyVersAzerty restaure les scans QWERTY lus sur un clavier AZERTY', () => {
  assert.equal(corrigerQwertyVersAzerty('FS)TEL)àà&'), 'FS-TEL-001');
  assert.equal(corrigerQwertyVersAzerty('__à-àç(àà&à&'), '880609500101');
  assert.equal(corrigerQwertyVersAzerty('FS)VENTEMFS)éàé-)ààà&'), 'FS-VENTE:FS-2026-0001');
  assert.equal(corrigerQwertyVersAzerty('QWERTY'), 'AZERTY');
});

test('detecterProbableQwertyAzerty repère les codes décalés et ignore les codes valides', () => {
  assert.equal(detecterProbableQwertyAzerty('FS)TEL)àà&'), true);
  assert.equal(detecterProbableQwertyAzerty('__à-àç(àà&à&'), true);
  assert.equal(detecterProbableQwertyAzerty('FS-TEL-001'), false);
  assert.equal(detecterProbableQwertyAzerty('880609500101'), false);
});
