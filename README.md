# d_bot

Bot de Discord modular para un solo servidor. Hecho con Node.js, discord.js y SQLite.

Las funciones y su estado están en [FUNCIONES.md](FUNCIONES.md), y los pasos para terminarlo en [ROADMAP.md](ROADMAP.md).

## Comandos

| Comando | Quién | Qué hace |
|---|---|---|
| `/enviar` | Staff | Envía un texto o una tarjeta a uno o varios canales (hasta 10) |
| `/advertir` | Staff | Deja una advertencia y le avisa a la persona |
| `/historial` | Staff | Muestra las últimas sanciones de una persona |
| `/timeout` | Staff | Silencia de 5 minutos a 27 días, o quita el timeout |
| `/limpiar` | Staff | Borra hasta 100 mensajes recientes del canal; no toca los fijados |
| `/kick` y `/ban` | Administración | Expulsa o banea, con confirmación |
| `/desbanear` | Administración | Quita un ban |
| `/anular` | Administración | Anula un caso del historial |
| `/bienvenida texto` y `probar` | Administración | Cambia el saludo a quienes entran y muestra cómo se ve |
| `/panel-roles` | Administración | Publica botones para que cada persona elija sus roles |
| `/config ver` | Administración | Muestra la configuración y activa o desactiva módulos |
| `/config canal` | Administración | Define los canales que usa cada módulo |
| `/config rol` | Administración | Define el rol de staff y el rol de entrada |
| `/programar` y `/editar` | Staff | Programa un mensaje o edita uno que mandó el bot |
| `/automod` | Administración | Activa filtros de invitaciones, links, spam, menciones y palabras |
| `/invitaciones` | Administración | Pausa o reanuda las invitaciones |
| `/panel-tickets` | Administración | Publica el botón para pedir ayuda en privado |
| `/sorteo` | Staff | Crea, termina o repite un sorteo |
| `/rol-nivel` y `/tienda-admin` | Administración | Roles por nivel, tienda y monedas |
| `/encuesta`, `/sugerir`, `/cumple` | Todos | Participación |
| `/armar`, `/equipos`, `/torneo`, `/sala` | Todos | Jugar en grupo y manejar tu sala de voz |
| `/nivel`, `/ranking` | Todos | Experiencia |
| `/saldo`, `/diario`, `/pagar`, `/ricos`, `/tienda`, `/apostar`, `/duelo` | Todos | Monedas de juego |
| `/previa`, `/carta` | Todos | Juego para grupos y sus cartas propias |
| `/trivia`, `/ahorcado`, `/gato`, `/impostor`, `/cita` | Todos | Juegos y frases del servidor |
| `/recordar`, `/clima`, `/indicadores`, `/minecraft` | Todos | Utilidades |
| `/ayuda` | Todos | Muestra los comandos que cada persona puede usar |
| `/ping` | Todos | Revisa si el bot responde |

Administración es quien tenga el permiso "Gestionar servidor". Con `/enviar`, nadie puede escribir en un canal donde no podría escribir por su cuenta, ni usar @everyone o mencionar roles si no tiene ese permiso.

## Moderación

- Nadie puede sancionarse a sí mismo, al dueño ni a alguien con un rol igual o superior.
- El rol del bot tiene que estar más arriba que los roles de las personas que va a silenciar, expulsar o banear.
- El bot necesita: Expulsar miembros, Banear miembros, Aislar temporalmente a miembros y Gestionar mensajes. No necesita Administrador.
- Cada acción queda en el canal de registros y en el historial. Lo que se hace a mano en Discord no se registra.

## Bienvenida y roles

- La bienvenida se activa eligiendo su canal con `/config canal`. El rol de entrada es opcional.
- El bot solo reparte roles sin permisos de moderación y que estén más abajo que el suyo. Necesita el permiso Gestionar roles.
- Para cambiar un panel de roles, borra el mensaje y crea otro.

## Módulos y permisos

El bot funciona sin Administrador. Si falta un permiso, el comando dice cuál. Además de los anteriores:

| Módulo | Permisos |
|---|---|
| Encuestas | Crear encuestas |
| Tickets | Crear hilos privados, Enviar mensajes en hilos, Gestionar hilos |
| Salas de voz | Conectar, Gestionar canales, Mover miembros |
| Automod e invitaciones | Gestionar servidor |

- El automod es el de Discord: no se aplica a quienes administran el servidor.
- Las monedas son de juego: no se compran ni se cambian por dinero.
- Las partidas quedan en memoria: si el bot se reinicia, se pierden. Los torneos, sorteos, grupos y recordatorios se guardan.
- El nivel +18 de `/previa` funciona solo en canales con restricción de edad.

## Crear el bot en Discord (una vez)

1. Entra a <https://discord.com/developers/applications> y crea una aplicación.
2. En **Bot**, presiona **Reset Token** y copia el token. No lo subas al repo ni lo pegues en chats.
3. Al partir por primera vez, el bot escribe en el log un link para invitarlo al servidor. Ábrelo con una cuenta que tenga "Gestionar servidor".

4. En **Bot > Privileged Gateway Intents**, activa **Server Members Intent**. Sin eso el bot no parte.

## Correr en tu PC

Requiere Node 22.13 o superior (recomendado 24).

```bash
npm install
cp .env.example .env   # y completa DISCORD_TOKEN
npm run dev
npm test
```

No dejes el bot corriendo en tu PC y en Dokploy al mismo tiempo con el mismo token: ambos intentarían responder cada comando.

## Desplegar en Dokploy

1. Crea un servicio **Compose** y apúntalo a este repo, rama `main`, archivo `./docker-compose.yml`.
2. En **Environment** agrega:
   ```
   DISCORD_TOKEN=el-token
   GUILD_ID=1426633595375714306
   MINECRAFT_HOST=direccion-del-servidor   # opcional, para /minecraft
   ```
3. Presiona **Deploy** y revisa los logs. Debe aparecer `Bot listo`, o el link de invitación si todavía no está en el servidor.

No necesita dominio, puertos ni Cloudflare: el bot se conecta hacia Discord. La configuración queda en el volumen `datos` y se mantiene entre despliegues. Si se corta la luz, el contenedor vuelve a partir solo.
