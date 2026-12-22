# Lion Brewery & Market Square, Princes Risborough, c. 1905

Explore the reconstruction on foot, orbit the town or select **Grand Tour** for a continuous 96.5-second circuit. The route descends into Market Square, passes through the Lion Arch and brewery yard, visits the stables across Back Lane, then returns to the aerial view.

## Run locally

Serve this directory over HTTP. No build step is needed.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [Market Square](http://127.0.0.1:8000/) or [the Grand Tour in golden light](http://127.0.0.1:8000/?view=grandtour&atmo=golden&weather=wet). The viewer uses WebGL 2, ES modules and an import map for Three.js r188. Three.js and the Basis texture decoder load from jsDelivr. All photographs, material maps and baked lighting are served from `assets/`.

## Explore

- Use **Morning**, **Golden Hour** or **Gaslight Dusk** to change the light. **After Rain** starts on. Switch it off for dry gravel and cobbles.
- Choose a graphics profile in the toolbar. On a phone or in a compact window, open **More** for graphics, weather, gates, directory and postcard controls. Open **Views** for the tour.
- Drag to look around. Walk with **W A S D** or the arrow keys and hold **Shift** to walk briskly. Touch screens have a joystick. Moving or dragging during the tour gives you manual control.
- **1–9** recall the street views and **0** selects the aerial view. **E** moves the Lion gates, **I** toggles building directory popovers, **P** toggles the postcard filter and **U** hides or shows the controls.

### Graphics

| Profile | Material maps¹ | Sun shadows | Drawing budget | Additional effects | Morning assets² |
| --- | --- | --- | --- | --- | --- |
| Mobile | 512 / 512 | 1024 | 0.95 MP | Direct rendering | 5.8 MB |
| Standard | 1024 / 512 | 2048 | 1.6 MP | Direct rendering | 7.4 MB |
| Photographic | Up to 2048 / 1024 | 4096 | 2.3 MP | Half-resolution lighting pass | 12.8 MB |
| Cinematic | 2048 / 1024 | 4096 | 5.3 MP | Full-resolution lighting pass with more samples | 21.6 MB |

¹ Colour / packed normal and roughness resolution in pixels. Photographic prioritises surfaces near the viewer. The drawing budget is a ceiling, subject to the display’s pixel ratio.

² Approximate decimal MB for textures, the morning sky and sky visibility, excluding scripts and fonts. Each additional sky loads on first selection.

Touch devices default to Mobile. Desktop defaults to Photographic, or Standard when the browser reports reduced data use or at most 4 GB of device memory. Selecting a profile preserves the current camera, lighting and tour.

After two seconds without interaction, the viewer redraws at about 5 fps to save power without changing graphics quality. Interaction restores full speed immediately. The Grand Tour and transitions stay at full speed.

Every profile uses scanned materials, terrain-relative weathering, cached shadows, a sky panorama, environment lighting, baked sky visibility and ACES tone mapping. Wet ground changes colour and roughness in every profile.

Photographic and Cinematic add screen-space ambient occlusion, wet reflections, sunlit haze, highlight diffusion, a colour grade and camera motion blur during the tour. Reduced-motion preferences disable motion blur. Screen-space reflections fade at the edge of the view. For smoother movement on slower devices, choose Standard.

If floating-point render targets are unavailable, the viewer renders directly and retains the visible sky without prefiltered environment reflections. Missing optional assets fall back to procedural surfaces, a generated sky or lighting without the visibility bake. Devices with a 3D texture limit below 448 pixels skip the bake.

### Share a view

Add query parameters to the viewer URL, for example [a dry morning at the Maltings](http://127.0.0.1:8000/?view=malthouse&weather=dry) or [the tour at dusk with the controls hidden](http://127.0.0.1:8000/?view=grandtour&atmo=dusk&hud=0).

| Parameter | Values |
| --- | --- |
| `view` | `postcard`, `postcard-west`, `postcard-south`, `postcard-harris`, `postcard-highst`, `lionarch`, `breweryyard`, `stables`, `malthouse`, `aerial`, `grandtour` |
| `atmo` | `morning`, `golden`, `dusk` |
| `weather` | `wet`, `dry` |
| `quality` | `mobile`, `standard`, `photographic`, `cinematic` |
| Other switches | `hud=0`, `info=0`, `sepia=1`, `gates=0` |

The tour controls the gates automatically. The viewer also exposes `window.__lionBrewery` for scripted viewpoints.

## Model and lighting

The architectural layout and terrain come from the reconstruction in `src/`. The lighting, surface finishes, window illumination, background planting, tank fittings and trough details are visual interpretations. The panoramas supply daylight and reflections. They depict other locations.

See [asset credits and regeneration](assets/README.md) for sources and the optional rebuild tools. Keep `index.html`, `style.css`, `src/` and `assets/` together when hosting the viewer. The MP4 exports are independent of the interactive tour.
