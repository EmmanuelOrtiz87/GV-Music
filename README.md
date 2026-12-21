# GV Music

![GentleVanguard · GV Music · Tu biblioteca local, tus listas, radio y compositor](cover.png)

Armá una lista para una sesión de trabajo, escuchá radio o probá una idea en el compositor. GV Music
reúne esas tareas en un reproductor que podés usar con tu propia colección. Para empezar alcanza con
un archivo de audio.

[**Descargar GV Music**](https://github.com/EmmanuelOrtiz87/GV-Music/releases/latest) ·
[Instalación](#instalación) · [Primeros pasos](#primeros-pasos) ·
[Recorrido visual](#recorrido-visual) · [Ayuda](#ayuda)

Creá una lista para encontrar tus canciones cuando ya no estén en la cola de reproducción.

**[Pasar de una cola temporal a una lista](docs/uso.md)**

## Instalación

Abrí la versión publicada con una cuenta que tenga acceso al repositorio. En **Assets** elegí el
archivo de tu plataforma. Para usar la aplicación no necesitás clonar el código.

| Plataforma            | Cómo empezar                                                                                                                                        |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Windows x64           | Ejecutá el archivo `.exe` y seguí el asistente. Buscá **Gentle Music** en Inicio. Necesitás Microsoft Edge WebView2.                                |
| Android 8 o posterior | Abrí el APK de prueba y autorizá la instalación solo para la fuente de confianza que uses. Elegí las pistas con el selector de archivos de Android. |

## Primeros pasos

1. Entrá en **Biblioteca** y elegí **Añadir música**. Seleccioná dos canciones propias o con
   licencia.
2. Reproducí la primera. Agregá la segunda a la cola para escucharla a continuación.
3. Si querés recuperar esa selección mañana, creá una lista, poné un nombre y agregá las pistas.
4. Para explorar otras fuentes, abrí la radio o el catálogo de un proveedor. Estas opciones
   necesitan Internet y algunas requieren una clave propia.

## Recorrido visual

![Vista de escritorio de GV Music con biblioteca local, listas y compositor](docs/screenshots/desktop-dark.png)

## Ayuda

- **Una canción dejó de sonar.** Comprobá que el archivo siga en su ubicación y que tengas permiso
  de lectura. Si lo moviste, volvé a agregarlo.
- **La aplicación abre en blanco en Windows.** Comprobá que Microsoft Edge WebView2 Runtime esté
  instalado y actualizado.
- **Vas a cambiar de equipo.** Conservá los audios originales y exportá las listas. Guardá por
  separado una copia de la biblioteca y de los perfiles antes de actualizar. Una lista no contiene
  los archivos de audio.
- **Las bibliotecas difieren.** Windows usa SQLite. El APK usa WebView y no comparte la base de
  escritorio ni el servicio local para proveedores. Guardá las claves fuera del repositorio.

### Verificar la descarga

En PowerShell, desde la carpeta de descargas, reemplazá el nombre del archivo por el que bajaste.

```powershell
Get-FileHash .\GV-Music-0.2.4-Windows-x64.exe -Algorithm SHA256
```

Compará todos los caracteres con `SHA256-instaladores-Music.txt` de esa misma versión. Si difieren,
detené la instalación. El instalador de Windows actual no tiene firma Authenticode. La suma permite
comprobar el archivo, pero no identifica al editor ante Windows.

## Ejecutar desde el código

Con Node.js 24 LTS, desde la raíz del proyecto, ejecutá estos comandos.

```sh
npm ci
npm run release:check
npm run dev
```

Abrí [el reproductor local](http://127.0.0.1:1420). Para detenerlo, pulsá Ctrl+C. Para compilar el
escritorio, instalá los [requisitos de Tauri 2](https://v2.tauri.app/start/prerequisites/) y ejecutá
`npm run tauri:build`.

### Pruebas nativas

Desde `src-tauri`, ejecutá `cargo test --locked` con la cadena de compilación de tu plataforma. En
Windows x64 con MinGW-w64 (GCC y windres en PATH) podés seleccionar GNU sin cambiar tu configuración
predeterminada.

```sh
rustup toolchain install stable-x86_64-pc-windows-gnu
cargo +stable-x86_64-pc-windows-gnu test --locked --target x86_64-pc-windows-gnu
cargo +stable-x86_64-pc-windows-gnu build --locked --target x86_64-pc-windows-gnu
```

Las pruebas crean una biblioteca temporal y comprueban el servicio local sin usar cuentas de
proveedores. La compilación también verifica que el ejecutable de escritorio enlace con Tauri.
