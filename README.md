# Appli agences – Diag Pro Eco

Demande de devis de diagnostics immobiliers pour les agences, et vérification de la validité des diagnostics existants.

- Adresse, et lien à envoyer : https://diagproeco.github.io/agences/ (s'ouvre en ligne).
- Depuis le 12/12/2026 (version 1.35), l'appli ne propose plus de s'installer et le bouton Partager envoie ce lien. Ceux qui l'avaient installée gardent leur icône.
- 14/12/2026 (version 1.36) : le texte envoyé par le bouton Partager et l'aperçu du lien ne disent plus « sans rien installer » : « Votre demande de devis de diagnostics en une minute, en ligne. Devis dans la journée : ».
- L'ancien lien d'installation https://diagproeco.github.io/agences/installer (`installer.html` : cartes, QR code, NFC, SMS déjà envoyés) ouvre directement l'appli en ligne depuis le 13/12/2026 : plus de page « Installez l'appli ».
- Les adresses se complètent grâce au service gratuit de géocodage de l'IGN (Géoplateforme).
- Les demandes partent par mail à diagproeco@gmail.com via un petit relais Google Apps Script.
- Règles des diagnostics : `regles.js` (vérifiées le 22/11/2026, sources en bas du fichier).
