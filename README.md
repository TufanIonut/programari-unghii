# Programări unghii

Proiect personal: interfața unei aplicații de programări pentru un salon de unghii, cu calendar cu orele libere, cont de clientă,
programările mele și panoul proprietarei (program de lucru, zile libere, programările zilei).

**Demo:** https://tufanionut.github.io/programari-unghii/

> Versiunea de pe GitHub Pages e un **demo fără server**: zilele, programările și conturile sunt simulate
> în browser și rămân doar pe dispozitivul tău (butonul „Resetează” le șterge). Pe pagina de login,
> „Intră ca admin (demo)” deschide panoul proprietarei.

## Tehnologii

React 19 + TypeScript + Vite, React Router. Paleta: fundal `#FFF9FB`, roz `#FFDCE6`, accent `#B0566F` (60-30-10). Fonturi: Cormorant Garamond și DM Sans.

## Rulare

```bash
npm install
npm run dev -- --mode pages  # pornește demo-ul local, cu date simulate
npm run build:pages          # construiește versiunea pentru GitHub Pages, în dist/
```

Încă nu există un server: rutele API sunt simulate în `src/demo/mockServer.ts`.

Publicarea pe Pages se face automat la fiecare push pe `main` (`.github/workflows/deploy-pages.yml`).
