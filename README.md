# EPIS · Navidad 3D

Escena 3D interactiva hecha **solo con Three.js**: las instalaciones de la Escuela Profesional de
Ingeniería de Sistemas (EPIS) en ambiente navideño, en horario crepuscular/nocturno.

- **Facultad + interiores**: modelados en Blender y exportados a `public/models/facultad.glb`.
- **Todo lo demás se genera por código** (clases JS): cielo, luna y estrellas, terreno, bosque,
  autos, postes, árboles de Navidad, guirnaldas, nevada, personas y la gran fogata.

## Ejecutar

```powershell
npm install
npm run dev      # http://localhost:5173
npm run build    # versión de producción en /dist
```

## Controles

| Acción | Control |
|---|---|
| Orbitar / zoom | arrastrar / rueda |
| Vistas rápidas | `1`–`7` (fachada, fogata, escalinata, hall, aula magna, aérea…) |
| Caminar en primera persona | `F` · `WASD` · `Shift` correr · ratón para mirar · `Esc` salir |
| Ocultar paneles | `H` |
| Hora del día (☀ día · 🌆 atardecer · 🌙 noche), nieve, bloom, sombras, sonido | panel “Ambiente” |

De día la fogata, los postes, las guirnaldas y los árboles se apagan automáticamente; al anochecer se encienden.

## Estructura

```
index.html
src/
  main.js                 arranque: carga, ensamblado, HUD
  config.js               medidas y disposición del mundo
  core/
    Engine.js             renderer, escena, cámara, bucle y resolución dinámica
    Entity.js             clase base (group + update + dispose)
    AssetLoader.js        carga del .glb y JSON con progreso
    Colliders.js          colisiones: BVH del edificio + círculos (árboles, autos…)
    TextureFactory.js     texturas procedurales (césped, asfalto, luna, partículas…)
  world/
    World.js              ensambla y posiciona todas las entidades
    Atmosphere.js         cielo (shader), sol, luna, estrellas, luces y niebla; mood 0 día → 1 noche
    Terrain.js            suelo, plaza, calle, parqueo, cordillera, pasto
    Heightfield.js        relieve: campus plano + ladera boscosa detrás de la facultad
    Forest.js             pinos, eucaliptos, cipreses, secos, arbustos, helechos, ichu, troncos y rocas (InstancedMesh)
  entities/
    Faculty.js            .glb + materiales PBR + malla de colisión
    InteriorLights.js     "pool": solo las N luces interiores más cercanas se encienden
    Campfire.js           troncos, piedras, luz parpadeante con sombras, partículas
    Person.js / Crowd.js  personas articuladas, poses y animación; ronda alrededor del fuego
    Doors.js              puertas con bisagra: se separan del modelo y giran con la tecla E
    Sign.js               letrero verde “SISTEMAS” frente a la plaza
    Nativity.js           nacimiento (portal, Sagrada Familia, animales, pastores y Reyes Magos)
    Elevator.js           ascensor funcional (puertas, cabina con espejo reflectante, paradas S–4)
    Garland.js            guirnaldas de abeto con lazos rojos y focos; coronas navideñas
    Decorator.js          decora fachada, escalinata y halls (usa rayos contra el modelo)
    Seating.js            troncos-banco, sillas y regalos
    Car.js / Traffic.js   autos procedurales (4 carrocerías); estacionados y circulando
    StreetLamps.js        postes de alumbrado
    ChristmasTree.js      árboles con luces titilantes, esferas y estrella
    StringLights.js       guirnaldas con catenaria (focos instanciados)
    Snow.js               nevada en GPU alrededor de la cámara
  effects/
    FireParticles.js      partículas en GPU (llamas, núcleo, humo, chispas)
    PostFX.js             bloom + viñeta/tono de color/grano + tone mapping
    FireAudio.js          crepitar procedural (Web Audio)
  controls/CameraController.js   órbita, primera persona con colisión, vuelos entre vistas
  ui/Hud.js
tools/export_facultad.py  script de Blender → .glb (solo edificio) + luces.json
public/models/            facultad.glb, luces.json
```

## Re-exportar la facultad desde Blender

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b "<ruta>\Facultad_Ingenieria_Sistemas_3D_v3.blend" --python tools/export_facultad.py
```

El script descarta las colecciones de entorno (calle, vegetación, montaña, cielo, cámaras), exporta
el edificio y guarda la posición de las luces interiores.

## Notas técnicas

- Convención de ejes: Blender (x, y, z) → Three.js (x, z, −y). El frente de la facultad mira a +Z.
- Rendimiento: luces interiores en *pool*, partículas y nieve en GPU, árboles instanciados,
  y resolución dinámica si los fps bajan de 26.


## Puertas
En el modo caminar (F), acércate a una puerta y pulsa **E** para abrirla o cerrarla. La puerta principal de vidrio inicia abierta.

## Ascensor
Acércate a su puerta (pasillo, junto a las escaleras) y pulsa **E** para llamarlo. Dentro de la cabina, **0-4** elige el piso (0 = sótano) y **E** abre/cierra las puertas.

En modo caminar: **Espacio** salta. En la cabina del ascensor los botones (S, 1-4) se pulsan con clic apuntando con la mirilla, o con las teclas 0-4.

## Personas

Las personas de la fogata usan modelos con esqueleto de los ejemplos de Three.js (Mixamo): `Xbot.glb` y `Michelle.glb`
en `public/models/people/`. `src/entities/Humanoid.js` viste al maniquí (abrigo, pantalón, botas, guantes y piel por zonas),
le añade rostro, gorro, bufanda, barba y lentes, lo sienta con rotaciones de huesos o lo anima (idle, agree, SambaDance).
Si los `.glb` no se pueden cargar, `Crowd` vuelve a las personas procedurales de `Person.js`.

## Publicacion en la web
Cada push a main compila y publica el sitio con GitHub Pages (.github/workflows/deploy.yml). Activar una sola vez en el repositorio: Settings > Pages > Source: GitHub Actions.
