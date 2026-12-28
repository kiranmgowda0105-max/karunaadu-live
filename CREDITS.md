# Credits

Every library, font, sound and model used in Karunaadu Live.

| Name | Used for | Licence | Link |
|---|---|---|---|
| Spring Boot | Backend server | Apache 2.0 | https://spring.io/projects/spring-boot |
| React | User interface | MIT | https://react.dev |
| Vite | Frontend build tool | MIT | https://vite.dev |
| TypeScript | Frontend language | Apache 2.0 | https://www.typescriptlang.org |
| Oxlint | Code checks | MIT | https://oxc.rs |
| Sarvam AI APIs | Speech and translation | Commercial service | https://docs.sarvam.ai |
| Eclipse Temurin | Java on the live server | GPLv2 with Classpath Exception | https://adoptium.net |
| Render | Hosting | Commercial service | https://render.com |
| OpenStreetMap | Real road shapes, building outlines, parks, water and place names | ODbL 1.0, © OpenStreetMap contributors | https://www.openstreetmap.org/copyright |
| Overpass API | Downloading the map once, before the game is built | AGPL 3.0 | https://overpass-api.de |
| Shapely | Preparing the map files on our computer (not part of the game) | BSD 3-Clause | https://shapely.readthedocs.io |
| Three.js | 3D graphics | MIT | https://threejs.org |
| Noto Sans (through Fontsource) | Letters of nine Indian scripts | SIL Open Font License 1.1 | https://fontsource.org/?q=noto+sans |
| Microsoft Rocketbox | The bodies, clothes and recorded motions of the people, the cow and the dogs | MIT, © 2020 Microsoft | https://github.com/microsoft/Microsoft-Rocketbox |
| Poly Haven | Photos of asphalt, plaster, paving, grass, roof tiles and bark, and the sky (`asphalt_02`, `painted_plaster_wall`, `patterned_paving`, `leafy_grass`, `clay_roof_tiles`, `bark_brown_02`, `kloofendal_48d_partly_cloudy_puresky`) | CC0 (public domain) | https://polyhaven.com |
| Blender 5.3 | Building and checking our city models on our computer (not part of the game) | GPL 3.0. It covers the program, not what is made with it | https://www.blender.org/about/license/ |
| meshoptimizer | Making the statue and the city models lighter on our computer (not part of the game) | MIT | https://github.com/zeux/meshoptimizer |

What we changed: the Rocketbox people were made smaller, given browner skin and darker hair, and turned into web files. The sarees and veshtis they wear are our own work. The full MIT licence text is in `frontend/public/models/LICENSE.txt`.

The bronze statue of Nadaprabhu Kempegowda is our own design. It is built on the Rocketbox model `Male_Adult_15`, which the MIT licence allows. The pose, turban, moustache, clothes, cloak, sword and town plan are made by us in `frontend/tools`. It does not copy any existing statue.

The other seven statues are our own designs too, made with the same tools: Gandhi, Nehru, Basaveshwara and Swami Vivekananda on `Male_Adult_15`, Dr. B.R. Ambedkar on `Male_Adult_03`, Subhash Chandra Bose on `Male_Adult_08`, and Bhuvaneshwari on the body we already used for our saree. Poses, clothes, hats and glasses are made by us.

All 24 buildings, the landmarks (metro station, indoor stadium, lake front, bus station, Majestic's station buildings), the temples, the church and the street furniture are our own models. We wrote scripts for Blender (`tools/blender`) that make them, and the pictures of plaster, brick, stone, concrete, glass, metal, wood and tiles on them. The files are `frontend/public/models/city/*.glb`, `textures/city-surfaces.webp` and `textures/city-dents.webp`. No downloaded models or photos are in them. The landmarks are simple versions and not exact copies of the real buildings.

The seven vehicles (auto, scooter, motorbike, bicycle, car, van and bus) are our own models too, made by our scripts for Blender: `tools/blender/forge.py` and `vehicles.py`. The file is `frontend/public/models/vehicles.glb`. They copy no real brand, and their number plates (KA 00) are invented. The letters on the plates use the font that comes with Blender.

The PG houses, the Rajyotsava truck, the dollu drum, the flagpoles and the flags are our own models as well (`tools/blender/hostels.py` and `culture.py`, files `culture.glb` and `cloths.bin`). The golden Bhuvaneshwari on the truck is our own statue. The yellow and red flag is the flag people use for Karnataka. It is drawn by us, as two plain colours.

Trees, street things, signboards, and all sounds except voices are made by us in code. The Kannada voices are made by Sarvam AI. The road and building shapes come from OpenStreetMap; we joined six areas with shortened roads. Heights, colours, shops and shop names are invented. The map files in `frontend/src/game/map` are available under the ODbL. Signs use the player's own font, or Noto Sans if it has no Kannada letters.
