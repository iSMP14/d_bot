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
| 3 | Comunidad | En curso |
| 4 | Gaming y voz | Pendiente |
| 5 | Automod y registros | Pendiente |
| 6 | Niveles y economía | Pendiente |
| 7 | LoL, Minecraft y streaming | Pendiente |
| 8 | Utilidades y diversión | Pendiente |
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
- [ ] Desplegar y probar las dos anteriores
- [ ] Tarjeta de bienvenida diseñada (revisar antes que la librería de imágenes funcione en el servidor, que no tiene AVX2)
- [ ] Encuestas, sorteos y sugerencias
- [ ] Tickets
- [ ] Cumpleaños y starboard

**Hay que hacer en Discord:**
- [x] Activar **Server Members Intent** en el Developer Portal
- [x] Permiso de gestionar roles
- [ ] Permiso de gestionar canales, para los tickets

## Sprint 4: gaming y voz
- [ ] `/armar` para buscar gente, con cupos
- [ ] Equipos al azar
- [ ] Canales de voz temporales
- [ ] Torneos

**Hay que hacer en Discord:** permiso de mover miembros.

## Sprint 5: automod y registros
- [ ] Spam, links, invitaciones y palabras prohibidas
- [ ] Mensajes borrados y editados, entradas y salidas
- [ ] Antirraid

**Hay que hacer en Discord:** activar **Message Content Intent** en el Developer Portal antes de desplegar.

**Por decidir:** palabras prohibidas, links permitidos y cuánto tiempo se guardan los mensajes borrados.

## Sprint 6: niveles y economía
- [ ] XP por chat y voz, ranking y roles por nivel
- [ ] Monedas ficticias, recompensa diaria y tienda
- [ ] Apuestas entre amigos

## Sprint 7: LoL, Minecraft y streaming
- [ ] Rango, últimas partidas, ranking y avisos de LoL
- [ ] Estado del servidor de Minecraft
- [ ] Avisos de stream en Kick y Twitch, y de videos nuevos

**Hace falta:** acceso a la API de Riot (revisar si se puede usar streamrank), credenciales de Twitch y Kick, y la dirección del servidor de Minecraft.

## Sprint 8: utilidades y diversión
- [ ] Recordatorios y eventos
- [ ] Clima, dólar, UF y traductor
- [ ] Trivia, ahorcado, gato, impostor y adivina la canción
- [ ] `/previa`, juego para grupos (detalle abajo)
- [ ] Citas del servidor, memes y roast
- [ ] Soundboard
- [ ] Mensajes programados, con imágenes y edición

**Por decidir:** si la música va en este bot o sigue en Juakoo Music.

### `/previa`
Un solo juego que mezcla tres modos y va rotando por turnos. No depende de otros sprints, así que se puede adelantar.

- [ ] Partida con botón para unirse y salir, y elección de nivel: tranqui, picante o +18
- [ ] Verdad o reto
- [ ] Yo nunca nunca, con ranking al final
- [ ] ¿Quién es más probable que...?, con votación secreta
- [ ] Cartas propias del grupo: agregar, listar y borrar
- [ ] Después: confesiones anónimas, ¿qué prefieres? y ruleta de castigos

**Reglas:**
- El nivel +18 funciona solo en canales con restricción de edad; el bot lo revisa al partir y en cada carta
- Juega solo quien se une, y siempre se puede pasar sin castigo
- Las cartas no piden fotos ni retos peligrosos, y el staff puede borrar cualquiera
- En las confesiones, se avisa antes de enviar que el staff puede ver quién la mandó

**Hay que hacer en Discord:** crear un canal con restricción de edad para el nivel +18.

## Sprint 9: IA
- [ ] Chat al mencionar al bot
- [ ] `/resumen` de un canal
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
