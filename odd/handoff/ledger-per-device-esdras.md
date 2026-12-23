# Traspaso para Esdras: el registro (ledger) por dispositivo

**Origen:** `odd/tasks/perf-improvements.md`, S1 (rama `feat/ledger-per-device`).
**Para:** Esdras, que mantiene `02 - Projects/Dromos/03-Tech-Decisions.md` y la habilidad `.agents/skills/dromos-briefing/SKILL.md` en la bóveda.
**Estado:** Dromos no se publica con este cambio hasta que ambos textos estén aplicados en la bóveda. Este archivo no edita la bóveda.

## (a) Enmienda a ADR-015

Texto para añadir a ADR-015 como enmienda con fecha, sin borrar el texto original.

### Enmienda: una nota por mes y por dispositivo

**Contexto.** ADR-015 fijó una nota por mes, `Dromos/Ledger/YYYY-MM.md`, a la que Dromos solo añade filas. En uso real varios dispositivos añadieron las mismas filas a la misma nota del mes con minutos de diferencia. Obsidian Sync combina las ediciones simultáneas de una nota como texto, sin entender la tabla, y el resultado fue un registro dañado: fechas con un dígito de más (`2026-12-099`) y dos filas fundidas en una sola línea. El registro del 17 de diciembre de 2026 tenía 83 líneas ilegibles por esta causa.

**Decisión.** Cada dispositivo escribe solo en su propia nota: `Dromos/Ledger/YYYY-MM.<dispositivo>.md`.

- El nombre del dispositivo se genera una vez, en la primera escritura del registro: `<desktop|phone|tablet>-<4 caracteres base36 en minúscula>`, por ejemplo `phone-k3x9`.
- Se guarda en el almacén local del dispositivo (`localStorage` de la bóveda, clave `dromos:ledger.device`) y nunca en `data.json` ni en una nota, porque Sync comparte ambos y todos los dispositivos tomarían el mismo nombre.
- Dromos lee como una sola tabla todas las notas de la carpeta llamadas `YYYY-MM.md` o `YYYY-MM.<dispositivo>.md`, en este orden: por mes, luego la nota compartida antigua, luego los dispositivos por nombre (comparación por unidades de código). El orden depende solo de los nombres, así que todos los dispositivos unen las mismas filas en el mismo orden y `uniqueRows` conserva la misma primera copia en todos.
- Las notas `YYYY-MM.md` anteriores se siguen leyendo y no se vuelven a escribir.
- Las filas repetidas, dentro de una nota o entre notas, cuentan una vez (`uniqueRows`, sin cambios). Una completación en un dispositivo y su reversión en otro se ven juntas al leer, y el resultado es el mismo que si todas las filas estuvieran en una sola nota.
- El comando **Repair the ledger** (`repair-ledger`) quita, tras confirmar, las líneas ilegibles que solo contienen copias de filas que el registro ya lee. Para cada id de Habitica de la línea, su fragmento (las celdas desde ese id hasta el siguiente id o el final de la línea) debe tener una gemela legible en cualquier nota: una fila con el mismo id, con la fecha de la primera `YYYY-MM-DD` que contiene la línea, cuyos `kind`, `skill` (una celda vacía si no tiene) y `xp` aparecen entre las celdas del fragmento, y cuyo `source` aparece seguido de su `n`. Un fragmento sin celda de `source` no tiene gemela. Antes de borrar, Dromos vuelve a comprobar cada línea dentro de la escritura: si la gemela desapareció entre el plan y la confirmación, la línea se queda. No toca filas legibles, el frontmatter ni el texto. Una línea sin id, o con una fila sin gemela legible (un bono de racha, una reversión o la fila de otra habilidad), se queda para corregirla a mano.

**Alternativas descartadas.**

1. *Un único dispositivo escritor.* Elimina la concurrencia, pero deja sin registro al resto de dispositivos, que además dejarían de reflejar sus propias completaciones cuando no hay red hacia el escritor. Obliga a elegir un dispositivo maestro y rompe el uso en el teléfono.
2. *Un lector tolerante.* Interpretar `2026-12-099` o separar filas fundidas es adivinar: no hay forma de saber qué escribió cada dispositivo, y una conjetura equivocada cambiaría niveles. Además no evita el daño, solo lo disimula y obliga a Esdras y a cualquier otra lectura a repetir la lógica.

**Consecuencias.**

- Dos dispositivos ya no escriben nunca la misma nota, así que Sync no tiene ediciones simultáneas que combinar.
- Cada mes tiene una nota por dispositivo que escribió en él. Cualquier lectura del registro debe unir todas (ver (b)).
- Los niveles no cambian: el orden de lectura es determinista y `uniqueRows` cuenta una vez cada cambio.
- Las versiones anteriores de Dromos leen solo `YYYY-MM.md`: todos los dispositivos deben actualizarse juntos, o una versión antigua no verá lo que escribieron las demás y podría añadirlo otra vez.
- Un dispositivo reinstalado, o con el almacenamiento local borrado, genera un nombre nuevo y escribe en una nota nueva; las anteriores se siguen leyendo.
- El orden dentro de un mismo día entre dispositivos distintos no es el de escritura real (las filas no llevan hora): afecta solo al orden de la crónica dentro de ese día.

## (b) Cambio exacto en `.agents/skills/dromos-briefing/SKILL.md`

Dondequiera que la habilidad lea `Dromos/Ledger/YYYY-MM.md`, debe leer todas las notas `Dromos/Ledger/YYYY-MM.md` y `Dromos/Ledger/YYYY-MM.<dispositivo>.md` del mes como una sola tabla, contando una vez las filas repetidas.

Reemplazo, en cada mención:

> Lee `Dromos/Ledger/YYYY-MM.md` del mes.

por:

> Lee todas las notas del mes que Dromos lee, `Dromos/Ledger/YYYY-MM.md` y cada `Dromos/Ledger/YYYY-MM.<dispositivo>.md`, y trátalas como una sola tabla. Una fila repetida cuenta una vez: dos filas de un mismo cambio de una tarea (mismo `habitica_id`, `source`, `n` y `skill`; en las diarias, también la misma `date`) son el mismo cambio, y se conserva la primera. Una completación en una nota y su reversión en otra se leen juntas.

No leas otros nombres (por ejemplo copias de conflicto con espacios o paréntesis): Dromos tampoco los lee.

Para las lecturas de varios meses, aplica lo mismo mes a mes: nunca asumas que existe una sola nota por mes ni que su nombre acaba en `.md` sin dispositivo.

Esdras es solo lector del registro: no escribe en ninguna de estas notas.
