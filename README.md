# gabrielmazor.com

Personal site of Gabriel Mazor, co-founder of Wishzz.

Plain static HTML, CSS and a few lines of JavaScript, served by GitHub Pages. No build step for the page itself: edit `index.html` and `css/site.css`, then open `index.html` in a browser.

- `index.html`: the page
- `css/site.css`: all styles
- `js/site.js`: motion (headline reveals, scroll reveals, sun-tracking visual, timeline), nav indicator, copy-email button
- `js/beyond3d.js`: the live 3D Beyond Tower (built file, committed; see below)
- `src/beyond3d/`: its source: `timeline.js` (one clock for sun, sky, camera and blinds), `tower.js`, `city.js`, `scene.js`, `index.js` (player and timeline)
- `assets/`: portrait, Wishzz logo, favicon and share image
- `robots.txt`, `sitemap.xml`, `site.webmanifest`: SEO and install metadata
- `CNAME`: custom domain, keep it

Motion is progressive: without JavaScript, or with reduced motion turned on, everything is visible and static.

## The 3D Beyond Tower

The tower, city and all 8,003 windows are built in code with three.js and rendered live. The illustration underneath stays as the poster and as the fallback when WebGL isn't available. The script loads only when the section is about to scroll into view.

After changing anything in `src/beyond3d/`:

```
npm install      # once
npm run build    # writes js/beyond3d.js, commit it
```

Add `?beyondT=0.5` to the URL to freeze the simulation at a point in the loop (0 to 1).
