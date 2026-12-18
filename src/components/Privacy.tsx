import { tr } from '../lib/i18n';

/** Rappel affiché sous chaque outil : rien ne quitte l'appareil. */
export function Privacy() {
  return (
    <p className="privacy">
      <span className="dot" /> {tr("Tout se fait sur votre appareil : votre fichier n'est envoyé nulle part.", 'Everything happens on your device: your file is never sent anywhere.')}
    </p>
  );
}
