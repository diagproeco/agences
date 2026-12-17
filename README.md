# Appli agences – Diag Pro Eco

Demande de devis de diagnostics immobiliers pour les agences, et vérification de la validité des diagnostics existants.

- Adresse, et lien à envoyer : https://diagproeco.github.io/agences/ (s'ouvre en ligne).
- Depuis le 12/12/2026 (version 1.35), l'appli ne propose plus de s'installer et le bouton Partager envoie ce lien. Ceux qui l'avaient installée gardent leur icône.
- 14/12/2026 (version 1.37) : le texte envoyé par le bouton Partager reprend les mots du SMS d'appel manqué : « Pour un devis de diagnostics dans la journée, demande en ligne en 1 minute : » suivi du lien. Aperçu du lien : « Pour un devis dans la journée, demande en ligne en 1 minute. »
- 17/12/2026 (version 1.40) : le bouton Partager n'apparaît que sur les appareils activés par 5 touches rapides sur le logo en haut à gauche, sans code (avant, il fallait taper 1437). Le lien perso `?equipe=CODE` marche toujours, et `?equipe=non` retire le bouton. Dans le formulaire du site diagproeco.fr, il reste caché. (La version 1.39 du même matin, bouton pour tout le monde, est abandonnée.)
- L'ancien lien d'installation https://diagproeco.github.io/agences/installer (`installer.html` : cartes, QR code, NFC, SMS déjà envoyés) ouvre directement l'appli en ligne depuis le 13/12/2026 : plus de page « Installez l'appli ».
- Les adresses se complètent grâce au service gratuit de géocodage de l'IGN (Géoplateforme).
- Les demandes partent par mail à diagproeco@gmail.com via un petit relais Google Apps Script.
- Règles des diagnostics : `regles.js` (vérifiées le 22/11/2026, sources en bas du fichier).
