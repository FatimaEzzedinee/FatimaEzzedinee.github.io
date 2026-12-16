# Personal website

Source of https://fatimaezzedinee.github.io

Plain HTML, CSS and JavaScript. There is no build step, so GitHub Pages serves it as it is.

## Edit

- Papers: `js/publications.js`
- Everything else on the page: `index.html`
- Photos: the `image` folder, and the "Beyond research" section of `index.html`
- Colours and layout: `css/style.css`

To preview, open `index.html` in a browser.

## Publish changes

```
git add -A
git commit -m "Update website"
git push
```

The site updates after a minute or two. PDF files are ignored on purpose, so that a CV with personal details is not published by accident.

The previous website is kept in the `old-website` branch.
