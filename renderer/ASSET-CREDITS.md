# Earth asset

Solar System Scope, [Earth Day Map and Earth Clouds](https://www.solarsystemscope.com/textures/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The bundled `assets/pleee-earth.jpg` is the original 1024 × 512 composite used by PLEEE (`concert-hall/public/textures/space/earth.jpg`). PLEEE blended the day and cloud maps and thinned clouds near Korea. The portfolio derives a 192 × 96 tone map from that composite to draw the Websites Earth with gold particles. It keeps the Korean meridian orientation and displays the globe with an upright spin axis. The renderer reads the derived tones from WebAssembly.

Original composite SHA-256: `d1aebe1f473b74b6906f3d711fd19f0e80b698a50df005d1c4f761e4a2781400`.

# Video asset

[YOUTUBE LOGO FREE](https://sketchfab.com/3d-models/youtube-logo-free-23a9d7700b0d4205a17cb32b19d57162) by [Bilal Creation Production](https://sketchfab.com/bilalcreation), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The renderer reorients and scales the BODY and PLAY meshes, samples their surfaces as gold particles, and uses the same geometry for depth occlusion. To regenerate the embedded geometry, run `python3 renderer/import-video-model.py /path/to/youtube_logo_free.glb` before rebuilding the renderer.

# Apps asset

[Free App Store 3D Icon](https://iconscout.com/free-3d-icon/free-app-store-3d-icon_8256748) by [3Q World](https://iconscout.com/contributors/3q), listed under the [IconScout Digital License](https://iconscout.com/licenses#iconscout).

The renderer simplifies and centers the original body and three App Store mark meshes for gold particle sampling and depth occlusion. Regenerate the embedded geometry with Blender 5.2 using `blender --background --factory-startup --python-exit-code 1 --python renderer/import-apps-model.py -- /path/to/app-store.obj` before rebuilding.

Original OBJ SHA-256: `64dc60d301ce02f9c4011a8fed9942e0cf61e63718faecf97609fb873351a802`.

# Games asset

[Low Poly Controller](https://poly.pizza/m/fCyA3Ug79X) by [Ginsta](https://poly.pizza/u/Ginsta), licensed under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).

The renderer reorients and scales the controller shell and front controls, then samples their surfaces as gold particles. The bumpers and triggers are omitted. The same geometry provides the depth silhouette. Regenerate it with `blender --background --factory-startup --python-exit-code 1 --python renderer/import-controller-model.py -- /path/to/controller.glb` before rebuilding.

Original GLB SHA-256: `8450972e6caa4af63511d265e267e42bdce782acc1bed8a163f4f14e3f40e330`.

# Music asset (local preview)

[Fender Stratocaster](https://www.behance.net/gallery/50753419/Fender-Stratocaster-FREE-3D-model-download) by [Nemanja Ristic](https://www.behance.net/nemanjaristic), offered as a free download. Public-site usage terms have not been verified.

The input is RockstarSim's local `.local-tools/guitar-assets/behance-stratocaster.glb`, which combines the supplied FBX assembly with the detailed OBJ body. The portfolio preserves the body, neck, pickguard, bridge and visible hardware, simplifies those surfaces, and lays the guitar horizontally for the particle renderer. To reproduce the local preview, run `blender --background --factory-startup --python-exit-code 1 --python renderer/import-guitar-model.py -- /path/to/behance-stratocaster.glb` before rebuilding.

RockstarSim GLB SHA-256: `7eaa0d058dc4a65223626cab47b5115838a313ed5c16af9fe86cc5a520390ff0`.
