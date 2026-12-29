<div align="center">

# Kuromi Bot

**El bot de Discord de Slay.** Un solo bot para moderar, jugar, armar grupos y molestar a los amigos.

![Node](https://img.shields.io/badge/node-24-339933?logo=node.js&logoColor=white)
![discord.js](https://img.shields.io/badge/discord.js-14-5865F2?logo=discord&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-incluido-003B57?logo=sqlite&logoColor=white)
![Docker](https://img.shields.io/badge/deploy-Dokploy-2496ED?logo=docker&logoColor=white)

[Qué hace](#qué-hace) · [Comandos](#comandos) · [Ponerlo a andar](#ponerlo-a-andar) · [Configurarlo](#configurarlo-en-discord) · [Desplegar](#desplegar-en-dokploy) · [Problemas comunes](#problemas-comunes) · [Desarrollo](#desarrollo)

</div>

---

## Qué hace

| Módulo | Para qué sirve |
|---|---|
| **Mensajes** | Escribir como el bot en uno o varios canales, programar mensajes y editarlos |
| **Moderación** | Advertencias con historial, timeout, kick, ban y limpieza de mensajes |
| **Protección** | Filtros automáticos, registro de entradas y salidas, y aviso de raid |
| **Comunidad** | Bienvenida, rol de entrada y roles por botones |
| **Participación** | Encuestas, sorteos, sugerencias y confesiones anónimas |
| **Tickets** | Hilos privados para pedir ayuda al staff |
| **Cumpleaños y destacados** | Saludo a las 9:00 y mensajes que juntan 3 ⭐ |
| **Gaming y salas de voz** | Buscar gente, equipos, torneos y canales de voz que se crean solos |
| **TTS** | Lee en voz alta el chat a quienes están en la llamada |
| **Niveles y economía** | Experiencia por chat y voz, monedas de juego, tienda y duelos |
| **Juegos** | `/hitster`, `/nsfw`, trivia, ahorcado, gato, impostor y citas del servidor |
| **Utilidades** | Recordatorios que se pueden repetir, clima, dólar, UF y estado del servidor de Minecraft |

Cada módulo se puede apagar con `/config ver`. El bot funciona en un solo servidor y no necesita permiso de Administrador.

Lo que está listo y lo que falta: [FUNCIONES.md](FUNCIONES.md) y [ROADMAP.md](ROADMAP.md).

## Comandos

`/ayuda` muestra en Discord los comandos que cada persona puede usar.

### Para todos

| Comando | Qué hace |
|---|---|
| `/nsfw` | Verdad o reto, yo nunca nunca, quién es más probable, qué prefieres y ruleta de castigos, con confesiones anónimas. Tranqui, picante o +18 |
| `/carta` | Agrega, muestra o borra cartas propias para `/nsfw` |
| `/hitster` | Suena una canción en el canal de voz y dos equipos adivinan el año. Al empezar, nadie se cambia de equipo, y la victoria cuenta desde 3 canciones jugadas |
| `/ranking-hitster` | Victorias y aciertos de cada persona en Hitster |
| `/trivia` `/ahorcado` `/gato` `/impostor` | Juegos |
| `/cita` | Guarda frases del servidor y muestra una al azar |
| `/armar` | Busca gente para jugar, con cupos |
| `/equipos` | Reparte equipos al azar con tu canal de voz o una lista |
| `/torneo` | Eliminación directa, hasta 32 personas |
| `/sala` | Cambia el nombre o el límite de tu sala de voz, o la cierra |
| `/nivel` `/ranking` | Tu experiencia y los 10 primeros |
| `/saldo` `/diario` `/pagar` `/ricos` | Monedas de juego |
| `/tienda` `/apostar` `/duelo` | En qué gastarlas |
| `/encuesta` `/sugerir` `/cumple` | Participación |
| `/confesar` | Confesión anónima en el canal de confesiones, una cada 10 minutos. El staff ve el autor en los registros |
| `/recordar` | Te escribe por mensaje directo a la hora que elijas, una vez o cada tanto (`repetir: 1d`) |
| `/tts entrar` `/tts salir` | Lee en voz lo que escriben quienes están en la llamada. Si escribes en el chat del canal de voz donde estás, entra sola sin comando. La voz cambia con las risas, la pena (`:(`, 😢) y los gritos (mayúsculas, `!!`) |
| `/play` `/queue` `/skip` y más | Música en tu canal de voz, hasta 15 minutos por canción. Ver [Música](#música) |
| `/clima` `/indicadores` `/minecraft` | Consultas rápidas |
| `/ayuda` `/ping` | Ayuda y estado del bot |

### Para el staff

| Comando | Qué hace |
|---|---|
| `/enviar` | Envía un texto o una tarjeta a uno o varios canales (hasta 10), con imágenes o archivos |
| `/programar` `/editar` | Programa un mensaje (una vez o repetido), o edita uno que ya mandó el bot |
| `/sorteo` | Crea, termina o repite un sorteo |
| `/advertir` `/historial` | Deja una advertencia y muestra las sanciones de una persona |
| `/timeout` | Silencia de 5 minutos a 27 días, o quita el timeout |
| `/limpiar` | Borra hasta 100 mensajes recientes; no toca los fijados |

### Para administración

| Comando | Qué hace |
|---|---|
| `/config` | Canales, roles y módulos |
| `/kick` `/ban` `/desbanear` `/anular` | Expulsa, banea (con confirmación), quita un ban o anula un caso |
| `/automod` | Bloquea invitaciones, links, spam, menciones o palabras |
| `/invitaciones` | Pausa las invitaciones si hay un raid |
| `/bienvenida` `/panel-roles` `/panel-tickets` | Saludo y paneles con botones |
| `/rol-nivel` `/tienda-admin` | Roles por nivel, tienda y monedas |

> [!NOTE]
> **Administración** es quien tenga "Gestionar servidor". **Staff** es el rol que se elige con `/config rol`.

### Música
Los comandos son los de [Rythm](https://docs.rythm.fm/commands). Acepta nombres y links de YouTube (videos y playlists, hasta 50 canciones), y canciones de SoundCloud y Spotify. Las de Spotify se buscan en YouTube.

| Comando | Qué hace |
|---|---|
| `/play` `/playtop` `/playskip` | Suma una canción al final de la cola, al principio, o la pone ahora mismo |
| `/search` | 5 resultados para elegir |
| `/control` `/nowplaying` | Lo que suena, con y sin botones |
| `/queue` `/move` `/remove` `/shuffle` | Ver y ordenar la cola |
| `/clear` `/removedupes` `/leavecleanup` | Saca todo, las repetidas o las de quienes ya se fueron |
| `/skip` `/forceskip` `/skipto` | Con votación de la mitad del canal, sin votación o hasta un puesto |
| `/pause` `/resume` `/seek` `/forward` `/rewind` `/replay` | Moverse en la canción |
| `/loop` `/queueloop` `/autoplay` | Repite la canción, la cola, o sigue con canciones parecidas |
| `/volume` `/effects` | De 1 a 200, y graves, tono y velocidad |
| `/like` `/liked` `/history` | Lo que te gusta y lo que ha sonado |
| `/join` `/disconnect` | Entrar y salir del canal |

**Rol DJ:** se elige con `/config rol`. Mientras no haya uno, todos los del canal controlan la música. Con uno, solo el rol DJ, el staff o quien escuche a solas puede hacer más que poner canciones, buscar, ver listas y votar para saltar.

## Ponerlo a andar

### 1. Crear el bot en Discord

1. Entra al [Developer Portal](https://discord.com/developers/applications) y crea una aplicación.
2. En **Bot**, presiona **Reset Token** y guarda el token.
3. Más abajo, en **Privileged Gateway Intents**, activa **Server Members Intent** y **Message Content Intent** (este último lo usa el TTS para leer el chat). Sin eso el bot no parte.

> [!CAUTION]
> El token es la llave del bot. Va solo en `.env` o en Dokploy, nunca en el repo ni en un chat. Si se filtra, haz **Reset Token**.

### 2. Correrlo en tu PC

Necesitas Node 22.13 o superior, y para el TTS: [ffmpeg](https://ffmpeg.org) en el PATH (`winget install Gyan.FFmpeg`) y `pip install edge-tts` (la voz de Salomé).

```bash
npm install
cp .env.example .env   # y completa DISCORD_TOKEN
npm run dev
```

La primera vez, el log muestra un link para invitarlo. Ábrelo con una cuenta que tenga "Gestionar servidor". Cuando aparezca `Bot listo`, prueba `/ping`.

> [!WARNING]
> No lo dejes corriendo en tu PC y en Dokploy a la vez con el mismo token: los dos intentarían responder cada comando.

### Variables

| Variable | Obligatoria | Para qué |
|---|---|---|
| `DISCORD_TOKEN` | Sí | Token del bot |
| `GUILD_ID` | Sí | Servidor donde funciona |
| `MINECRAFT_HOST` | No | Servidores para `/minecraft`, separados por comas. Ejemplo: `Survival=mc.ejemplo.cl, Create=mc.ejemplo.cl:25566` |
| `HITSTER_URL` | No | Hitster de donde salen los mazos y los clips |
| `TTS_PYTHON` | No | Python que corre edge-tts. Por defecto `python3` (`python` en Windows) |
| `LOG_LEVEL` | No | Detalle de los logs; `info` si no se define |
| `DATA_DIR` | No | Carpeta de la base de datos; `./data` si no se define |

## Configurarlo en Discord

1. **Rol del bot:** en Ajustes del servidor > Roles, súbelo por encima de los roles que va a entregar y de las personas que va a moderar.
2. **`/config rol`:** elige el rol de staff y, si quieres, el rol de entrada.
3. **`/config canal`:** elige un canal para cada función. Las que no tengan canal no publican nada.
4. **`/config ver`:** revisa cómo quedó y apaga lo que no uses.

<details>
<summary><b>Permisos que necesita cada módulo</b></summary>

El link de invitación ya los pide. Si falta uno, el comando dice cuál.

| Módulo | Permisos |
|---|---|
| Todos | Ver canal, Enviar mensajes, Insertar enlaces, Adjuntar archivos, Leer el historial |
| Mensajes, si se usa @everyone | Mencionar a todos |
| Moderación | Expulsar, Banear, Aislar temporalmente, Gestionar mensajes |
| Roles, niveles y tienda | Gestionar roles |
| Encuestas | Crear encuestas |
| Tickets | Crear hilos privados, Enviar mensajes en hilos, Gestionar hilos |
| Salas de voz | Conectar, Gestionar canales, Mover miembros |
| Hitster y TTS | Conectar, Hablar |
| Automod e invitaciones | Gestionar servidor |

</details>

<details>
<summary><b>Reglas que conviene saber</b></summary>

- Nadie puede sancionarse a sí mismo, al dueño ni a alguien con un rol igual o superior.
- El historial guarda lo que se hace con los comandos del bot, no lo que se hace a mano ni con los `/kick`, `/ban` y `/timeout` propios de Discord.
- Con `/enviar`, nadie escribe donde no podría escribir por su cuenta, ni menciona a todos sin tener ese permiso.
- El bot solo reparte roles sin permisos de moderación.
- El automod es el de Discord: no se aplica a quienes administran el servidor.
- El nivel +18 de `/nsfw` funciona solo en canales con restricción de edad.
- Las confesiones de `/nsfw` salen sin nombre, pero quién la mandó queda en el canal de registros. El formulario lo avisa antes de enviar.
- Las monedas son de juego: no se compran ni se cambian por dinero.

</details>

## Desplegar en Dokploy

1. Crea un servicio **Compose** con este repo, rama `main` y archivo `./docker-compose.yml`.
2. En **Environment**, agrega `DISCORD_TOKEN` y `GUILD_ID`.
3. Presiona **Deploy** y revisa que los logs digan `Bot listo`.

No necesita dominio, puertos ni Cloudflare: el bot se conecta hacia Discord. Los datos quedan en el volumen `datos` y se mantienen entre despliegues. Si se corta la luz, vuelve a partir solo.

> [!IMPORTANT]
> Borrar el volumen `datos` borra la configuración, el historial, los niveles y las monedas.

## Problemas comunes

| Qué pasa | Qué revisar |
|---|---|
| El bot no parte y el log habla de un intent | Activa **Server Members Intent** y **Message Content Intent** en el Developer Portal |
| El TTS entra pero no se escucha | Falta ffmpeg (en Docker viene incluido) o no respondió ninguna voz: revisa los logs |
| El TTS habla con la voz de Google y no la de Salomé | Microsoft cambió algo: vuelve a desplegar para traer la última versión de edge-tts |
| "No pude buscar la canción" o "No pude poner" | YouTube cambió algo: despliega de nuevo sin caché para traer la última versión de `yt-dlp` |
| "Me faltan permisos en #canal" | Dale esos permisos al rol del bot, y revisa que el canal no los niegue |
| "Está igual o más arriba que mi rol" | Sube el rol del bot en la lista de roles |
| "La aplicación no respondió" | El aviso de Discord llegó tarde. Repite el comando y compara `llegada` y `ping` en los logs |
| "Algo falló", con un código | Busca ese código en los logs o en el canal de registros |
| "Esta partida ya terminó" | El bot se reinició: las partidas quedan en memoria. Torneos, sorteos y recordatorios sí se guardan |

## Desarrollo

```bash
npm run dev   # recarga al guardar
npm test      # corre contra un Discord simulado, no necesita token
```

```mermaid
flowchart LR
    D["Discord"] -- "comandos, botones y formularios" --> I["interacciones.js<br/>módulo activo, permisos y errores"]
    D -- "mensajes, voz y entradas" --> E["eventos"]
    T["tareas periódicas"] --> M
    I --> M["src/modulos/*"]
    E --> M
    M --> B[("SQLite")]
    M --> D
```

```
src/
├── index.js       arranque, eventos y cierre
├── nucleo/        lo que comparten los módulos: base de datos, permisos, respuestas, tareas
└── modulos/       una carpeta por módulo
tests/
└── escena.js      Discord simulado
```

**Para agregar un módulo:** crea `src/modulos/<id>/index.js` y súmalo a `src/modulos/index.js`. Sus comandos, canales y roles aparecen solos en `/ayuda` y `/config`. El contrato completo y las reglas del repo están en [CLAUDE.md](CLAUDE.md).
