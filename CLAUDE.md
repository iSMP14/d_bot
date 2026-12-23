# CLAUDE.md

Bot de Discord para un solo servidor (`GUILD_ID`). Node ESM sin compilación, discord.js 14 y `node:sqlite`. Textos y nombres en español de Chile.

## Comandos
- `npm run dev`: corre con recarga automática
- `npm test`: tests con el runner de Node

## Estructura
- `src/index.js`: arranque, eventos y cierre
- `src/nucleo/`: base de datos, ajustes, permisos, despacho de interacciones, envío de mensajes, respuestas, tareas periódicas y partidas en memoria
- `src/modulos/<id>/index.js`: un módulo; se registra en `src/modulos/index.js`
- `tests/escena.js`: Discord simulado; los tests mandan interacciones por el mismo camino que el bot

## Contrato de un módulo
```js
export default {
  id, nombre, descripcion,
  intents: [],                         // GatewayIntentBits que necesita
  partials: [],
  canales: [{ clave, nombre, voz }],   // aparecen solos en /config canal; voz: función que devuelve los permisos que faltan
  roles: [{ clave, nombre }],          // aparecen solos en /config rol
  comandos: [{ datos, nivel, ejecutar(i, ctx), autocompletar(i, ctx) }],
  componentes: { accion: { nivel, ejecutar(i, ctx, datos) } }, // customId "modulo:accion:dato"
  eventos: [{ nombre, ejecutar(ctx, ...args) }],
  tareas: [{ nombre, cada, ejecutar(ctx, guild) }],
  cerrar(),                            // opcional, al apagar el bot
};
```
`nivel` es `todos`, `staff` o `admin`. `ctx` trae `client`, `db`, `guildId`, `ajustes`, `registro`, `log` y `bitacora`.

## Reglas
- Responder con `abrirRespuesta`, `avisoPrivado` o `actualizar` (`src/nucleo/respuestas.js`): Discord da 3 segundos y nada debe mencionar a nadie sin querer.
- Enviar a canales siempre con `enviarACanal` (controla las menciones) y revisar antes `permisosFaltantes`.
- Los cambios de esquema se agregan al final de `MIGRACIONES` en `db.js`; nunca se edita una ya publicada.
- Un intent privilegiado nuevo hay que activarlo en el Developer Portal antes de desplegar, o el bot no parte. Documentarlo en el README.
- Si un módulo necesita más permisos, sumarlos a `PERMISOS_INVITACION`.
- Al terminar una función, marcarla en `FUNCIONES.md` y en `ROADMAP.md`. El orden de trabajo es el del roadmap.
- El compose usa `network_mode: bridge` porque el servidor agotó los rangos de IP para redes nuevas; no agregar redes propias.
- Nunca subir `.env` ni tokens.
- Commits sin líneas de atribución a Claude.
