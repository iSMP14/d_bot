# Roadmap

Pasos para dejar el bot al 100%, en orden. El detalle de cada función está en [FUNCIONES.md](FUNCIONES.md).

Un sprint está terminado cuando:
- Pasan los tests (`npm test`).
- Está desplegado en Dokploy y probado en `#kuromi-test`.
- Sus funciones están marcadas en `FUNCIONES.md` y el README está al día.

| Sprint | Contenido | Estado |
|---|---|---|
| 0 | Base, mensajes y despliegue | Listo |
| 1 | Pendientes de operación | En curso |
| 2 | Moderación básica | Desplegado, faltan pruebas con una persona |
| 3 | Comunidad | Programado, falta desplegar y probar |
| 4 | Gaming y voz | Programado, falta desplegar y probar |
| 5 | Automod y registros | Programado en parte, falta desplegar y probar |
| 6 | Niveles y economía | Programado, falta desplegar y probar |
| 7 | LoL, Minecraft y streaming | Solo Minecraft, faltan accesos |
| 8 | Utilidades y diversión | Programado en parte, falta desplegar y probar |
| 9 | IA | Pendiente |
| 10 | Panel web | Pendiente |

## Sprint 0: base (listo)
- [x] Comandos, permisos, `/config`, `/ayuda`, `/ping`
- [x] `/enviar` como texto y tarjeta
- [x] App propia en Discord y despliegue en Dokploy
- [x] La configuración se mantiene entre despliegues

## Sprint 1: pendientes de operación
- [ ] Resolver "La aplicación no respondió". Pasó tres veces el 22-12-2026: en la medida, el aviso de Discord tardó 4,1 s en llegar al bot y el tope es 3 s. Red, DNS, disco y CPU del servidor salieron bien. Comparar `llegada` y `ping` en los logs; si sigue, evaluar recibir los comandos por HTTP (Cloudflare Tunnel) en vez de la conexión permanente
- [ ] Probar `/enviar` a dos canales a la vez
- [ ] Confirmar con Javier si se usa el Kuromi antiguo y, si no, sacarlo del servidor
- [ ] Respaldo automático del volumen `datos` en Dokploy, y probar una restauración
- [ ] Despliegue automático: webhook de Dokploy en el repo (lo agrega el dueño del repo)
- [ ] Ampliar los rangos de IP de Docker en el servidor. Hoy no se pueden crear redes nuevas y el sprint 10 lo puede necesitar

## Sprint 2: moderación básica
- [x] `/advertir`, `/historial` y `/anular`
- [x] `/timeout` y `/limpiar`
- [x] `/kick`, `/ban` y `/desbanear`, con confirmación
- [x] Nadie puede sancionar al dueño, a sí mismo ni a un rol igual o superior
- [x] Desplegado. Probados `/historial`, `/limpiar`, los rechazos por jerarquía y cancelar `/kick`
- [ ] Probar con una persona que esté de acuerdo: `/advertir`, `/timeout`, `/kick`, `/ban`, `/desbanear` y `/anular`

**Hecho en Discord:** permisos de moderación activos y rol Kuromi Bot justo debajo de Admin't.

**Ojo:** Discord tiene sus propios `/kick`, `/ban` y `/timeout` ("Integrado"), que actúan sin confirmar y no quedan en el historial. Elegir siempre los de Kuromi Bot.

**Decisión:** `/kick` y `/ban` quedan solo para administración. Para cambiarlo, basta con editar su `nivel` en `expulsiones.js`.

## Sprint 3: comunidad
- [x] Bienvenida con foto de perfil y rol automático
- [x] Roles por botones
- [x] Encuestas, sorteos y sugerencias
- [x] `/confesar` en un canal de confesiones
- [x] Tickets, en hilos privados
- [x] Cumpleaños y destacados
- [ ] Tarjeta de bienvenida diseñada (revisar antes que la librería de imágenes funcione en el servidor, que no tiene AVX2)

**Hecho en Discord:** Server Members Intent y permiso de gestionar roles.

## Sprint 4: gaming y voz
- [x] `/armar` para buscar gente, con cupos
- [x] `/equipos` al azar
- [x] Salas de voz temporales y `/sala`
- [x] `/torneo` de eliminación directa

## Sprint 5: automod y registros
- [x] `/automod`: spam, links, invitaciones, menciones y palabras prohibidas
- [x] Entradas y salidas
- [x] Aviso de raid y `/invitaciones pausar`
- [ ] Mensajes borrados y editados

**Decisión:** el automod usa el de Discord. Bloquea antes de publicar, funciona con el bot apagado y no necesita leer los mensajes.

**Por decidir:** la lista de palabras prohibidas, y si se quiere el registro de mensajes borrados. Ese sí obliga a activar Message Content Intent, a guardar lo que escribe cada persona y a definir por cuánto tiempo.

## Sprint 6: niveles y economía
- [x] XP por chat y voz, `/ranking` y roles por nivel
- [x] Monedas ficticias, `/diario`, `/pagar` y tienda de roles
- [x] `/apostar` y `/duelo`

## Sprint 7: LoL, Minecraft y streaming
- [x] `/minecraft`, estado de uno o varios servidores
- [ ] Rango, últimas partidas, ranking y avisos de LoL
- [ ] Avisos de stream en Kick y Twitch, y de videos nuevos

**Hace falta:** acceso a la API de Riot (revisar si se puede usar streamrank) y credenciales de Twitch y Kick.

## Sprint 8: utilidades y diversión
- [x] `/recordar`
- [x] Recordatorios y mensajes programados que se repiten
- [x] `/tts`: lee el chat en voz, en reemplazo de TTS Bot
- [x] `/tts` con ánimo: cambia la voz con risas, pena y gritos
- [x] `/clima` e `/indicadores`
- [x] Trivia, ahorcado, gato e impostor
- [x] `/nsfw` (detalle abajo)
- [x] `/hitster` en canal de voz: 2 equipos, un compañero confirma y el ganador recibe 50 monedas
- [x] `/ranking-hitster`
- [x] Citas del servidor
- [x] `/programar` y `/editar`
- [x] Mensajes con imágenes en `/enviar` (en `/programar` no: los enlaces de Discord vencen)
- ~~Eventos, soundboard y adivina la canción~~: descartados el 28-12-2026. Discord ya tiene eventos y soundboard, y Hitster cubre lo otro
- Memes y roast: pasan al sprint 9, con IA
- [ ] Traductor: el servidor ya tiene uno, ver si vale la pena
- [x] Música: `/play` y los demás comandos de Rythm, según su documentación
- ~~Jams de Spotify~~: descartados el 29-12-2026. Su API no permite crearlos y las otras vías arriesgan las cuentas

**Decisión:** la música va en este bot y sale de YouTube con `yt-dlp`, sin ninguna cuenta. No es una vía oficial y puede fallar cuando YouTube cambie algo.

**Por decidir:** qué pasa con Juakoo Music.

### `/nsfw`
Un solo juego que mezcla tres modos y va rotando por turnos.

- [x] Partida con botón para unirse y salir, y elección de nivel: tranqui, picante o +18
- [x] Verdad o reto
- [x] Yo nunca nunca, con ranking al final
- [x] ¿Quién es más probable que...?, con votación secreta
- [x] Cartas propias del grupo con `/carta`: agregar, listar y borrar
- [x] ¿Qué prefieres? y ruleta de castigos, en la misma rotación
- [x] Confesiones anónimas con el botón **Confesar**

**Reglas:**
- El nivel +18 funciona solo en canales con restricción de edad; el bot lo revisa al partir y en cada carta
- Juega solo quien se une, y siempre se puede pasar sin castigo
- Las cartas incluidas no piden fotos ni retos peligrosos, y el staff puede borrar cualquier carta propia
- En las confesiones, se avisa antes de enviar que el staff puede ver quién la mandó

## Al desplegar los sprints 3 a 8
**Hay que hacer en Discord:**
- [ ] Activar **Message Content Intent** en el Developer Portal, antes de desplegar el TTS, o el bot no parte
- [x] Dar al rol Kuromi Bot estos permisos: crear encuestas, crear hilos privados, enviar mensajes en hilos, gestionar hilos, conectar, hablar, gestionar canales, mover miembros y gestionar servidor
- [ ] Elegir con `/config canal`: bienvenida, sugerencias, confesiones, cumpleaños, destacados, crear sala de voz y subidas de nivel. Lo que no tenga canal no publica nada
- [x] Crear un canal con restricción de edad para `/nsfw` +18 (`#nsfw-18`)

**Hay que probar en `#kuromi-test`:**
- [ ] Un comando de cada módulo, con dos personas en los que lo necesitan
- [ ] `/hitster` completo: que el audio se escuche bien y que el bot salga al terminar
- [ ] `/tts`: que se escuche, que lea solo a quienes están en la llamada y que salga cuando queda vacío
- [ ] `/play`: que `yt-dlp` funcione desde el servidor, cuánto demora la primera canción, que se escuche sin cortes, y el panel, `/seek`, `/volume` y `/effects` mientras suena
- [ ] Las salas de voz y un filtro de `/automod`, que dependen de Discord y no se pueden simular bien

## Sprint 9: IA
- [ ] Chat al mencionar al bot
- [ ] `/resumen` de un canal
- [ ] `/roast` y memes
- [ ] Límite de uso por persona y tope de gasto mensual

**Hace falta:** una clave de API, que es de pago, y el Message Content Intent del sprint 5. Avisar en el servidor que los mensajes de esos canales se envían a un servicio externo.

## Sprint 10: panel web
- [ ] Login con Discord, solo para administración
- [ ] Configuración y módulos
- [ ] Estadísticas

**Hace falta:** subdominio en juakoo.xyz, client secret de la app y una red compartida con Traefik.

## Revisión final
- [ ] Probar todos los comandos con una cuenta sin permisos, una de staff y una de administración
- [ ] Reiniciar el servidor y confirmar que el bot vuelve solo
- [ ] Restaurar un respaldo
- [ ] Revisar que el bot no tenga permisos que no usa
- [ ] README y `/ayuda` al día
