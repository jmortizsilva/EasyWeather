# Compilar esta app en el Mac

Medido el 2026-10-09, el primer día que se compiló iOS en local. **No es una guía teórica: todo lo
que hay aquí se ejecutó, y lo que no funcionó está marcado como tal.** Lo general de iOS está en el
`CLAUDE.md` de la carpeta padre.

**Lo que no viene con `git clone`**, y sin lo cual no se compila ni se despliega:

- `google-services.json` en la raíz (Firebase, para las notificaciones de Android). En EAS va como
  variable de tipo fichero, `GOOGLE_SERVICES_JSON`.
- `.env.local` con `EXPO_PUBLIC_APP_KEY`, la clave de la app ante el servidor. En EAS está en el
  entorno `production`.
- El token de EAS (`EXPO_TOKEN`, en `~/.zshrc`) o una sesión con `npx eas-cli login`.
- El alias `vps` de `~/.ssh/config` y su clave privada, para desplegar el servidor.

## Estado en una línea

| Destino | Estado |
|---|---|
| **Simulador** | Compila, se instala y arranca. Es el camino bueno. |
| **iPhone de verdad** | Compila, se instala y arranca desde el 2026-10-10, con el plugin de escenas. Antes se abortaba (`signal 5`): ver §6. |

Para el ciclo corto: `herramientas/compilar-simulador.sh`, que hace de una vez todo lo de §3 y §4.

## 1. El Mac se usa por SSH, y eso decide casi todo

No hay sesión gráfica. Ni Xcode, ni ventanas, ni AppleScript. De ahí salen tres cosas que no se
adivinan:

- **El `login` de EAS por navegador no funciona entre máquinas.** Levanta un servidor en
  `localhost` del Mac y espera ahí la aprobación; si el navegador está en otro ordenador, va a
  buscar ese puerto en el ordenador equivocado. La salida es un **token**: se crea en
  `expo.dev/settings/access-tokens` y se deja en `~/.zshrc` como `EXPO_TOKEN`. Ya está puesto;
  `npx eas-cli whoami` contesta `jmortizsilva (authenticated using EXPO_TOKEN)`.
- **`npx expo run:ios` termina con un error de `osascript`** («tell app "System Events"…»): es Expo
  intentando traer al frente la ventana del Simulador. El error es decorativo —la app ya está
  compilada, instalada y abierta— pero **se lleva por delante el proceso, y con él Metro**. La
  forma que no toca AppleScript: `npx expo start --dev-client` en un terminal y
  `xcrun simctl launch … --initialUrl` en otro (ver §5).
- **`codesign` no puede usar el llavero.** Es todo el §2.

Y dos cosas de `zsh` que cuestan una hora si no se saben: **una variable no se parte en palabras**
(`xcodebuild $ARGS` le llega como un único argumento gigante y contesta con su manual de uso; hay
que escribir `${=ARGS}`), y **una variable vacía desaparece de la línea** en vez de pasar una cadena
vacía, así que `--device $VACIA $ID` hace que `--device` se coma el `$ID` y la queja que sale habla
del argumento que falta, no del que sobra.

## 2. Firmar sin pantalla: el llavero y el perfil

Dos problemas distintos que dan errores que no se parecen a su causa.

### Las credenciales no están en el llavero de login

```bash
security find-identity -v -p codesigning   # 2 identidades
security find-identity -v -p codesigning ~/Library/Keychains/login.keychain-db   # 0
```

Las dos viven en **`guardalo-firma.keychain-db`**, un llavero aparte creado para el otro proyecto de
este Mac, con su propia contraseña en `~/.appstoreconnect/llavero-firma.txt`. Mientras esté
bloqueado, `codesign` contesta:

```
EasyWeather.app/Frameworks/ExpoFileSystem.framework: errSecInternalComponent
```

Que no suena a permisos y es exactamente eso. Se arregla con dos órdenes, y **hay que repetir la
primera antes de cada compilación firmada porque el llavero se vuelve a bloquear solo**:

```bash
CLAVE=$(cat ~/.appstoreconnect/llavero-firma.txt)
LLAVERO=~/Library/Keychains/guardalo-firma.keychain-db
security unlock-keychain -p "$CLAVE" $LLAVERO
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$CLAVE" $LLAVERO
```

La segunda autoriza a las herramientas de línea de órdenes a usar la clave privada sin pedir
permiso por una ventana que no existe. Se queda puesta y no hace falta repetirla.

**Para probar si la firma funciona no hace falta compilar la app**, que son minutos. Esto tarda un
segundo y da el mismo error:

```bash
cp /bin/ls /tmp/prueba-firma
codesign -f -s <huella-de-la-identidad> /tmp/prueba-firma
```

### Xcode no tiene ninguna cuenta, y el perfil comodín no admite push

Con firma automática y sin cuenta, Xcode falla así:

```
❌ No Accounts: Add a new account in Accounts settings.
❌ Provisioning Profile "iOS Team Provisioning Profile: *" does not support the Push Notifications capability.
❌ Entitlements file defines the value "aps-environment" which is not registered for profile "iOS Team Provisioning Profile: *"
```

Los tres son el mismo: sin cuenta tira del **comodín** de equipo, y un comodín no puede llevar push.
El `aps-environment` lo mete `expo-notifications` al generar los nativos, así que no es opcional.

La salida **no** es añadir la cuenta a mano en Xcode: es `-allowProvisioningUpdates` con una clave de
la API de App Store Connect, que crea el identificador y el perfil con push él solo. Las claves
están en `~/.appstoreconnect/private_keys/`, y el identificador de clave, el Issuer ID y el Team ID
**no se escriben aquí porque este repositorio es público**: están en el documento del otro proyecto
de este mismo Mac, que explica además de dónde salió cada uno y cómo se importó el intermedio **G3**
de Apple (sin él, `find-identity` dice «0 valid identities found»):

```
~/Desarrollo/guardar-enlaces/app-ios-nativa/docs/FIRMA-SIN-PANTALLA.md
```

Ese documento es lo mejor que hay en este Mac sobre el tema y **se recorrió entero antes de
encontrarlo**: mirarlo primero. Es candidato a `comun/`, que es repositorio de Agus, así que se
propone antes de tocar.

Lo que a esta app sí le funcionó: `-allowProvisioningUpdates` creó el perfil con push para
`com.jmortizsilva.tiempo.dev` sin intervención. El punto 5 de aquel documento («Authentication
failed» con una clave buena) **no nos afecta**: le pasa desde que tiene una extensión y un App
Group, y esta app no tiene ninguna de las dos cosas.

## 3. La trampa del identificador, que ya costó un disgusto en septiembre

`app.config.js` pone el identificador de pruebas (`…tiempo.dev`) **solo si existe `APP_VARIANT`**, y
esa variable la define `eas.json` en sus perfiles. Fuera de EAS no la pone nadie. En iOS, mismo
identificador = misma app: **instalar una build con el identificador de producción borra del iPhone
la de la App Store y la sustituye.** Pasó con las dos `preview` del 1 de septiembre.

Y hay una trampa dentro de la trampa, medida el 2026-10-09: **`prebuild` no rehace un `ios/` que ya
existe.** Se ejecutó `APP_VARIANT=development npx expo run:ios --device` con la variable bien
puesta, y la app salió con el identificador de **producción**, porque la carpeta nativa venía de una
prueba anterior hecha sin ella y `run:ios` se la encontró y tiró adelante. En su salida no aparecen
ni «Creating native directory» ni «Installing CocoaPods»: **esa ausencia es la señal**.

```bash
APP_VARIANT=development npx expo prebuild -p ios --clean
grep -m2 PRODUCT_BUNDLE_IDENTIFIER ios/*.xcodeproj/project.pbxproj
```

Y **antes de instalar en el iPhone, se comprueba en la app ya compilada**, no en la configuración:

```bash
plutil -p <ruta>/EasyWeatherDev.app/Info.plist | grep -i "ifier\|DisplayName"
```

Tiene que decir `com.jmortizsilva.tiempo.dev` y `EasyWeather Dev`. Si dice otra cosa, no se instala.

## 4. Con `APP_VARIANT`, el proyecto de Xcode cambia de nombre

`prebuild` bautiza el proyecto con el nombre de la app, y con la variante el nombre es «EasyWeather
Dev». Así que **no hay `EasyWeather.xcworkspace`**: hay `EasyWeatherDev.xcworkspace`, el *scheme* es
`EasyWeatherDev`, la app compilada es `EasyWeatherDev.app` y la carpeta de DerivedData es otra.
Costó un `xcodebuild: error: 'ios/EasyWeather.xcworkspace' does not exist`. No se escribe a mano:

```bash
W=$(ls -d ios/*.xcworkspace)
S=$(basename $W .xcworkspace)
```

Mejor aún, `-derivedDataPath .build-simulador`, que deja la app compilada en una ruta predecible
dentro del proyecto en vez de en un directorio con una cadena aleatoria.

## 5. El ciclo corto

```bash
herramientas/compilar-simulador.sh     # compila, comprueba el identificador e instala
npx expo start --dev-client            # en un terminal, y se deja
```

Y para abrir la app apuntando a ese Metro, desde otro terminal (sin pulsar `i`, que llama al
AppleScript del §1):

```bash
xcrun simctl launch --terminate-running-process booted com.jmortizsilva.tiempo.dev --initialUrl "http://localhost:8081"
```

En el simulador vale `localhost`: comparte la red del Mac.

**Y esto es lo que de verdad valía la pena del Mac**, porque es lo que anuló dos tandas de la
revisión del 6 de octubre: las condiciones de accesibilidad se ponen desde el terminal y se pueden
comprobar, en vez de pedirlas a mano y no saber si han llegado.

```bash
xcrun simctl ui booted content_size accessibility-extra-extra-extra-large
xcrun simctl ui booted appearance dark
```

Con **guion bajo**: `content-size` no existe y `simctl` contesta con su ayuda, sin error que se
vea entre tanta salida. Así se perdió una tanda entera de capturas el 2026-10-10, todas a escala 1.
Por eso, después de cambiarlo, se mira la escala con el servicio `entorno` del puente.

Dos cosas más del simulador sin pantalla, del mismo día:

- **`simctl openurl` saca un diálogo «¿Abrir en EasyWeather Dev?»** que no se puede pulsar desde
  la terminal, y se queda encima de la app hasta reiniciar el simulador. Para abrir la app apuntando
  a Metro sin diálogo: `xcrun simctl launch booted com.jmortizsilva.tiempo.dev --initialUrl
  "http://localhost:8081"` (lo lee `EXDevLauncherController.m`, `initialUrlFromProcessInfo`).
- **El menú de bienvenida del cliente de desarrollo** tapa media pantalla en el primer arranque.
  Se da por visto con
  `xcrun simctl spawn booted defaults write com.jmortizsilva.tiempo.dev EXDevMenuIsOnboardingFinished -bool YES`.


Ver [REVISAR-ACCESIBILIDAD.md](REVISAR-ACCESIBILIDAD.md) para el resto del procedimiento con el
puente.

## 6. Lo que queda sin resolver

- **La app se aborta al arrancar en el iPhone, y es iOS 27 exigiendo escenas.** Se instala bien
  (`xcrun devicectl device install app`), arranca y muere con `App terminated due to signal 5`.

  **La causa, encontrada el 2026-10-10 en el informe de fallo del propio teléfono**: el hilo que
  cae está en `_UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption`, dentro de UIKit.
  Apple avisó en 2025 de que, en la versión siguiente a iOS 26, una app compilada con el SDK nuevo
  que no adopte el ciclo de vida por escenas (`UIScene`) **no arranca**. Eso es justo esto: SDK
  `iphoneos27.0` en el Mac e iOS 27.0.1 en el teléfono. Encaja con todo lo demás:

  - **El simulador no se cae** porque sus runtimes son de iOS 18.2, donde la comprobación no existe.
  - **Las builds de EAS sí arrancan** (la de la Store, la development `7f254415` del 6 de octubre)
    porque la imagen de EAS del SDK 57 todavía compila con el SDK de iOS 26. **El día que EAS pase a
    Xcode 27, o que Apple exija ese SDK para enviar, la app de la Store se caerá igual.**
  - **El Modo de desarrollador no era**: está activado (`Developer Mode Status: Enabled`).

  Cómo se sacó el informe, sin interfaz gráfica:

  ```bash
  xcrun devicectl device info files --device <udid> --domain-type systemCrashLogs | grep EasyWeather
  xcrun devicectl device copy from --device <udid> --domain-type systemCrashLogs \
    --source Retired/EasyWeatherDev-<fecha>.ips --destination <carpeta>/
  ```

  El `.ips` es una línea de JSON de cabecera y luego otro JSON; la pila está en
  `threads[faultingThread].frames`, con el nombre de la librería en `usedImages`.

  **Arreglado el mismo día.** Expo lo trae desde **`expo` 57.0.27**, con la clase
  `ExpoAppSceneDelegate`, cuyo comentario dice literalmente que la exige iOS 27. Pero **no se
  conecta sola**: ni la plantilla nativa del SDK 57 ni los config plugins de 57.0.x la usan. Lo
  conecta `plugins/ciclo-de-vida-por-escenas.js`: declara la escena en el `Info.plist` y quita del
  `AppDelegate` la creación de la ventana y el arranque de React Native. Si el `AppDelegate` no es
  el esperado, el plugin para la compilación en vez de dejarlo a medias.

  Comprobado en el iPhone con iOS 27.0.1: arranca, carga el código de Metro y la captura por el
  puente enseña la pantalla Hoy con datos. **Y en la nube también**: la build development de EAS
  `cd8be13a` (commit `c53d27d`) lleva la escena en su `Info.plist` y arranca igual en el iPhone. Su
  `Info.plist` dice además con qué compila EAS el SDK 57 a esa fecha: `DTXcode` 2660 y
  `iphoneos26.5`. Para saber si ha cambiado, se mira ahí, en el `.ipa` descargado. **Cuando Expo lo conecte de serie** (mirar en cada
  subida de SDK), el plugin lanzará al no encontrar lo que busca: es la señal para quitarlo.

  **Subir `expo` costó una trampa de npm**: `npx expo install --fix` instala los paquetes en dos
  tandas, y `jest-expo` 57.0.4 ya instalado ataba el preset de pruebas a la 0.86.2 mientras
  `react-native` 0.86.3 pedía la 0.86.3. Ni borrar `node_modules` lo resolvía, porque el
  `package-lock.json` volvía a dictar lo mismo. Se arregló borrando del lockfile las entradas de
  `node_modules/jest-expo` y `node_modules/@react-native/jest-preset` y reinstalando.

- **Abrir la app de desarrollo contra Metro sin tocar el simulador**: `simctl openurl` con el
  enlace `…://expo-development-client/?url=…` saca un diálogo «¿Abrir en EasyWeather Dev?» que
  aquí no se puede pulsar, y se queda ahí aunque se repita la orden. El lanzador de Expo lee la
  dirección de los argumentos de arranque (`initialUrlFromProcessInfo` en
  `EXDevLauncherController.m`), así que no hace falta el enlace:
  ```bash
  xcrun simctl launch <UDID> com.jmortizsilva.tiempo.dev --initialUrl http://localhost:8081
  ```

- **El simulador es un iPhone 17 con iOS 27** (UDID `ECE0E6A0-0A3B-4CFA-9F03-9EA2D014631A`). Los
  runtimes de iOS 18.2 de antes ya no están. Usar siempre el UDID y no `booted`: con dos simuladores
  arrancados, `booted` manda las órdenes al que no es.

## 7. El widget (desde el 2026-10-21, rama `widget`)

La extensión vive en `targets/widget/` y la añade `@bacons/apple-targets` en cada `prebuild`. El
diseño y las fases, en [PROPUESTA-WIDGET.md](PROPUESTA-WIDGET.md). Tres cosas que costaron:

- **`pod install` se queda colgado descargando de Maven** el núcleo precompilado de React Native y
  luego Hermes, en un `curl` sin tiempo límite que no acaba nunca (atascado en 3-5 MB de 99, o a
  1,6 KB/s). El mismo fichero, pedido a mano, baja en cinco segundos. La diferencia es que el guion
  se identifica como `react-native-<versión>`. Como `prebuild --clean` borra `ios/` y con él la
  descarga, pasa en cada prebuild limpio. El arreglo: los guiones no descargan lo que ya está en su
  sitio (`rncore.rb` y `hermes-utils.rb`, «already exists in Pods. Skipping download»), así que se
  hace el prebuild sin pods, se reponen los cuatro ficheros y se instala:
  ```bash
  APP_VARIANT=development npx expo prebuild -p ios --clean --no-install
  # ios/Pods/ReactNativeCore-artifacts/reactnative-core-<rn>-{debug,release}.tar.gz
  # ios/Pods/hermes-engine-artifacts/hermes-ios-<hermes>-{debug,release}.tar.gz
  cd ios && pod install
  ```
  Las URL son las que enseña el `curl` colgado (`ps -eo command | grep curl`), sin el `-A`.
- **El npm del Mac no es el de EAS.** El Mac va con Node 26 y npm 11; EAS, con Node 22 y npm 10.
  Un `package-lock.json` escrito con npm 11 puede no valerle a npm 10: la build 23 cayó en `npm ci`
  con «Missing: typescript@5.9.3 from lock file», una dependencia opcional que npm 11 deja fuera.
  Antes de una build en la nube, después de instalar algo, se regenera y se prueba con el de EAS
  (la versión sale al principio del registro de cualquier build):
  ```bash
  npx -y npm@10.9.8 install --package-lock-only
  D=$(mktemp -d); cp package.json package-lock.json "$D"; (cd "$D" && npx -y npm@10.9.8 ci --include=dev --ignore-scripts)
  ```
- **El widget salió sin App Group** aunque el plugin dice copiar el de la app. Se declara a mano en
  `targets/widget/expo-target.config.js`. Se comprueba en `ios/.targets/widget/generated.entitlements`.
- **No se puede poner el widget en la pantalla de inicio desde aquí**: `simctl` no sabe añadir
  widgets y sin sesión gráfica no hay forma de tocar el simulador (`osascript` con System Events se
  queda colgado esperando un permiso). Para verlo, `herramientas/captura-widget.sh <UDID>` dibuja
  las mismas vistas en PNG, en los dos tamaños, claro y oscuro, letra normal y al máximo, e imprime
  lo que leería VoiceOver. Necesita que la app se haya abierto una vez para dejar los datos.

## 8. Después de publicar una versión, TestFlight ya no la acepta

Cuando Apple aprueba una versión para la Store, **cierra ese número también para TestFlight**. La
build 27 (beta, del 2026-11-11) se compiló con la 1.2.0 ya publicada, y Apple la rechazó al subirla
con ITMS-90186 («The train version '1.2.0' is closed») e ITMS-90062. EAS no avisa: la build termina
bien y el rechazo llega después, por correo.

Así que **la primera build después de una versión publicada sube `version` en `app.json`**, sea para
la Store o solo para los probadores. Con `runtimeVersion` fijo a mano no cambia nada más: las
actualizaciones por aire siguen llegando igual a la build nueva y a la de la Store.

## Datos del Mac, para no volver a averiguarlos

| Qué | Valor |
|---|---|
| Xcode | 27.0 (27A266a), SDK `iphoneos27.0` |
| Proyecto | `~/Desarrollo/desarrollo-ios-rn/Tiempo/easyweather` |
| Sesión de EAS | `EXPO_TOKEN` en `~/.zshrc` |
| Llavero de firma | `guardalo-firma.keychain-db`, contraseña en `~/.appstoreconnect/llavero-firma.txt` |
| Claves de la API | `~/.appstoreconnect/private_keys/` |
| iPhone | aparece en `xcrun devicectl list devices`, emparejado y accesible por red |
| Acceso al VPS | alias `vps` en `~/.ssh/config`, clave `~/.ssh/vps` |

## El emulador de Android y adb (2026-12-18)

Para las capturas de Google Play hay un emulador creado, `capturas` (Pixel 7, Android 15 con Google
Play), en `~/Library/Android/sdk`. Se arranca sin ventana con
`~/Library/Android/sdk/emulator/emulator -avd capturas -no-window -no-audio`.

**El `adb` 37.0.1 del SDK se cae en macOS 27** nada más arrancar el servidor: `usb_osx.cpp: Unable to
create an interface plug-in` y un `abort` (código 134). Lo que se ve es `daemon not running` en cada
orden y el emulador siempre `offline`. `ADB_LIBUSB=1` no lo arregla. **El de platform-tools 35.0.2
sí funciona**: se descarga de `dl.google.com/android/repository/platform-tools_r35.0.2-darwin.zip` a
una carpeta temporal y se arranca con `adb nodaemon server` en segundo plano. Si una versión nueva
de platform-tools lo arregla, esta nota sobra.

Google Play no admite capturas cuyo lado largo pase del doble del corto. Las del Pixel 7 miden
1080×2400 y se recortan a 1080×2160 quitando la barra de estado y la raya de gestos.

## Compilar Android en el Mac, sin gastar compilaciones de EAS (2026-12-19)

`eas build --local` hace en el Mac la misma compilación que EAS en la nube y no cuenta para el
límite del plan gratuito. Sigue tirando de la cuenta de Expo para la clave de firma, el versionCode
y las variables del entorno `production` (la `EXPO_PUBLIC_APP_KEY` la carga sola: lo dice al
empezar). Probado con el perfil `produccion-apk`: salió el APK con versionCode 3, firmado con el
mismo certificado que las compilaciones de la nube, con la clave de la app dentro del bundle y con
los recursos de Firebase.

```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home
export ANDROID_HOME=$HOME/Library/Android/sdk
export PATH=$JAVA_HOME/bin:$PATH
export GOOGLE_SERVICES_JSON=$PWD/google-services.json
npx eas-cli build --local --platform android --profile production --output /tmp/easyweather.aab
```

- **Java**: el JDK 17 de Homebrew (`brew install openjdk@17`). Es *keg-only*: no se enlaza solo y
  por eso va el `JAVA_HOME`. No hace falta Android Studio.
- **`GOOGLE_SERVICES_JSON` es obligatorio.** La compilación local trabaja sobre una copia de lo que
  hay en git, y `google-services.json` está en `.gitignore`, así que sin la variable falla el
  prebuild con «Cannot copy google-services.json». En la nube llega por la variable de tipo fichero
  de EAS, que la compilación local no descarga.
- Tarda unos cinco minutos; Gradle, menos de tres.
- `expo doctor` avisa de versiones de parche atrasadas (expo 57.0.27 frente a 57.0.34, y otros
  paquetes `expo-*`). No para la compilación.
