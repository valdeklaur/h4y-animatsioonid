# Sofa Animator

A browser tool for animating a soft, springy sofa and exporting the clip. Nothing to install and no server needed.

- **Modes:** bounce, drag, magnet
- **Export:** MP4, transparent PNG sequence, animated model for Blender
- **Repeatable:** the same settings give the same motion. Use **Settings…** to copy or paste them.

## Publish with GitHub Pages

1. Create a public repository, for example `sofa-animator`.
2. Choose **Add file > Upload files**, drag in everything from this folder and commit.
3. Open **Settings > Pages**, choose **Deploy from a branch**, then `main` and `/ (root)`, and save.
4. After a minute or two the tool is at `https://<username>.github.io/sofa-animator/`.

To add it to an existing Pages site, upload the whole folder there as `sofa-animator`.

## Use

Chrome or Edge is recommended, because MP4 export needs the browser's H.264 encoder.
In drag and magnet modes, press **Record take** before exporting.

## Files

- `index.html`: the complete tool in one file, including the 3D model. It also opens from disk with a double-click.
- `src/`: the readable source. It runs when served over http, as on GitHub Pages at `/src/`. Changes here do not alter `index.html`.
  - `sim.js`: soft-body simulation
  - `stage.js`: 3D scene and rendering
  - `exporter.js`: MP4, PNG and Blender export
  - `app.js`: interface
  - `model.js`: sofa model
- `THIRD-PARTY-LICENSES.txt`: licences for three.js, mp4-muxer and fflate
