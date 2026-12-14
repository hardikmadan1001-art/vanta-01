# VANTA — The Digital Garage

An interactive garage for the fictional VANTA R track coupé and the HalvenMotos superbike. The car studio includes paint, wheels, interior, and a downloadable build summary. The superbike gallery features a draggable WebGL paint carousel with a CSS fallback.

## Run locally

```sh
npm ci
npm run dev
```

Open the Local URL printed by Vite. The Garage is the entry point for both studios, and the car configurator also runs as a standalone file at `public/car-configurator.html`.

## Production build

```sh
npm run build
npm run preview
```

The build outputs deployable static files in `dist/`. The application has no backend. Configuration choices are stored locally in the browser.
