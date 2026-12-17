# Borrador para Esdras: la versión 1 de Dromos (M13)

Preparado el 2026-12-17 desde el repositorio de Dromos, para la sesión de Nick con Esdras. Esdras mantiene el vault; este documento solo propone. El alcance, las fechas y la decisión de publicar la 1.0.0 son de Nick.

## Para qué es la sesión

Definir la versión 1 (M13, "Versión 1") y cargar sus tareas en la campaña de Dromos. Así se pueden enviar a Habitica desde Dromos y la campaña se cierra con la 1.0.0.

## Dónde está Dromos hoy

- **M0 a M11 están completas** en el README del proyecto (`phases`). La última versión publicada es la 0.36.0, del 2026-12-17.
- **M12, "Tu semana y la carta", está en `planning`.** Espera el fin de la veda (2026-12-22), porque pide ADRs y un oficio nuevo de Esdras.
- **Q014 (publicar en la comunidad de Obsidian):** se decidió no hacerlo por ahora, y se reabre después de la 1.0.0.
- **Q015 (vaults sin Habitica):** no entra en la v1.
- **El hub del proyecto (`README.md`) tiene `status: paused`.** Si M13 arranca, conviene volver a `active`.
- **El rendimiento quedó así (versiones 0.33.0 a 0.36.0):**
  - Pedidos a Habitica por apertura: de 11 a 4.
  - Pintura del paisaje en el teléfono: de 17,2 MB a 4,6 MB en memoria.
  - Sincronización: entre 1,2 y 2 s. Hoy la limita lo que tarda Habitica (entre 0,75 y 2 s por pedido), no Dromos.
  - Frames al abrir: el trabajo propio de Dromos mide unos 60 ms en el teléfono. Los frames más largos (de 200 a 470 ms) caen mientras Obsidian todavía arranca. Falta una medición abriendo con Obsidian ya en marcha para cerrar este punto.
- **Ledger por dispositivo:** está hecho y verificado, pero no publicado. Hoy Obsidian Sync rompe líneas del ledger cuando dos dispositivos escriben cerca; hay 83 líneas ilegibles. Para publicarlo hace falta que Esdras actualice el ADR-015 y su skill `dromos-briefing`. El detalle está en `odd/handoff/ledger-per-device-esdras.md`, en este mismo repositorio.

## Criterios propuestos para la 1.0.0

1. **El ledger es seguro entre dispositivos.** El ledger por dispositivo está publicado y **Repair the ledger** se corrió una vez.
2. **Las metas de rendimiento** están cumplidas, o Nick acepta por escrito el piso que queda.
3. **M12** queda explícitamente dentro o fuera de la v1.
4. **Dos semanas sin errores** en BRAT, en el escritorio, el teléfono y la tablet.
5. **La documentación está al día:** el README y `docs/` del plugin, el CHANGELOG y las notas del proyecto en el vault.

En el `CLAUDE.md` del repositorio sigue escrita una propuesta vieja: hacer la 1.0.0 al cerrar M5, después de un mes estable en BRAT. Esa condición ya se cumplió hace tiempo. La decisión sigue siendo de Nick.

## Tareas propuestas para M13

Cada una puede ser una tarea de la campaña (`tasks`, con `phase: m13`) para enviar a Habitica con **Send to Habitica**.

| # | Tarea | Quién |
|---|---|---|
| 1 | Actualizar el ADR-015 y la skill `dromos-briefing` para leer el ledger por dispositivo | Esdras |
| 2 | Publicar el ledger por dispositivo y correr **Repair the ledger** en un dispositivo | Nick y el repositorio |
| 3 | Cerrar las metas de rendimiento: un reporte con Obsidian ya abierto en el teléfono y la tablet, y decidir el piso de los frames | Nick y el repositorio |
| 4 | Decidir si M12 entra en la v1 | Nick |
| 5 | Dos semanas de uso sin errores en BRAT (escritorio, teléfono y tablet), con fecha de inicio y de fin | Nick |
| 6 | Revisar la documentación del plugin y las notas del proyecto | Esdras y el repositorio |
| 7 | Publicar la 1.0.0 | Nick |

## La decisión que cambia la fecha: M12 dentro o fuera

- **Fuera (es lo que recomiendo).**
  - La v1 es lo que ya existe, estable y con el ledger seguro.
  - Fecha posible: el ledger publicado alrededor del 2026-12-20, las dos semanas de estabilidad hasta el 2027-01-03 y la 1.0.0 cerca del 2027-01-05.
  - M12 pasa a ser la primera versión después de la 1.0.0.
- **Dentro.**
  - M12 arranca el 2026-12-22, pide un ADR y un oficio nuevo de Esdras, y lleva unas dos semanas al ritmo habitual.
  - Después vienen las dos semanas de estabilidad, así que la 1.0.0 queda hacia fines de enero de 2027.

En cualquiera de los dos casos, lo de "Después de M5" que sigue abierto (el chat con Esdras dentro de la vista, la integración directa con Kairos) queda fuera de la v1.

## Qué escribe Esdras en el vault

- **En `02-Phases.md`:**
  - la sección `## M13: Versión 1`, con su objetivo, sus tareas y sus criterios de done;
  - la fila de M13 en la tabla del resumen.
- **En el `README.md` del proyecto:**
  - la fase `m13` en `phases`, con `name: Versión 1` y su `status`;
  - las tareas con `phase: m13` en `tasks`, sin `habitica_id`, porque Dromos lo escribe al enviarlas;
  - `status: active`, si la campaña se reabre.
- **La fecha objetivo** para cerrar la campaña.
- **Lo que pide el ledger por dispositivo** (el ADR-015 y `dromos-briefing`), según su propio hand-off.

Después, desde Dromos, Nick envía cada tarea a Habitica con **Send to Habitica**. Así quedan vinculadas y dan XP al completarlas.

---

## Propuesta consolidada con la respuesta de Esdras (2026-12-17)

Esdras contestó el 2026-12-17. Esta sección reemplaza a las anteriores donde las contradice, y espera el OK de Nick antes de escribirse en el vault.

### Lo que se verificó en el repositorio

- `transitionKey` (`src/domain/ledger/foldLedger.ts:73`) usa la fecha solo en las filas que no son to-dos. El ADR-015 tiene una clave vieja.
- El código y los docs de la rama `feat/ledger-per-device` no citan el ADR-015 por número. Un ADR-023 nuevo no rompe nada.
- La regla 3 del Quick Path de `03-Tech-Decisions.md` pide un ADR nuevo para cambiar una decisión.
- `weekly-review` (paso 2) también lee `Dromos/Ledger/`, igual que `dromos-briefing`.
- **Repair the ledger** borra solo las líneas que son copias de filas legibles. Una línea sin id, un fragmento sin `source`, o una fila sin gemela legible (un bono de racha, una reversión, una fila de otra skill) queda para corregir a mano (`docs/frontmatter.md`, sección del ledger).

### M12

Queda fuera de la v1 y pasa a ser la 1.1. Lo que vive en el vault (el ADR y el oficio de la carta) puede avanzar desde el 2026-12-22 sin publicar nada del plugin.

### Criterios de done de la 1.0.0

1. **El ledger es seguro entre dispositivos:**
   - el ledger por dispositivo está publicado;
   - todos los dispositivos se actualizaron el mismo día;
   - **Repair the ledger** se corrió y las líneas que deja se corrigieron a mano;
   - al cerrar la ventana no hay líneas ilegibles nuevas.
2. **Las metas de rendimiento están escritas en `02-Phases.md` con lo medido.** Nick dio la parte de rendimiento por cerrada el 2026-12-17. Lo medido:
   - 4 pedidos a Habitica por apertura;
   - 4,6 MB de pintura en el teléfono;
   - sincronización de 2 s o menos, limitada por Habitica;
   - 64 ms de trabajo propio de Dromos al abrir.
3. **Dos semanas sin errores** en todos los dispositivos:
   - "sin errores" quiere decir ninguna línea ilegible nueva, nada de XP perdido o duplicado y ningún fallo al abrir;
   - durante la ventana solo se publican arreglos, y una versión que cambie el comportamiento reinicia el conteo.
4. **La documentación está al día**, en el vault y en el repositorio.
5. **M13 no trae funciones nuevas.**

**Dispositivos:** dos escritorios Linux (Ubuntu y Omarchy), el teléfono Android y la tablet Android. La tablet aparece en los reportes de rendimiento de Nick; Esdras no la tenía registrada. Cada escritorio cuenta por separado.

### Tareas de M13

| # | Tarea | Quién |
|---|---|---|
| 1 | Escribir el ADR-023 "Ledger por dispositivo", corregir la clave en el ADR-015 y actualizar `dromos-briefing` (la sección "Cómo leer el ledger") y `weekly-review` | Esdras |
| 2 | Publicar el ledger por dispositivo, actualizar todos los dispositivos el mismo día, correr **Repair the ledger** y corregir a mano las líneas que deja | Nick y el repositorio |
| 3 | Dos semanas sin errores, desde el día en que todos los dispositivos tienen el ledger por dispositivo (las dos fechas van en el título) | Nick |
| 4 | Documentación del vault: `02-Phases.md`, el README del proyecto, `04-Game-Design.md` si habla del ledger, y la línea de `Dromos/` en `vault-context.md` | Esdras |
| 5 | Documentación del repositorio: el README, `docs/`, el CHANGELOG y la propuesta vieja de la 1.0.0 en `CLAUDE.md` | El repositorio |
| 6 | Publicar la 1.0.0 | Nick |

La tarea 3 del borrador (cerrar las metas de rendimiento) desaparece, porque Nick ya las cerró. La tarea 4 (decidir M12) también, porque una decisión no es una quest y queda tomada al aprobar M13.

### Cierre de la campaña y estado del hub

- **Al cerrar:** M13 pasa a `completed`, el README vuelve a `paused` y M12 queda en `planning`.
  - No se archiva con `project-lifecycle`: mover `02 - Projects/Dromos/` rompería los enlaces de `dromos-briefing`, `RULES.md` y `vault-context.md`.
- **Mientras dura M13:** el hub pasa a `status: active` con `priority: medium`, para que el briefing no ponga a Dromos antes que Recuperar cerebro.

### Fechas

- **Objetivo:** el domingo 2027-01-10.
- **La 1.0.0 puede salir desde el 2027-01-05,** si la ventana empieza a tiempo y no hay errores.
- Si la ventana arranca después del 2026-12-21, las dos fechas se corren.
