import enviar, { recibirEnvio } from './enviar.js';

export default {
  id: 'mensajes',
  nombre: 'Mensajes',
  descripcion: 'Enviar mensajes a uno o varios canales como el bot',
  comandos: [enviar],
  componentes: { enviar: recibirEnvio },
};
