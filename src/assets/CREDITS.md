# Geographic surface data

- Natural Earth, public domain: 1:50m country polygons and 1:10m populated places.
- Source: https://github.com/nvkelso/natural-earth-vector
- License: https://github.com/nvkelso/natural-earth-vector/blob/master/LICENSE.md
- The 2048 × 1024 atlas encodes land, continuous coasts and secondary country boundaries. Its legacy urban-illumination alpha channel is retained in the source atlas but is no longer rendered.
- GX SPACE 3.3 renders all 7,342 populated-place records as individual GPU points at their source coordinates. Log-scaled `pop_max` controls point size and brightness, with megacities receiving a minimum importance weight. No random displacement or clustered cloud sprites are used.
- GX SPACE 3.2 added native 1:10m coastlines and admin-0 land-boundary lines from the same Natural Earth source. Desktop geometry is simplified at 0.018° and mobile at 0.075°, with segments subdivided to at most 0.45°; XYZ positions are packed as float32. Country boundaries follow the dataset's cartographic conventions, including its treatment of disputed territories.
- Geographic connections are decorative visualizations, not live network traffic. Shanghai, New York and Madrid endpoints use the exact populated-place geometry coordinates from the source dataset.
