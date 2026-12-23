import { clima, indicadores } from './consultas.js';
import minecraft from './minecraft.js';
import {
  editar, enviarProgramados, programar, recibirEdicion, recibirProgramado,
} from './programados.js';
import recordar, { enviarRecordatorios } from './recordatorios.js';

export default {
  id: 'utilidades',
  nombre: 'Utilidades',
  descripcion: 'Recordatorios, mensajes programados, clima, dólar, UF y Minecraft',
  comandos: [recordar, programar, editar, indicadores, clima, minecraft],
  componentes: { programar: recibirProgramado, editar: recibirEdicion },
  tareas: [
    { nombre: 'recordatorios', cada: 20_000, ejecutar: enviarRecordatorios },
    { nombre: 'mensajes programados', cada: 20_000, ejecutar: enviarProgramados },
  ],
};
