# Archivo de Cancha

Archivo de Cancha es una app web para explorar partidos de fútbol, consultar alineaciones y estadísticas, y saltar directamente a goles y otras jugadas en las grabaciones vinculadas. Está hecha con React, TypeScript y Vite, con un servicio local en Node para sincronizar grabaciones.

- Buscá partidos por competición, temporada, fase, equipo, jugador y otros criterios.
- Consultá la ficha, la línea de tiempo, las alineaciones, el mapa de tiros y los resúmenes cuando la fuente aporta esos datos.
- Abrí las grabaciones en un reproductor independiente con selección de partes y saltos a las jugadas sincronizadas.

## Arranque

Usá Node.js 24 LTS y npm. El catálogo y los resúmenes funcionan sin una clave de API.

```sh
npm ci
npm run dev
```

Abrí la dirección que muestra Vite. Por defecto es `http://127.0.0.1:5173`. El comando ejecuta ESLint antes de iniciar el servidor. Durante el desarrollo, Vite vuelve a verificar ESLint y TypeScript cuando cambian los archivos.

```sh
npm run lint
npm run build
```

## Catálogo y grabaciones

El catálogo incluye **1.065 partidos con eventos de Hudl StatsBomb Open Data**. Hay 866 fichas de La Liga de 2004/05 a 2020/21, 18 de la Liga de Campeones, 147 de ocho Mundiales, 32 de Copa América 2024 y dos Superclásicos. Las cifras corresponden a las fichas disponibles de cada fuente. [StatsBomb Open Data](https://github.com/hudl/open-data)

La ampliación argentina agrega **81.978 fichas de 347 clubes**, con registros de Primera División desde 1891, ascenso, copas nacionales, Libertadores, Sudamericana, Intercontinental y Mundial de Clubes. El archivo compacto vive en `public/data/argentina.json` y se integra con las fichas de StatsBomb al abrir la app. Conserva los marcadores, la fecha y los metadatos que publica cada fuente. [Fútbol Argentino Data, CC BY-SA 4.0](https://github.com/rhinoah/futbol-argentino-data/blob/main/LICENSE-DATOS.md) · [Datina y RSSSF](https://datina.com.ar/catalogo) · [OpenFootball](https://github.com/openfootball/south-america) · [Copa Libertadores histórica](https://github.com/lolookw/Libertadores-1996-2024) · [Copa Intercontinental en RSSSF](https://www.rsssf.org/tablest/toyota.html)

Hay **2.498 fichas argentinas con enlace a Footballia**. De las 1.033 fichas revisadas en el índice de Primera División, **1.031 partidos de 1962 a 2026** tienen grabaciones vinculadas al reproductor. El archivo incluye el orden de **1.292 partes** y **531 referencias publicadas de goles**. Las fichas que vienen solo del índice pueden carecer de marcador y eventos. [Índice de Primera División en Footballia](https://footballia.eu/es/competiciones/primera-division)

Las fichas públicas de Footballia complementan los partidos vinculados con marcadores, sedes, alineaciones, técnicos y minutos de gol según la disponibilidad de cada partido. Los minutos de juego figuran en la ficha y el salto exacto se habilita cuando la marca publicada corresponde a una parte de video ya vinculada. Los eventos detallados y mapas de tiros siguen viniendo de StatsBomb.


Algunos Boca–River vinculados también incluyen tarjetas y cambios por minuto publicados en Superclásico.com.ar. La ficha indica esa fuente y los minutos funcionan como referencias del reloj de juego. [Archivo de superclásicos](https://superclasico.com.ar/partido/)


Las banderas son de [Flagpedia](https://flagpedia.net).

El repositorio guarda fichas, metadatos y enlaces. La reproducción de videos remotos depende de la disponibilidad en el origen. La final **Argentina–Francia 2022** es un ejemplo para probar la navegación entre seis partes. [Ficha de la final en Footballia](https://footballia.eu/matches/argentina-france-world-cup)

El piloto incorpora **30 grabaciones de Footballia** en `public/data/footballia-pilot.json`, con 12 partidos de la Selección y dos grupos de 9 priorizados por Boca y River. Son 48 archivos y 14 partidos de varias partes. Las fichas tienen 75 saltos a marcas públicas de gol en 29 partidos. En los 14 partidos con eventos detallados se pudieron estimar referencias para períodos que tienen marcas compatibles. La selección de parte se verificó en Chrome local y los archivos externos se bloquearon durante esa prueba.

1. Abrí **Ver partido** o seleccioná una jugada con video. Si todavía no hay una grabación asociada, usá **Vincular video**. El reproductor abre en una ventana independiente.
2. En **Grabación y tiempos**, pegá una lista de URLs, un HAR de ese partido o elegí varios archivos locales. Chrome ofrece exportar HAR saneado desde **Network**. Si el sitio usa JW Player, en ese mismo panel está el marcador **Capturar lista JW**. El marcador copia los enlaces e identificadores que el reproductor expone, junto con la ficha.
3. Con una captura que incluya la ficha de Footballia y los identificadores, la app consulta las marcas públicas de goles y cruza nombres, minuto y equipo con el catálogo. Podés repetirlo con **Sincronizar con goles**. Los goles vinculados van a la marca publicada. Para el resto se estiman referencias cuando las marcas de una misma parte y período son compatibles.
4. Para cubrir un período sin marcas o corregir un corte, elegí la parte y registrá cualquier par de **reloj del partido y tiempo de la parte**. Podés usar la posición actual o la jugada seleccionada. Para el segundo tiempo ingresá el reloj que muestra la transmisión, por ejemplo `51:20`. Para la tanda usá el tiempo transcurrido desde su comienzo. **Continúa sin corte** permite calcular saltos que cruzan de una parte a la siguiente cuando se conocen sus duraciones.

Cuando termina una parte, el reproductor pasa a la siguiente. Si guardaste una lista parcial de una grabación del catálogo, el botón **Agregar partes del catálogo** completa la lista y conserva tus referencias. Las URLs y referencias se guardan en el navegador y los archivos locales se guardan en IndexedDB.

### Importación por lote

**Importar videos** acepta un manifiesto JSON con IDs del catálogo y referencias opcionales. `part` empieza en uno y `clock` son segundos desde el inicio del período. Cada entrada puede contener todas las partes del partido en orden. Las listas y referencias existentes se conservan al incorporar partes nuevas.

```json
{
  "matches": [
    {
      "matchId": "3869685",
      "parts": [
        { "url": "https://example.com/final-1.mp4", "mediaId": "50313" },
        { "url": "https://example.com/final-2.mp4", "mediaId": "50314" }
      ],
      "anchors": [{ "part": 2, "period": 2, "clock": 0, "seconds": 120 }]
    }
  ]
}
```

Las URLs y los tiempos del ejemplo ilustran el formato. Los ID reales de los partidos se encuentran en `public/data/matches.json`.

## Resúmenes

La vista **Resumen** calcula sus estadísticas con los partidos del catálogo que coinciden con los filtros activos. Las fichas con alineaciones y eventos permiten sumar estadísticas individuales y comparar equipos. La cobertura de eventos figura debajo de las métricas.

## Código y datos

- `src/components` contiene el buscador, ficha, resumen, canchas y reproductor.
- `src/hooks` gestiona el estado del catálogo y de las fuentes de video.
- `src/services` concentra la lectura del catálogo y la persistencia local de las grabaciones.
- `src/utils` contiene filtros, orden y conversiones de tiempo.
- `public/data/matches.json` contiene las fichas y los eventos precargados. `npm run import:data` lo regenera con acceso a Internet. Con `npm run import:data -- --expand` se incorporan las ediciones adicionales de StatsBomb sin volver a descargar las fichas existentes.
- `npm run import:argentina` actualiza las fichas, resultados y enlaces públicos de clubes argentinos. Pasale `--reuse-replay-index` después de `--` para reutilizar los enlaces guardados y actualizar solo las fuentes de resultados.
- `node scripts/import-footballia-primera.mjs <captura.json>` incorpora la captura de metadatos de Primera División de `scripts/footballia-primera-browser.mjs`. Conserva el orden de los MP4 y los saltos a goles publicados para cada parte. `public/data/footballia-primera.json` registra las fichas revisadas, las vinculadas y las pendientes por temporada.
- `server` contiene el servicio HTTP local para las referencias públicas de las grabaciones. Vite sirve la SPA y el API desde el mismo puerto, tanto en desarrollo como con `npm run preview`.
- `node scripts/import-national-history.mjs` actualiza el historial de selecciones desde su fuente abierta.

Para retomar la revisión de las fichas vinculadas, ejecutá `node scripts/import-footballia-details.mjs`. El importador guarda por tandas y omite las fichas procesadas. Cuando completa la revisión, `node scripts/import-footballia-priority.mjs` incorpora fichas de las cinco competiciones priorizadas, con enlaces a sus páginas públicas y evitando duplicados por ficha o cruce y fecha.

`node scripts/import-superclasico-events.mjs` busca fichas de los Boca–River con grabación vinculada y agrega tarjetas y cambios con minuto y fuente publicados.

## Despliegue privado en Vercel

Importá el repositorio como proyecto de Vercel y dejá la raíz del proyecto en el directorio principal. `vercel.json` configura Vite, `npm run build` y la salida en `dist`. La función Node `api/replay/references.mjs` expone las referencias de video bajo la misma ruta que usa el servidor local.

Para restringir el acceso, elegí **Deployment Protection → All Deployments → Vercel Authentication**. La configuración predeterminada del equipo permite activar esta protección antes de importar el proyecto. [Protección de despliegues](https://vercel.com/docs/deployment-protection)

El despliegue incluye los JSON del catálogo versionados en Git. Subí las tandas nuevas para publicarlas con el próximo despliegue. Las grabaciones que se agregan manualmente quedan en el navegador y se vinculan por separado en cada dominio.
