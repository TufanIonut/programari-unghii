# Programări unghii — frontend

Aplicație web pentru programări la un salon de unghii: calendar cu orele libere, cont de clientă,
programările mele și panoul proprietarei (program de lucru, zile libere, programările zilei).

**Demo:** https://tufanionut.github.io/programari-unghii/

> Versiunea de pe GitHub Pages e un **demo fără server**: zilele, programările și conturile sunt simulate
> în browser și rămân doar pe dispozitivul tău (butonul „Resetează” le șterge). Pe pagina de login,
> „Intră ca admin (demo)” deschide panoul proprietarei.

## Tehnologii

React 19 + TypeScript + Vite, React Router. Paleta: fundal `#FFF9FB`, `#FFE5EC`, `#FFC2D1`, `#FFB3C6`, `#FF8FAB`, `#FB6F92`, vișiniu `#6B1535`. Fonturi: Cormorant Garamond și DM Sans.

## Rulare

```bash
npm install
npm run dev          # cu backend-ul .NET pornit pe http://localhost:5228 (proxy pe /api)
npm run build:pages  # versiunea demo pentru GitHub Pages (date simulate, în dist/)
```

Publicarea pe Pages se face automat la fiecare push pe `main` (`.github/workflows/deploy-pages.yml`).
