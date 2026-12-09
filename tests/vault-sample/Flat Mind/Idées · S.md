---
id: S
Name: Idées
Template: "[[Système/Templates/Idée]]"
Fields:
  - { Key: statut, Name: Statut, Type: select, Values: [À creuser, En cours, Traitée, Abandonnée] }
  - { Key: idees_idees, Name: Idées liées, Type: relation, Multiple: true, Target: "[[Idées · S]]", Inverse: idees_idees }
  - { Key: sources, Name: Source, Type: relation, Multiple: true, Target: "[[Sources · 3]]" }
Layout:
  Header: [Name, statut, idees_idees]
---
