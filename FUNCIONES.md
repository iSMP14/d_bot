# Funciones

Marcado significa programado y con tests. Lo que falta desplegar o probar en Discord está en [ROADMAP.md](ROADMAP.md).

Cada módulo se puede activar o desactivar con `/config ver`, salvo Base.

## 1. Base (listo)
- [x] Funciona solo en el servidor definido en `GUILD_ID`
- [x] Comandos slash, botones, menús y formularios
- [x] `/config`: canales, roles y módulos
- [x] Permisos por nivel: todos, staff y administración
- [x] Errores con código y registro en un canal
- [x] `/ayuda` automática y `/ping`
- [x] Despliegue en Dokploy

## Mensajes
- [x] `/enviar` a uno o varios canales, como texto o tarjeta
- [x] `/programar` mensajes de texto
- [x] `/editar` un mensaje ya enviado
- [x] Mensajes con imágenes en `/enviar` (en `/programar` no: los enlaces de Discord vencen)

## 2. Moderación
- [x] Ban, kick, timeout y borrado masivo
- [x] Advertencias con historial, y anulación de casos
- [x] `/automod`: spam, links, invitaciones, menciones y palabras prohibidas
- [x] Registro de entradas y salidas
- [x] Aviso de raid y `/invitaciones pausar`
- [ ] Registro de mensajes borrados o editados

## 3. Comunidad
- [x] Bienvenida con foto de perfil y rol automático
- [x] Roles por botones
- [x] Tickets, sugerencias, encuestas y sorteos
- [x] `/confesar`: confesiones anónimas en un canal propio, con el autor en los registros
- [x] Cumpleaños y destacados
- [ ] Tarjeta de bienvenida diseñada (imagen generada)

## 4. Niveles y economía
- [x] XP por chat y voz, ranking y roles por nivel
- [x] Monedas ficticias, recompensa diaria, tienda de roles, apuestas y duelos

## 5. Gaming
- [x] `/armar`: buscar gente para jugar, con cupos
- [x] Equipos al azar y torneos
- [x] Estado del servidor de Minecraft
- [ ] LoL: rango, últimas partidas, ranking y avisos

## 6. Streaming
- [ ] Aviso de stream en Kick y Twitch
- [ ] Aviso de videos y clips nuevos

## 7. Voz y música
- [x] Salas de voz temporales
- [x] TTS: lee el chat en voz a quienes están en la llamada (`/tts`), con la voz colombiana de Salomé
- [x] TTS con ánimo: la voz cambia si el mensaje trae risa, pena o gritos
- ~~Soundboard~~: descartado, Discord ya tiene uno
- [x] Música (`/play` y los demás comandos de Rythm): música de YouTube, SoundCloud y Spotify, con cola, panel con botones, votación, rol DJ, efectos, favoritas e historial
- ~~Jams de Spotify~~: descartado, su API no los permite y las otras vías arriesgan las cuentas

## 8. Diversión
- [x] Trivia, ahorcado, gato e impostor
- [x] `/nsfw`: verdad o reto, yo nunca nunca, quién es más probable, qué prefieres, ruleta de castigos y confesiones anónimas, con cartas propias y nivel +18 en canales con restricción de edad
- [x] `/hitster` por equipos en un canal de voz, con los mazos de hitster.juakoo.xyz
- [x] `/ranking-hitster`: victorias y aciertos
- [x] Citas del servidor
- ~~Adivina la canción~~: descartado, Hitster ya lo cubre
- [ ] Memes y roast: van con la IA (sprint 9)

## 9. IA
- [ ] Chat al mencionar al bot
- [ ] `/resumen` de un canal
- [ ] Límite de uso por persona

## 10. Utilidades
- [x] Recordatorios, que se pueden repetir
- [x] Mensajes programados que se repiten
- [x] Clima, dólar, UF, euro y UTM
- ~~Eventos~~: descartado, Discord ya tiene eventos programados
- [ ] Traductor (el servidor ya tiene uno)

## 11. Panel web
- [ ] Configuración y estadísticas, con login de Discord
