# Geographic surface data

- Natural Earth, public domain: 1:50m country polygons and 1:10m populated places.
- Source: https://github.com/nvkelso/natural-earth-vector
- License: https://github.com/nvkelso/natural-earth-vector/blob/master/LICENSE.md
- The 2048 × 1024 atlas encodes land, continuous coasts, secondary country boundaries, and urban illumination in RGBA channels. Urban lights are a stylized population-weighted reconstruction, not a measured nighttime satellite image or live data.
- Populated-place clusters use fixed-seed variation around real coordinates; no uniformly random land-wide city placement.
- GX SPACE 3.2 adds native 1:10m coastlines and admin-0 land-boundary lines from the same Natural Earth source. Desktop geometry is simplified at 0.018° and mobile at 0.075°, with segments subdivided to at most 0.45°; XYZ positions are packed as float32. Country boundaries follow the dataset's cartographic conventions, including its treatment of disputed territories.
- The urban atlas and all 7,342 populated-place source records are unchanged; stronger cyan emission and a local four-sample halo improve visibility without inventing new cities.