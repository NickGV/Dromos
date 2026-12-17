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
