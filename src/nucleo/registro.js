import { PermissionFlagsBits } from 'discord.js';

const NIVELES_VALIDOS = new Set(['todos', 'staff', 'admin']);

/** Reúne los módulos y revisa que no choquen entre ellos. */
export function crearRegistro(modulos, ajustes) {
  const comandos = new Map();
  const porId = new Map();

  for (const modulo of modulos) {
    if (porId.has(modulo.id)) throw new Error(`Módulo repetido: ${modulo.id}`);
    porId.set(modulo.id, modulo);
    for (const comando of modulo.comandos ?? []) {
      const { name } = comando.datos;
      if (comandos.has(name)) throw new Error(`Comando repetido: /${name}`);
      if (!NIVELES_VALIDOS.has(comando.nivel)) throw new Error(`/${name} no tiene un nivel válido`);
      if (comando.nivel === 'admin') {
        comando.datos.setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);
      }
      comandos.set(name, { ...comando, modulo });
    }
  }

  const activos = () => modulos.filter((m) => ajustes.moduloActivo(m));

  return {
    modulos,
    activos,
    modulo: (id) => porId.get(id),
    comando: (nombre) => comandos.get(nombre),
    comandosActivos: () => [...comandos.values()].filter((c) => ajustes.moduloActivo(c.modulo)),
    intents: () => [...new Set(modulos.flatMap((m) => m.intents ?? []))],
    partials: () => [...new Set(modulos.flatMap((m) => m.partials ?? []))],
    canales: () => modulos.flatMap((m) => m.canales ?? []),
    roles: () => modulos.flatMap((m) => m.roles ?? []),
  };
}
