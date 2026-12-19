# Lo que EasyWeather todavía no hace

Este fichero es para lo que **no** existe. [FUENTES-DE-DATOS.md](FUENTES-DE-DATOS.md) documenta lo
que ya funciona; aquí se apunta lo decidido pero no hecho, con la razón por la que se quiere y las
preguntas que hay que contestar antes de escribir una línea.

Que esté aquí no significa que se vaya a hacer, ni en este orden. Significa que no se pierde.

---


## Los sitios que no son municipios

**Estado: causa localizada y comprobada el 2026-09-28. La búsqueda sigue sin encontrarlos; la otra
mitad, guardar el sitio donde estás, está hecha y en la Store desde la 1.2.0.** Son dos peticiones
del mismo usuario, y la segunda resuelve la primera por otro camino.

**El síntoma.** Alguien de **Els Reguers** (Tortosa, Baix Ebre) cuenta que buscando su pueblo no
sale nada para poder añadirlo, pero que la app **sí lo llama «Els Reguers»** cuando es su ubicación.

**Por qué sale como ubicación**: ese nombre no viene de la búsqueda, viene de la **geocodificación
inversa de Apple** (`nombreUbicacion`, en `src/utils/geocode.ts`), que conoce entidades por debajo
del municipio. Son dos fuentes distintas para dos cosas distintas, y por eso una sabe el nombre y la
otra no.

**Por qué no sale al buscar**, que son dos agujeros a la vez:

1. **En la lista del INE no está, y está bien que no esté**: son los 8.132 **municipios**, y Els
   Reguers es una **EMD** (entidad municipal descentralizada) de Tortosa, no un municipio.
2. **En Open-Meteo sí está, pero con otro nombre.** Es el registro de GeoNames **3112090**, llamado
   **«Regués»**, clase P/PPL, admin4 `43155` —que es justo el código INE de Tortosa que tenemos en
   nuestra lista—, en 40.83866, 0.44892, **sin un solo nombre alternativo** y sin tocar desde 2011.
   Comprobado el 2026-09-28 contra la API: «Regues» lo devuelve; «Els Reguers» y «Reguers», nada.

O sea, el mismo mal que «Begas» por Begues, pero peor: allí el exónimo viejo al menos se parecía al
nombre real, y aquí no hay forma humana de acertar.

**Lo que NO lo arregla**: ampliar nuestra lista del INE. Habría que bajar al **nomenclátor de
entidades singulares**, que son del orden de 60.000 entradas frente a 8.132, y eso es otro tamaño de
fichero, otro tiempo de búsqueda y otra decisión.

**Lo que sí se puede hacer aguas arriba, y es barato**: en GeoNames los nombres alternativos los
puede añadir cualquiera con cuenta. Añadir «Els Reguers» como alternativo de 3112090 lo arreglaría
para Open-Meteo y para todo el que use esos datos. Es una acción distinta del informe de los 405
municipios: aquello es un filtro de Open-Meteo, esto es un dato de GeoNames.

### Guardar en Mis lugares el sitio donde estás: hecho

Hecho el 2026-09-28 (commit `896ef98`) y publicado en la 1.2.0: en «Mis lugares», el botón «Guardar
este sitio», debajo de tu ubicación, deja fijo el sitio donde estás con el nombre que le da Apple.
Es la salida para Els Reguers y para cualquier sitio que ninguna fuente sepa nombrar, pero solo si
estás allí: buscarlo desde otro sitio sigue sin dar nada.

---

## Lo que le falta al widget

**Estado: el widget está hecho y en la Store desde la 1.2.0** (pequeño y mediano, lugar y datos en
«Editar widget», «Mi ubicación» que te sigue). El diseño, cómo se actualiza y lo que se descartó,
en [PROPUESTA-WIDGET.md](PROPUESTA-WIDGET.md). Lo que la propuesta incluía y no se hizo:

- **El tamaño grande**, con los próximos tres días.
- **Los de la pantalla bloqueada**: en línea (temperatura y cielo) y rectangular (lugar, temperatura
  y un dato).
Los dos son nativos: van en una build, no por aire.

El permiso de ubicación en segundo plano para el widget ya se ofrece (2026-12-17): al abrir la app
con un widget de «Mi ubicación» puesto y sin el permiso, una sola vez. Se descartó pedirlo todo al
abrir la app por primera vez, porque Google Play exige pedirlo ligado a la función que lo usa, y al
inicio serían tres o cuatro diálogos seguidos antes de ver el tiempo. Está en
`src/utils/permisoWidget.ts`.

---

## Avisar de que empieza a llover: probado con el radar y quitado

Se hizo con el radar de AEMET (la línea de la ficha y el aviso) y se quitó el 2026-12-15 porque decía
que llovía con sol. Lo medido, por qué no se arregló y los servicios que podrían sustituirlo, en
[FUENTES-DE-DATOS.md](FUENTES-DE-DATOS.md#la-lluvia-de-la-próxima-hora-se-probó-con-el-radar-y-se-quitó).
Si se retoma, lo primero es mirar si WeatherKit da la lluvia minuto a minuto en España.

---

## Otras fases habladas, sin empezar

Se apuntan para que no se pierdan; no hay diseño de ninguna.

- **Polen**, con datos de CAMS / Copernicus.
- **Calidad del aire.**
- **Motor de alertas**: unificar las reglas del usuario (umbral, resumen) y los avisos oficiales bajo
  una sola forma de decidir cuándo suena el teléfono, en vez de tres caminos separados.

---

## Avisar a Open-Meteo del agujero de España

**Estado: el informe está escrito, falta decidir si se publica.**

La medición del 2026-09-26: al geocodificador de Open-Meteo le faltan **405 municipios españoles**
(el 4,98 %, 669.686 habitantes), Badia del Vallès entre ellos. La causa está identificada: GeoNames
los tiene solo como registros `ADM3` (clase A) y el índice de Open-Meteo excluye los `ADM*`. No es
que falten los datos; es que el filtro los tapa. Comprobado en vivo sobre los 15 más grandes: 14
ausentes.

La app ya no lo sufre —busca en la lista del INE—, así que esto no arregla nada nuestro: es
devolverle el hallazgo a quien nos da los datos gratis. No hay ninguna incidencia igual abierta en
`open-meteo/geocoding-api`.

Queda por decidir si se publica tal cual o adjuntando la lista completa de los 405 en un gist.

---

## Y una deuda de higiene

Quedan desplegados el **Worker de Cloudflare** y su base D1 vacía, de antes de la migración al
servidor propio. **No envían nada** —comprobado el 2026-08-16 mirando los avisos que llegan al
móvil, que es la única prueba que vale—, así que borrarlos es limpieza y no riesgo.

## Personalizar la previsión por horas

Lo pidió un probador de Android el 2026-12-19: elegir qué datos salen en cada hora y en qué orden
(por ejemplo, la lluvia primero y el viento al final), y si «Por horas» va antes o después del
resumen del día en la ficha. Es una pantalla de ajustes nueva: se propone el diseño y los textos
antes de escribir nada.
