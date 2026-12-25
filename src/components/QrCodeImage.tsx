import { useEffect, useState } from 'react';
import { QrCode } from 'lucide-react';
import { genererImageQrDataUrl } from '../services/impressionQr';

interface QrCodeImageProps {
  valeur: string;
  taille?: number;
  alt?: string;
  className?: string;
}

/**
 * Affiche un code QR généré dynamiquement sur fond blanc pour rester lisible en thème sombre.
 */
export default function QrCodeImage({
  valeur,
  taille = 220,
  alt,
  className = 'h-32 w-32',
}: QrCodeImageProps) {
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    let actif = true;
    const propre = valeur.trim();
    if (!propre) {
      setDataUrl('');
      return;
    }

    void genererImageQrDataUrl(propre, taille)
      .then((url) => {
        if (actif) setDataUrl(url);
      })
      .catch(() => {
        if (actif) setDataUrl('');
      });

    return () => {
      actif = false;
    };
  }, [valeur, taille]);

  if (!dataUrl) {
    return (
      <div
        className={`flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-300 ${className}`}
        aria-label={alt ?? 'Chargement du code QR'}
      >
        <QrCode className="h-1/2 w-1/2" />
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={alt ?? `Code QR ${valeur}`}
      className={`rounded-lg bg-white object-contain p-1 ${className}`}
      draggable={false}
    />
  );
}
