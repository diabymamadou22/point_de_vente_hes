/**
 * Redimensionne et compresse une image produit (max 360px, JPEG 0.72)
 * pour garantir un stockage local rapide et léger dans localStorage + IndexedDB.
 */
export function compresserImageProduit(fichier: File, tailleMax = 360): Promise<string> {
  if (!fichier.type.startsWith('image/')) {
    return Promise.reject(
      new Error('Veuillez sélectionner un fichier image valide (JPG, PNG, WebP).')
    );
  }

  return new Promise((resolve, reject) => {
    const lecteur = new FileReader();
    lecteur.onload = () => {
      const img = new Image();
      img.onload = () => {
        const ratio = Math.min(tailleMax / img.width, tailleMax / img.height, 1);
        const largeur = Math.max(1, Math.round(img.width * ratio));
        const hauteur = Math.max(1, Math.round(img.height * ratio));

        const canvas = document.createElement('canvas');
        canvas.width = largeur;
        canvas.height = hauteur;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Traitement image indisponible sur ce navigateur.'));
          return;
        }

        // Fond blanc pour éviter les fonds noirs lors de la conversion de PNG transparents en JPEG
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, largeur, hauteur);
        ctx.drawImage(img, 0, 0, largeur, hauteur);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('Impossible de lire ce fichier image.'));
      img.src = String(lecteur.result);
    };
    lecteur.onerror = () => reject(new Error('Lecture du fichier impossible.'));
    lecteur.readAsDataURL(fichier);
  });
}
