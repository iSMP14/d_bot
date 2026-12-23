/** Corre las tareas periódicas de los módulos activos. Una tarea nunca se pisa con ella misma. */
export function iniciarTareas(ctx, modulos) {
  const relojes = [];
  for (const modulo of modulos) {
    for (const { nombre, cada, ejecutar } of modulo.tareas ?? []) {
      let corriendo = false;
      const correr = async () => {
        if (corriendo || !ctx.client.isReady() || !ctx.ajustes.moduloActivo(modulo)) return;
        const guild = ctx.client.guilds.cache.get(ctx.guildId);
        if (!guild) return;
        corriendo = true;
        try {
          await ejecutar(ctx, guild);
        } catch (err) {
          ctx.log.error({ err, modulo: modulo.id, tarea: nombre }, 'Falló una tarea');
        } finally {
          corriendo = false;
        }
      };
      relojes.push(setInterval(correr, cada));
    }
  }
  return () => relojes.forEach(clearInterval);
}
