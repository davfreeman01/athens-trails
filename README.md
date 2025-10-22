# Athens Birth of Democracy Trail (PWA)

This is a ready-to-deploy offline-capable tour guide built from your KML.

## Features
- Auto-narration on arrival (toggle **Start Tour**)
- Offline caching of app + images after first online load
- Leaflet map with your current position and the current stop
- Distance-to-stop indicator, Next/Prev controls
- iPhone: Add to Home Screen for an app-like experience

## Deploy
1. Upload all files to any static host (GitHub Pages, Netlify, Cloudflare Pages, etc.).
2. Open the site once while online so the service worker can cache assets.
3. In Safari (iPhone): Share → **Add to Home Screen**.

## Usage
- Tap **Start Tour** to enable auto narration (required by iOS audio policy).
- Walk to a stop; when you enter its radius, narration plays and images show.
- Map tiles appear when online. Offline mode still shows your distance and content.


## Multiple Trails
- Trails are listed in **data/trails.json**.
- Each trail points to a JSON file (e.g., **data/athens_birth_of_democracy_trail.json**).
- Use **import.html** to convert a KML to a JSON stops file in your browser. Save it into **data/** and add a new entry to **data/trails.json**.
