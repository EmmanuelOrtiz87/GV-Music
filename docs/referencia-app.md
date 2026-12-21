<!-- gv-app-reference v1 -->

# GV Music · Referencia de la aplicación

Edición independiente.

Versión declarada en package.json · 0.2.4

[Abrir el manual de la aplicación](../README.md)

## Último ajuste registrado

- Documentación · 2 (`README.md`, `desktop-dark.png`)
- Otros componentes · 1 (`cover.png`)

Árbol de referencia · 3bbe5536383df928

## Temas del manual

- `Ayuda`
- `Ejecutar desde el código`
- `Instalación`
- `Primeros pasos`
- `Recorrido visual`

## Comandos del proyecto

Ejecutalos desde la carpeta de la aplicación con sus dependencias instaladas.

- `npm run build`
- `npm run dev`
- `npm run preview`
- `npm run tauri`
- `npm run tauri:build`
- `npm run tauri:dev`
- `npm run test`
- `npm run typecheck`

## Puntos de entrada

- `index.html`

## Comportamientos cubiertos por pruebas

Son escenarios declarados. El resultado se comprueba al ejecutar las pruebas.

- `4 chunks MTrk presentes`
- `NEGATIVO: 500 → null (sin throw)`
- `NEGATIVO: conexión rechazada (ollama caído) → null sin throw`
- `NEGATIVO: el modelo responde basura → null (no mood inventado)`
- `NEGATIVO: un mood alucinado NO pasa (devuelve null, nunca inventa)`
- `POSITIVO: 200 con respuesta válida → mood correlacionado`
- `PRNG determinista y con rango util`
- `acepta la respuesta JSON limpia del modelo`
- `allows an available track with offline rights`
- `aumentación: mismas alturas que el motivo pero duraciones x2`
- `bateria: patron pop de 13 golpes y ventana en silencio en sparse`
- `bateria: render determinista y normalizado`
- `blocks missing tracks and licenses without offline rights`
- `cada mood lleva su género y el plan declara genreId`
- `cada mood produce un .mid con bytes y tamaño razonable`

Se muestran 15 de 80 entradas.

## Documentos relacionados

- [uso](uso.md)
