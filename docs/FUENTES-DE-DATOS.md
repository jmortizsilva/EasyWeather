# Fuentes de datos de EasyWeather

Qué dato viene de dónde, cuál está **medido** y cuál está **previsto**, y por qué unos se piden
desde el móvil y otros pasan por el servidor propio.

El principio que ordena todo esto: **cada dato tiene que poder contestar solo a cuánto vale, de
dónde viene, si es medido o previsto, a qué hora corresponde y para qué sitio.** Nunca se presenta
un modelo como una medición, ni una regla del usuario como un aviso oficial, ni un dato viejo como
uno actual.

Aquí solo está lo que **ya funciona**. Lo que se quiere y todavía no existe —el widget, avisar de
que empieza a llover— está en [PENDIENTE.md](PENDIENTE.md).

## Quién da qué

| Dato | Fuente | Naturaleza | Cómo se pide |
|---|---|---|---|
| Previsión diaria y horaria | Open-Meteo | Previsión | Directo desde el móvil |
| Temperatura, cielo y **sensación térmica** "de ahora" | Open-Meteo | **Previsión** para la hora en curso | Directo desde el móvil |
| Altitud del terreno (`elevation`) | Open-Meteo | Dato fijo | Viene dentro de la previsión |
| Búsqueda de lugares, mundo | Open-Meteo (geocoding) | — | Directo desde el móvil |
| **Búsqueda de lugares, España** | **INE** (nombres) y **Wikidata** (coordenadas) | — | **Dentro de la app, sin red** |
| Nombre de "mi ubicación" | iOS (`expo-location`) | — | En el propio teléfono |
| Salida y puesta de la luna, fase | Cálculo local (`suncalc`) | Cálculo | En el propio teléfono |
| **Temperatura, humedad, viento y lluvia medidos** | **AEMET** | **Observación** | Por el servidor propio |
| **Avisos de fenómenos adversos** | **AEMET** | **Aviso oficial** | Por el servidor propio |

## Por qué Open-Meteo va directo y AEMET no

**Open-Meteo directo**: no necesita clave, y así la previsión **no depende de que el VPS esté
levantado**. Si el servidor propio se cae, la app sigue dando el tiempo; sólo desaparece la
medición, que es un extra.

**AEMET por el servidor** (`api.jmortiz.es`), por dos motivos:

1. Su clave no puede viajar en el bundle. Este repositorio es público, y una clave incrustada en un
   `.ipa` es extraíble.
2. AEMET **limita por minuto**. Una sola descarga en el servidor (unos 3 MB con las ~850 estaciones)
   sirve a todos los dispositivos; pedirla desde cada móvil sería insostenible.

Configuración de la clave: en el `.env` del repo `servidor-notificaciones`, variable
`AEMET_API_KEY`. Ver su `README.md`.

## La búsqueda: Open-Meteo no conoce toda España

**Lo que destapó esto**: una amiga no encontraba su pueblo, **Badia del Vallès** (Barcelona, 13.000
habitantes). No era un fallo de la app: el geocodificador de Open-Meteo devuelve la **lista vacía**
para ese nombre, escrito como sea, y tampoco aparece buscando `Badia` con `count=100` —cien
resultados, todos italianos—. Barberà del Vallès, a **1,2 km**, sí está.

**No es un caso aislado, y por eso no se arregló como un caso aislado.** Medido el **2026-09-26**
sobre una muestra aleatoria de 250 municipios, comprobando que el resultado cayera a menos de 15 km
del municipio de verdad y reintentando los fallos con *todas* las etiquetas y alias de Wikidata:

- **12 municipios con código INE no salen con ninguno de sus nombres**: un **4,8%** (±3 puntos por el
  tamaño de la muestra), del orden de **400 municipios**. Entre ellos Pozuelo de Calatrava,
  Villagonzalo Pedernales, Lahiguera, Zigoitia, Trucios-Turtzioz y Castellví de la Marca. No son
  aldeas de doce vecinos.
- Otros 19 solo salían con un nombre distinto del que se escribiría.

Y hay un segundo problema con la misma raíz: **cuando sí están, muchos llegan con el exónimo viejo**,
y la app lo pintaba tal cual. Open-Meteo llama «San Quirico de Tarrasa» a Sant Quirze del Vallès,
«Begas» a Begues, «Rentería» a Errenteria y «Carbia» a Villa de Cruces, que se llama así desde 1975.
Para quien vive allí eso hace quedar casi tan mal como no salir.

### Qué se hizo: los 8.132 municipios van dentro de la app

Los busca `utils/municipios.ts` en el propio teléfono, **antes** de mirar lo que conteste Open-Meteo,
y el fichero de datos lo genera `herramientas/generar-municipios.mjs`.

**Cada fuente da lo que es suyo**, y el reparto no es casual:

| Qué | De dónde | Por qué esa y no otra |
|---|---|---|
| Qué municipios hay y **cómo se llaman** | **INE**, lista fechada a 1 de enero de 2026 | Es la autoridad legal sobre las dos cosas. El campo de nombre oficial de Wikidata (P1448) está a medias y se equivoca: para Santiago de Compostela dice solo «Santiago» |
| **Coordenadas** | **Wikidata** (CC0) | El INE no las publica en esa lista. Cotejadas contra las de Open-Meteo para las 52 capitales de provincia: **mediana 0,52 km**, máxima 2,29 km |
| **Nombres alternativos** | **Wikidata** (etiquetas en es/ca/eu/gl/an/ast) | No se enseñan nunca. Sirven para encontrar el pueblo escribiéndolo como se decía antes, y para reconocer la ficha de Open-Meteo del mismo sitio |
| Provincia y comunidad | **INE** | Ver más abajo: los de Open-Meteo están descuidados |

**Va dentro de la app y no en el servidor propio**, al revés que AEMET. El motivo es el mismo que
hace que la previsión se pida directa: para esos 400 pueblos **esta lista es la única vía**, así que
tenían que poder encontrarse sin red y sin depender de que el VPS esté levantado. Si Open-Meteo no
contesta, los municipios españoles siguen apareciendo.

**Manda el nombre oficial.** Cuando un resultado de Open-Meteo es el mismo pueblo que uno nuestro, se
descarta el suyo y se enseña el del INE. Para decidir que son el mismo se exige **nombre y cercanía a
la vez**: mismo nombre (o alternativo) a menos de **15 km**, o un nombre que sea el principio del otro
—Open-Meteo acorta: «Sant Cugat» por Sant Cugat del Vallès— a menos de **8 km**. Con la distancia
sola se perderían pueblos de verdad: Badia del Vallès y Barberà del Vallès son dos municipios
distintos a 1,2 km, y ese es justamente el caso que había que no romper.

**Las provincias también son del INE, no de Open-Meteo**, que ahí escribe «Província de Lérida»
(mitad catalán, mitad castellano), «Provincia de Gerona» y «Bizkaia» al lado de «Provincia de
Guipúzcoa». Copiar sus cadenas habría dejado las listas uniformes al precio de importar la misma
enfermedad que esto viene a curar. Como consecuencia, una fila nuestra y una suya pueden describir la
misma provincia con palabras distintas; cada una es correcta según su fuente y la nuestra es la
oficial.

### Las trampas del fichero del INE

Las dos se descubrieron mirando los datos, no leyendo la documentación:

1. **Escribe los nombres al revés** para poder ordenarlos alfabéticamente: «Roda, La», «Alfàs del
   Pi, l'», «Coruña, A». Hay que darles la vuelta, y son **611 municipios**. Pero el intercambio solo
   se hace cuando detrás de la coma hay un **artículo de una lista cerrada**, porque **tres municipios
   llevan coma de verdad** —«Castell d'Aro, Platja d'Aro i s'Agaró», «Cruïlles, Monells i Sant
   Sadurní de l'Heura», «Saus, Camallera i Llampaies»— y una regla general los dejaría
   irreconocibles. Las mayúsculas se dejan como las escribe el INE, que no es coherente consigo
   mismo: pone «Alfàs del Pi, l'» en minúscula y «Hospitalet de Llobregat, L'» en mayúscula.
2. **Su página de códigos de provincia va en ISO-8859-15**, como los ficheros de AEMET.

Y una de Wikidata: algún censo está escrito con el punto de los miles tomado por decimal (Torrox
venía con «22.523» habitantes). Se redondea, porque ese número solo sirve para deshacer empates al
ordenar.

### Cómo se busca, y cómo se escribe lo que se busca

Se normaliza lo escrito y el nombre: sin tildes, en minúsculas. Vale **empezar por cualquier
palabra** del nombre y no solo por la primera, porque medio país se llama «algo de algo» y nadie
escribe «Villanueva de» para buscar Villanueva de la Cañada. A igual encaje van delante los más
poblados.

El apóstrofo y el punto volado **no** se tratan igual, y la diferencia se nota al buscar: el apóstrofo
separa palabras («l'Alfàs del Pi») y se convierte en espacio, porque borrándolo quedaba «lalfas del
pi» y entonces quien escribía «alfas del pi» no encontraba su pueblo. El punto volado está *dentro*
de una palabra —es la ela geminada catalana— y se borra, para que «Compostel·la» se encuentre
escribiendo «compostella».

Las tildes se quitan con una **tabla explícita**, no con `String.prototype.normalize('NFD')`: quien
ejecuta esto de verdad es Hermes, lo que soporte de Unicode **no se ha podido comprobar**, y un test
verde en Jest no diría nada porque Jest corre en Node.

### Lo que cuesta y lo que no arregla

- **Pesa unos 620 KB en el paquete** (Hermes guarda en UTF-16 un texto con acentos) y unos **130 KB**
  al viajar comprimido. Llega **por aire** con `eas update`: ni build ni revisión de Apple.
- **Interpretar las 8.132 líneas tarda 43 ms en Node**, una sola vez por sesión y en la primera
  búsqueda, dentro de la espera de la red. **En Hermes no se ha medido**: hace falta el teléfono.
- **Solo cubre España.** Fuera de España sigue mandando Open-Meteo, con sus agujeros.
- **Un pueblo guardado antes puede guardarse dos veces.** Los lugares se recuerdan por su
  identificador, y el nuestro (`ine:08020`) no es el de Open-Meteo, así que quien ya tuviera «Begas»
  guardado puede añadir «Begues» y ver las dos filas. Se sabe y se acepta: juntarlos obligaría a
  emparejar por cercanía lo ya guardado.

### Volver a generar la lista

```bash
node herramientas/generar-municipios.mjs     # baja INE + Wikidata y reescribe src/data/municipios.ts
```

Se hace cuando el INE publique lista nueva (cambia un puñado de municipios por década) y **se
commitea el `.ts` que sale**: la app no descarga nada. Hay un test que fija el número de municipios
en **8.132**; si baja, el fichero se truncó, y si cambia de verdad se actualiza a mano, que es la
única forma de que el cambio se note.

## La tarjeta de arriba, en detalle

```
PREVISTO PARA ESTA HORA          <- Open-Meteo. Es modelo, y el rótulo lo dice.
        28º
   Cielo despejado
 Sensación térmica 26,4º         <- También previsión: por eso va ARRIBA de la línea.
------------------------------
Medido: 28,5º a las 13:00        <- AEMET. Con hora, porque no es "ahora".
Estación Madrid-Retiro, a 2,3 km
```

Antes ese bloque se titulaba **"Ahora"**, y era falso: el número siempre ha sido una previsión de
Open-Meteo para la hora en curso, no algo que nadie hubiera medido.

**La sensación térmica está en el lado previsto a propósito.** AEMET no la publica, y calcularla a
partir de su medición para colocarla bajo el rótulo "Medido" sería presentar una cuenta nuestra como
si fuera una medición, que es justo lo que esta app no hace.

## La estación de AEMET la puede elegir el usuario

Por defecto la elige el servidor: la más cercana que esté a menos de 25 km, con menos de 300 m de
desnivel y con un parte de menos de 3 horas. **Y no siempre acierta.** En un país con montañas, la
estación más cercana puede estar en otro valle o en otra vertiente, y quien vive allí lo sabe mejor
que la fórmula. Lo pidió un usuario, y desde el 2026-09-28 se puede cambiar.

**Se entra tocando la línea «Medido»**, en la tarjeta de arriba. Va ahí y no en unos ajustes porque
es donde surge la duda: se lee «Estación tal, a 12 km» y se piensa «pero si yo tengo una al lado».
Y como ese bloque ya era **un solo elemento accesible**, volverlo tocable no añade ninguna parada
nueva a VoiceOver.

La lista sale de `GET /apps/easyweather/estaciones` y enseña, de cada una, distancia, desnivel con
signo, hora de su último dato y **por qué la app no la cogería sola**. Las descartadas se enseñan
igual: esconderlas convertiría la elección en una apuesta a ciegas, y hay casos legítimos para
preferir una de 30 km. Solo se ocultan las que no están midiendo temperatura, que no podrían
contestar.

**La asimetría es el corazón de esto.** Con estación elegida, el servidor **no** aplica los filtros
de distancia ni de desnivel —el usuario los ha anulado a propósito—, pero **sí** el de frescura,
porque un número de hace cinco horas no es «ahora» lo elija quien lo elija.

**Y si la elegida calla, se dice cuál calla**: «Madrid Retiro no publica desde las 09:00», con tres
motivos distintos (parte viejo, emite sin termómetro, o ya no está en la red). Nunca se cae en la
automática en silencio: poner el nombre de una estación encima del dato de otra sería mentir sobre
quién midió, que es lo único que esta app no se permite con una medición.

**Y si no hay ninguna medición, tampoco te quedas sin salida**: en España sale una línea «Sin
medición cerca · elegir estación» que abre la misma lista, porque puede haber una estación más
lejana que a ti te valga aunque la app no la coja sola. **Fuera de España esa línea no se pinta**:
allí no hay red de AEMET, y sería una parada de VoiceOver que no lleva a ninguna parte para todo el
que nunca va a tener estación.

**También en «Mi ubicación», y ahí con una regla más.** Ese lugar te sigue, así que una estación
clavada podría acabar enseñando la de tu pueblo estando a 350 km — que es exactamente el fallo que
reportó una probadora en septiembre viniendo de Valencia. Por eso la elección **se queda dormida**
cuando te alejas más de 25 km del punto donde la hiciste: mientras tanto manda la automática, y al
volver tu estación vuelve sola.

No se borra, se suspende. Borrarla castigaría por haber viajado, y quien elige la estación de su
pueblo la quiere para siempre, no hasta el primer fin de semana fuera. Los 25 km son los mismos que
el servidor admite como máximo para que una estación represente un punto: más allá, ni la app la
habría cogido sola.

La primera versión no lo ofrecía en «Mi ubicación» y obligaba a guardar el lugar. Lo cambió Jose al
probarlo, con razón: quien no se mueve de su pueblo no tiene por qué guardar nada para esto.

Lo que queda por hacer —que la elección llegue también a los avisos del servidor— está en
[PENDIENTE.md](PENDIENTE.md).

## Avisos oficiales de AEMET

Son la **tercera naturaleza** de dato que maneja la app, junto a lo previsto y lo medido, y la que
no se puede confundir con nada: un aviso lo emite AEMET para toda una zona y dice que hay riesgo.

**No son los avisos de la pestaña Avisos.** Aquello son reglas del usuario ("avísame si pasa de
35º") aplicadas a su sitio. Nunca se presentan juntos, nunca comparten nombre, y el título de la
notificación de AEMET empieza por "AEMET:" justo para eso. La propia pantalla de detalle lo dice por
escrito, porque los dos llegan por la misma vía —una notificación— y sin decirlo se confundirían.

### Dónde se ven

Un **anuncio arriba del todo** de la pantalla del lugar, antes que la temperatura, que al pulsarlo
abre el detalle completo. Va arriba porque un aviso rojo por lluvias no puede quedar por debajo del
número grande ni a tres deslizamientos de VoiceOver; y solo resume, porque con cinco avisos habría
que oírlos todos antes de llegar al tiempo, que es a lo que se entra normalmente.

**Si no hay avisos no se pinta nada.** Ni un "no hay avisos activos": sería una parada más de
VoiceOver todos los días para decir que no pasa nada, y además no sería del todo cierto (que la app
no enseñe nada puede significar que el servidor no ha contestado).

El nivel va **escrito con letras** en el título, no solo en el color: "Aviso naranja por lluvias".
El color es de la escala oficial Meteoalerta, pero no informa de nada que no esté también en el
texto.

### Cuándo llega una notificación

Van **apagadas de fábrica** y se encienden en la pestaña Avisos, eligiendo **desde qué nivel**:
amarillo y superiores, naranja y rojo, o solo rojo. Se elige porque el amarillo es muy frecuente
—en un lote cualquiera de AEMET hay decenas— y encenderlo por defecto habría enseñado a la gente a
ignorar las notificaciones de esta app, incluidas las rojas. Por defecto viene marcado el naranja,
que es el primer nivel que AEMET describe como riesgo importante.

Vigila el **servidor**, no el móvil: tienen que llegar con la app cerrada, y quien tiene la clave de
AEMET es el servidor. El móvil solo sube su preferencia (`avisosOficiales`) en la misma
sincronización que el umbral y los resúmenes; apagarla borra del servidor tanto la preferencia como
la memoria de lo ya enviado.

**Solo se notifica lo que cambia.** AEMET reemite el mismo aviso varias veces al día y cada emisión
trae un identificador nuevo, así que fiarse de él habría repetido la notificación sin que hubiera
pasado nada. La clave que se recuerda es **zona + fenómeno + nivel + hora de inicio**: subir de
amarillo a naranja avisa otra vez, alargar el aviso una hora no. El servidor **envía primero y
apunta después**, porque para un aviso de riesgo repetirse molesta y perderse es lo que no puede
pasar. La memoria se olvida a los siete días.

### De qué fenómenos, y qué significa apagar uno

Aparte del nivel se elige el **tipo**: en *Avisos oficiales → Qué fenómenos* hay un interruptor por
cada uno, todos encendidos de fábrica. Quien vive en Madrid no necesita que le suene el teléfono por
fenómenos costeros.

**Apagar un fenómeno calla la notificación, no el aviso.** Si AEMET emite un aviso naranja por
lluvias y las lluvias están apagadas, el teléfono no suena, pero el aviso sigue apareciendo en la
pantalla del lugar y en el anuncio de arriba. Ocultarlo sería mentir sobre lo que está pasando ahí
fuera. Por eso el filtro se aplica solo en el empuje del servidor, nunca en la ruta que alimenta la
pantalla.

Los interruptores están en **positivo** ("avisarme de esto") aunque por dentro se guarde la lista de
los apagados: un conmutador que hay que apagar para que ocurra algo se lee al revés de como suena. Y
se guarda en negativo por una razón concreta: **lo que nadie toca sigue avisando**. Con una lista de
"avísame de estos", bastaría no haber marcado un fenómeno —uno en el que no se pensó— para perderse
un aviso rojo.

**La lista no está escrita en la app.** La sirve el servidor y crece sola: al escribirla se consultó
un lote real y traía `RI, Rissagas`, que no habría estado en ninguna lista inventada. El servidor
apunta cada fenómeno que ve en un lote de AEMET y lo suma a una base de habituales, para que en
agosto se puedan apagar las nevadas aunque no haya ninguna. Lo que no esté en la lista **siempre
avisa**. Si el servidor no responde y no hay copia guardada en el teléfono, la pantalla lo dice con
palabras en vez de enseñar una lista vacía.

### Cómo está organizada la pestaña Avisos

Son **dos niveles**: un índice con las tres cosas —aviso de temperatura, avisos de resumen y avisos
oficiales— y una pantalla para cada una. Cada fila del índice lleva su estado escrito debajo
(*"Encendido · máx 32°, mín 5°"*), para no tener que entrar solo a mirarlo.

Antes era una sola pantalla con las tres seguidas, y con VoiceOver llegar a los avisos oficiales
eran muchos deslizamientos por delante de cosas que no buscabas. Es lo que recomienda la guía de
accesibilidad para contenido jerárquico, y lo que hacen las apps de Apple.

Todo lo que se abre desde ahí es **una sola hoja modal**, y lo que va un nivel más hondo (el editor
de un resumen, la lista de fenómenos) es una **capa dentro** de esa hoja, no otra hoja: iOS no
presenta dos a la vez desde el mismo sitio, descarta la segunda en silencio y la pantalla se queda
muerta hasta cerrar la app.

### Por qué el texto viene ya escrito del servidor

Al revés que la previsión, que la app calcula sola. La diferencia es que **un aviso solo puede venir
del servidor** (la clave de AEMET no puede ir en el bundle), así que duplicar aquí la redacción no
compraría nada y habría que mantener dos copias sincronizadas. Vive en
`servidor-notificaciones/src/apps/easyweather/avisosTexto.ts`, y **corregir cómo suena un aviso es
redesplegar el VPS**: ni build ni actualización por aire.

Los campos estructurados (nivel, fenómeno, horas, umbral) viajan igual, para poder ordenar y
colorear sin releer texto. El umbral y el consejo se enseñan **literales**: son texto oficial de
protección civil y reescribirlos sería inventarse un dato.

### La distinción que sostiene todo esto

`getAvisos` devuelve `undefined` si **no se ha podido preguntar**, y una lista vacía si AEMET dice
que **no hay nada**. No es una sutileza: si se confundieran, un servidor caído borraría un aviso
naranja de la pantalla, que es tanto como decirle a alguien que ya puede salir. Por eso, ante
`undefined`, la app deja lo que hubiera y reintenta.

Detalles de cómo publica AEMET los avisos, y por qué la zona de un punto de costa necesita un plan
B, en el `README.md` del repositorio `servidor-notificaciones`.

## Cómo se escriben y cómo se leen los números

Dos reglas, y las dos salieron de fallos reales que se vieron probando:

1. **Los decimales llevan coma** (`utils/text.ts`, `numeroEs`), en toda la app y en el servidor.
   Antes convivían las dos formas sin que se notara: la medición de AEMET escribía "28,5º" y la
   previsión de la línea de encima, "28.9º".
2. **Lo que se lee en voz alta no lleva símbolos ni abreviaturas.** Cada línea trae `value` (con º,
   %, km/h) y `spoken` (con "grados", "por ciento", "kilómetros por hora"). El símbolo º se lee como
   ordinal masculino y las abreviaturas se expanden de forma distinta según el contexto, así que dos
   filas de la misma pantalla acababan sonando diferente. Esto vale también para el **cuerpo de las
   notificaciones**, que se arma con `spoken`.

Los textos de `buildDayDetails` los **copia el servidor** (`dominio/dayDetails.ts`) para redactar los
avisos, y su test de paridad los fija. Cualquier cambio aquí se refleja allí **en el mismo commit**,
y no llega a los avisos hasta que el VPS se vuelve a desplegar.

**La medición falta a menudo, y es normal.** Fuera de España no hay red de AEMET; dentro, puede que
no haya estación lo bastante cerca o que la que hay esté a otra altura. Cuando falta, la tarjeta se
queda sólo con la previsión, sin mensajes de error: no ha fallado nada.

### Cuándo se acepta una estación

Se descarta si está a más de **25 km**, si su altitud difiere en más de **300 m** o si su parte
tiene más de **3 horas**.

El desnivel importa tanto como la distancia: el aire se enfría del orden de 6,5 °C por cada 1.000 m,
así que 300 m ya son unos 2 °C de error. Una estación a 10 km pero 1.000 m más arriba no representa
tu calle por muy cerca que esté en el mapa.

Los 25 km salen de medir la red real (849 estaciones emitiendo, agosto de 2026): todo sitio poblado
que se probó tiene estación a menos de 5 km, y el más apartado, Las Hurdes, a 13,5 km.

### El retraso de AEMET, y cómo se reduce

La medición se pide en **dos pasos**, y el motivo es el retraso:

1. **Qué estación representa el punto** sale del fichero horario `/observacion/convencional/todas`.
   Es el único que las trae todas (~850 estaciones, 3 MB), pero su dato llega con **49-85 minutos**
   de retraso.
2. **El dato fresco** sale de `/observacion/convencional/diezminutal/datos/estacion/{idema}`, ya
   sabiendo qué estación es. Ese llega con unos **13 minutos**, y eso ya se puede llamar "ahora".

Medido sobre las estaciones de doce capitales (2026-08-16), **diez de doce pasan de 53 a 13
minutos**. Las otras dos —Barcelona Drassanes y Sevilla Tablada— no mejoran, pero no por falta de
diezminutal: esas estaciones van atrasadas **en los dos ficheros** (Barcelona marcaba 113 minutos en
ambos). Cuando el diezminutal no es más reciente que el horario, se usa el horario.

**No existe una versión masiva utilizable del diezminutal.** `/diezminutal/todas` devuelve 429
siempre, incluso tras diez minutos de reposo y muy por debajo del límite documentado de 50
peticiones por minuto: ese recurso concreto tiene su propio límite. Por estación, en cambio,
responde sin problemas y pesa unos 135 KB.

Aun con 13 minutos, la hora de la medición se enseña **siempre**, y el número grande sigue siendo el
previsto: la medición es de un punto concreto y de hace un rato; la previsión es de tu hora y de tu
sitio. Son cosas distintas y las dos se dicen por su nombre.

## La lluvia de la próxima hora: se probó con el radar y se quitó

Del 11 de noviembre al 15 de diciembre de 2026 la app enseñó en la ficha una línea con el radar de
AEMET («Radar 11:20: lluvia débil a 3 km al sur») y tuvo un aviso de lluvia. Las dos cosas las
calculaba el servidor con los barridos de los quince radares regionales. **Se quitaron el
2026-12-15 porque decían que llovía con sol.**

### Lo que se midió

El 15 de diciembre, en Madrid y con el cielo despejado, la ficha decía «lluvia débil a 3 km». Pasados
por el código del servidor los barridos del radar de Madrid (que está unos 25 km al sur de Sol), en el
centro dijo «sin lluvia» en 7 de los 70 barridos de ese día y en 30 de 116 el día anterior; el resto,
lluvia débil o moderada a 9-14 km. Eran **ecos de suelo alrededor del radar**, que salen más con
tiempo estable y despejado, justo cuando más se nota que es mentira.

La máscara del servidor no los tapaba: se aprendió con dos semanas de octubre y tapaba lo encendido en
más del 25 % de los barridos. Un píxel a 13 km del radar estaba en el 23,8 % en octubre y en el 59 % el
15 de diciembre. Ya en octubre había algún eco sin tapar a menos de 20 km del radar en la mitad de los
barridos.

Y el estudio que daba por bueno el aviso (46 de cada 100 avisos seguidos de lluvia) **no lo podía
ver**: puntuaba si llovía «según el propio radar», así que un eco de suelo contaba como acierto.

### Por qué no se arregló

Filtrar los ecos (descartar manchas pequeñas, o las que no se mueven entre barridos) se planteó y no se
hizo: había que medir los números, con riesgo de comerse lluvia de verdad —un chubasco pequeño, o
lluvia que se queda quieta—, y aun así no habría garantía. Rehacer la máscara con más días ayuda pero
no basta, porque estos ecos cambian con el tiempo que hace. La conclusión: si vuelve, que sea de un
servicio que ya lo haga bien.

### Los servicios que se miraron (2026-12-15)

- **Apple WeatherKit**, lluvia de la próxima hora minuto a minuto. Gratis hasta 500.000 consultas al
  mes con la cuenta de desarrollador, y se puede pedir desde el servidor, así que valdría también para
  Android. **No se sabe si cubre España**: la lista de Apple para esa función nombra Australia,
  Irlanda, Japón, Reino Unido y Estados Unidos. Tiene una consulta de disponibilidad por coordenadas
  (`/api/v1/availability/{lat}/{lon}`); es lo primero que hay que mirar si se retoma.
- **Open-Meteo cada 15 minutos** (`minutely_15=precipitation`). Ya es el proveedor de la app y no cuesta
  nada. Con `models=meteofrance_seamless` contesta en Madrid con el modelo AROME. Es previsión, no
  radar: no se inventa lluvia, pero puede no ver un chubasco que el modelo no previó.
- **Weatherbit, meteoblue, Google (experimental), Airpult**: de pago y con radar, sin poder confirmar
  la cobertura de España ni el precio.

Lo borrado (la ficha del radar, el aviso, la máscara, el estudio y las propuestas) está en el
historial: en la app, `git show 79196e6:docs/ESTUDIO-AVISO-LLUVIA.md` y las tres `PROPUESTA-*` de esa
misma carpeta; en el servidor, el commit `24420d6`.

## Atribución y licencias

- **AEMET**: autoriza el uso y la reproducción **citando a AEMET como autora** de la información.
- **Open-Meteo**: gratuito para uso no comercial, con atribución.
- **INE**: autoriza reutilizar sus datos **citando la fuente**.
- **Wikidata**: **CC0**, dominio público. Citarla no es obligado; se cita igual, porque decir de dónde
  sale una coordenada es de la casa.

Dónde se cumple, que no es solo la ficha del App Store:

1. **Al pie de la previsión** (`PrevisionLugar`): un enlace a Open-Meteo siempre, y otro a AEMET
   **solo cuando hay medición**. Citar una fuente que no se ha usado engaña tanto como no citar la
   que sí. El "· AEMET" de la línea de la estación no cuenta como atribución: es parte del dato.
   En la pantalla de avisos (`AvisosModal`) va otro enlace a AEMET, y ahí es obligado sin
   condiciones: todo lo que hay dentro lo ha emitido AEMET.
2. **Dentro del texto que se comparte** (`utils/compartir.ts`). Compartir es redistribuir, y ahí
   fuera ya no hay rótulos que expliquen qué es previsto y qué medido: el texto tiene que decirlo.
3. **Al pie de la pantalla de búsqueda** (`SearchScreen`), donde se leen los nombres del INE. El
   rótulo hablado no lleva siglas, porque VoiceOver lee «INE» como la palabra «ine».

## Detalles técnicos que muerden

- **AEMET sirve en ISO-8859-15, no en UTF-8.** Leído como UTF-8, `VANDELLÓS` llega roto. Lo
  decodifica el servidor (`aemet/cliente.ts`); a la app llega ya bien.
- **Doble salto**: una petición a AEMET devuelve un sobre `{estado, datos, metadatos}` donde `datos`
  es una segunda URL, ya firmada, que se pide sin clave.
- **El viento de AEMET viene en m/s**; el servidor lo convierte a km/h, que es lo que enseña la app.
- **El horario y el diezminutal son formatos DISTINTOS**, no variantes. El horario usa minúsculas
  (`ta`, `hr`, `fint`) y `lat`/`lon` sueltos; el diezminutal usa mayúsculas (`TA`, `HR`, `VV10m`),
  llama `Fecha` a la hora y mete las coordenadas en un GeoJSON `LOC` con el orden `[lon, lat]`.
- **Las unidades del diezminutal no están documentadas**: AEMET sirve para esa ruta los metadatos
  del fichero horario, que describen otros campos. Se comprobaron cotejando las dos rutas para la
  misma estación y los mismos trece instantes: temperatura, humedad, presión, viento medio,
  dirección y punto de rocío coinciden valor a valor. Los únicos que no cuadran son los de ventana
  distinta: `VMAX10m` es la racha de **10 minutos** y `vmax` la de **60**; igual con las mínimas y
  máximas. El sufijo `10m` es la ventana, no otra unidad.
- **Las fechas de AEMET traen el desfase pegado** (`+0000`, sin dos puntos). Es ISO 8601 válido pero
  no la forma que el estándar de JavaScript obliga a interpretar, y Hermes es más estricto que Node:
  se normaliza en `utils/observacionTexto.ts` antes de parsear.
- **No hace falta el inventario de estaciones**: cada observación ya trae `lat`, `lon`, `alt` y
  nombre en decimal.
- **La medición no se guarda en disco**, al revés que la previsión. Una previsión de hace un rato
  sigue valiendo; una medición de hace un rato ya no es una medición de ahora.
