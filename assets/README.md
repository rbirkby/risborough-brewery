# Rendering assets

The surface scans and sky panoramas below are adaptations of [Poly Haven assets released under CC0](https://polyhaven.com/license). The setting and lighting are illustrative. All architectural forms come from the Princes Risborough model.

| Source | Contributors | Used for |
| --- | --- | --- |
| [Brick Wall 006](https://polyhaven.com/a/brick_wall_006) | Jan Burghardt | Red masonry and the relief beneath limewash |
| [Brick Wall 09](https://polyhaven.com/a/brick_wall_09) | Rob Tuytel, Matterfield | Brewery walls |
| [Factory Brick](https://polyhaven.com/a/factory_brick) | Rob Tuytel | Warm brickwork |
| [Brick Wall 001](https://polyhaven.com/a/brick_wall_001) | Rob Tuytel, Dimitrios Savva | Chimneys |
| [Clay Roof Tiles](https://polyhaven.com/a/clay_roof_tiles) | Amal Kumar | Clay roofs |
| [Roof Slates 02](https://polyhaven.com/a/roof_slates_02) | Rob Tuytel | Slate roofs |
| [Grass Ground](https://polyhaven.com/a/grass_ground) | Charlotte Baglioni | Manager’s garden lawn |
| [Gravel Road](https://polyhaven.com/a/gravel_road) | Amal Kumar | Square, compacted earth, garden paths and loam |
| [Cobblestone Floor 05](https://polyhaven.com/a/cobblestone_floor_05) | Rob Tuytel | Cobbled yards and raised pavements |
| [Weathered Brown Planks](https://polyhaven.com/a/weathered_brown_planks) | Dimitrios Savva, Rico Cilliers | Oak and dark timber |
| [Grey Plaster 02](https://polyhaven.com/a/grey_plaster_02) | Rob Tuytel | Rendered walls and kerbstone surface detail |
| [Kloofendal 38d Partly Cloudy](https://polyhaven.com/a/kloofendal_38d_partly_cloudy_puresky) | Greg Zaal, Jarod Guest | Morning |
| [Qwantani Sunset](https://polyhaven.com/a/qwantani_sunset_puresky) | Greg Zaal, Jarod Guest | Golden Hour |
| [Belfast Sunset](https://polyhaven.com/a/belfast_sunset_puresky) | Greg Zaal, Dimitrios Savva, Jarod Guest | Gaslight Dusk |

## Rebuild the texture packs

The ready-to-serve files are included here. Regeneration requires Khronos KTX-Software (`toktx` 4.4.2) and OpenImageIO (`oiiotool`) on the executable path. For each original, use the identifier at the end of its source URL as the file prefix.

| Input | Expected file name |
| --- | --- |
| 2K diffuse colour JPEG | `<id>_Diffuse.jpg` |
| 2K OpenGL tangent normal JPEG | `<id>_nor_gl.jpg` |
| 1K roughness JPEG | `<id>_Rough.jpg` |
| 4K Radiance panorama | `<id>_hdri.hdr` |

From the project root, run `tools/prepare-assets.sh /path/to/originals`. The script builds mipmapped KTX2 colour textures in sRGB (ETC1S) and linear detail textures (UASTC). In each detail map, red and green hold the normal’s X and Y components and blue holds roughness. The shader reconstructs positive Z. The HDR panoramas are reduced to 1024 × 512 with peak radiance limited to 36. A separate directional light casts the sun shadows.

## Rebuild the sky visibility volume

After changing the buildings, open [the bake tool](http://127.0.0.1:8000/tools/bake-sky.html) on the local server. It uses the same `buildReconstruction` function as the viewer, excludes animated objects and measures sky visibility from 85 directions. Save the result as `assets/sky-visibility.bin`. Changes to the weather, time of day or camera path do not require another bake.

The file is a gzip stream of 448 × 320 × 48 unsigned bytes in X, Z, Y order, with X varying fastest. Cells are 0.5 m wide. The origin and dimensions are shared in `src/skyVisibility.js`. Serve the file as binary data so the browser can decompress it once. The runtime samples the volume to attenuate indirect light, preserving local gaslight and direct sunlight.
