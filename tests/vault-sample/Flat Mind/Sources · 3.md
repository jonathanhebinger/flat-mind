---
id: "3"
Name: Sources
Fields:
  - { Key: sources_nature, Name: Nature, Type: select, Values: [Livre, Vidéo, Podcast] }
  - { Key: sources_auteurs, Name: Auteurs, Type: relation, Multiple: true, Target: "[[Personnes · 4]]", Inverse: personnes_oeuvres }
Layout:
  Header: [Name, sources_nature, sources_auteurs]
  Footer: [Créé le, Modifié le]
---
Type des sources : livres, vidéos, podcasts.
