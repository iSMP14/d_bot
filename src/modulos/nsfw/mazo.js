// Cartas incluidas. Sin fotos, sin retos peligrosos, sin meter a gente que no está jugando y sin contenido explícito.
export const TIPOS = {
  verdad: 'Verdad', reto: 'Reto', nunca: 'Yo nunca nunca', probable: '¿Quién es más probable que...?',
  prefiere: '¿Qué prefieres?', castigo: 'Ruleta de castigos',
};
export const NIVELES = { tranqui: 'Tranqui', picante: 'Picante', mas18: '+18' };

export default {
  verdad: {
    tranqui: [
      '¿Cuál ha sido tu peor plancha?', '¿Qué canción escuchas a escondidas?', '¿Qué es lo más flojo que has hecho esta semana?',
      '¿A quién del grupo le pedirías ayuda en una emergencia y por qué?', '¿Qué mentira chica dices siempre?',
      '¿Qué fue lo último que buscaste en internet?', '¿Qué compra te arrepientes de haber hecho?', '¿Cuál es tu manía más rara?',
      '¿Qué primera impresión tuviste de alguien que esté jugando?', '¿Qué juego finges que te gusta?',
      '¿Qué serie dejaste a medias y dices que terminaste?', '¿Cuál es el apodo más vergonzoso que has tenido?',
    ],
    picante: [
      '¿Qué es lo primero en que te fijas cuando alguien te gusta?', '¿Cuál ha sido tu peor cita?', '¿Le has revisado el celular a alguien?',
      '¿Te ha gustado alguien de este servidor?', '¿Qué es lo más cursi que has hecho por amor?', '¿Has vuelto con un ex? ¿Valió la pena?',
      '¿Cuál es tu frase para jotear?', '¿Qué te hace perder el interés al tiro?', '¿Cuánto es lo más que te has demorado en responder a propósito?',
      '¿Has salido con dos personas en la misma semana?', '¿Cuál es el beso que más recuerdas?', '¿Quién de los que juegan tiene la mejor voz?',
    ],
    mas18: [
      '¿Cuál es tu fantasía más confesable?', '¿Cuál es el lugar más raro donde lo has hecho?', '¿Qué es lo que más te prende de una persona?',
      '¿Has tenido un encuentro del que te arrepentiste al otro día?', '¿Luz prendida o apagada? Explica.', '¿Qué fue lo más incómodo que te pasó en la intimidad?',
      '¿Has mandado un mensaje subido de tono a la persona equivocada?', '¿Qué te gustaría probar y todavía no te atreves?',
      '¿Amigos con ventaja: sí o no? ¿Por qué?', '¿Cuál es tu mejor historia de una sola noche?', '¿Qué canción pondrías para crear ambiente?',
      '¿Mañana, tarde o noche?',
    ],
  },
  reto: {
    tranqui: [
      'Habla como relator de fútbol durante dos turnos.', 'Di un trabalenguas tres veces seguidas sin equivocarte.', 'Escribe en el chat sin usar la letra "a" hasta tu próximo turno.',
      'Imita a alguien del grupo hasta que adivinen quién es.', 'Canta el coro de la última canción que escuchaste.', 'Cuenta un chiste. Si nadie se ríe, cuenta otro.',
      'Defiende durante un minuto que la piña en la pizza es obligatoria.', 'Habla con acento de otro país hasta tu próximo turno.',
      'Dile algo bueno a cada persona que está jugando.', 'Describe tu día como si fuera el tráiler de una película.',
      'Haz el sonido de tres animales y que el grupo adivine.', 'Vende por un minuto el objeto que tengas más cerca.',
    ],
    picante: [
      'Dile un piropo a alguien que esté jugando.', 'Lee tu último mensaje enviado con voz sensual.', 'Inventa una declaración de amor para alguien del juego.',
      'Cuenta tu peor intento de conquista.', 'Haz tu mejor mirada coqueta a la cámara, si la tienes prendida. Si no, descríbela.',
      'Escribe en el chat una frase para jotear y que el grupo le ponga nota.', 'Habla en susurros hasta tu próximo turno.',
      'Ordena a los que juegan según quién sería mejor cita.', 'Describe a tu tipo ideal sin decir nada físico.', 'Lee una receta como si fuera un audiolibro romántico.',
      'Deja que el grupo te haga una pregunta y responde con la verdad.', 'Dedícale una canción a alguien que esté jugando.',
    ],
    mas18: [
      'Describe tu noche ideal sin usar palabras explícitas.', 'Escribe el comienzo de una historia hot en tres líneas.', 'Lee el pronóstico del tiempo con tu voz más provocadora.',
      'Di tres cosas que te prenden y una que te apaga.', 'Inventa el nombre y la sinopsis de una película para adultos sobre el grupo, sin nombrar a nadie.',
      'Responde con la verdad la próxima pregunta +18 que te haga el grupo.', 'Haz tu mejor gemido falso, o el más ridículo que puedas.',
      'Explica una posición usando solo términos de deporte.', 'Cuenta una anécdota hot sin decir nombres.', 'Haz una reseña con estrellas de tu última cita.',
      'Convence al grupo de que besas bien en 30 segundos.', 'Di "ven a la cama" en tres idiomas o acentos distintos.',
    ],
  },
  nunca: {
    tranqui: [
      'Yo nunca nunca me he quedado dormido en una clase o reunión.', 'Yo nunca nunca he fingido que se me cortó la llamada.', 'Yo nunca nunca he llorado con una película animada.',
      'Yo nunca nunca me he comido algo que se cayó al suelo.', 'Yo nunca nunca he culpado al lag por jugar mal.', 'Yo nunca nunca he saludado a alguien que no me saludaba a mí.',
      'Yo nunca nunca he mandado un audio de más de cinco minutos.', 'Yo nunca nunca he inventado una excusa para no salir.', 'Yo nunca nunca he hablado mal de alguien en el chat equivocado.',
      'Yo nunca nunca he roto algo y me he hecho el loco.', 'Yo nunca nunca he pasado la noche completa jugando.', 'Yo nunca nunca he olvidado el cumpleaños de un amigo.',
    ],
    picante: [
      'Yo nunca nunca le he dado like a una foto antigua por error.', 'Yo nunca nunca he stalkeado a un ex.', 'Yo nunca nunca he besado a alguien de quien no sabía el nombre.',
      'Yo nunca nunca he tenido algo con un amigo.', 'Yo nunca nunca he mandado un mensaje de madrugada del que me arrepentí.', 'Yo nunca nunca he usado una app de citas.',
      'Yo nunca nunca he dejado en visto a alguien que me gustaba.', 'Yo nunca nunca me he enamorado de alguien por internet.', 'Yo nunca nunca he besado a dos personas la misma noche.',
      'Yo nunca nunca he mirado con otros ojos a la pareja de un amigo.', 'Yo nunca nunca he ido a una cita por la comida.', 'Yo nunca nunca he sentido algo por alguien de este servidor.',
    ],
    mas18: [
      'Yo nunca nunca he tenido algo de una sola noche.', 'Yo nunca nunca lo he hecho en un auto.', 'Yo nunca nunca he fingido un orgasmo.',
      'Yo nunca nunca he tenido amigos con ventaja.', 'Yo nunca nunca he sexteado.', 'Yo nunca nunca lo he hecho con gente en la pieza de al lado.',
      'Yo nunca nunca he usado un juguete.', 'Yo nunca nunca me he tenido que esconder o vestir a la rápida.', 'Yo nunca nunca lo he hecho en la playa.',
      'Yo nunca nunca he hecho un trío.', 'Yo nunca nunca lo he hecho con alguien que conocí ese mismo día.', 'Yo nunca nunca he dicho otro nombre en mal momento.',
    ],
  },
  probable: {
    tranqui: [
      'llegue tarde a su propio matrimonio', 'se vuelva famoso por algo ridículo', 'sobreviva a un apocalipsis zombi', 'se pierda con el GPS prendido', 'se gaste el sueldo en skins',
      'adopte diez gatos', 'se quede dormido en una fiesta', 'gane un reality', 'llore con un comercial', 'queme el arroz', 'se ría en un momento serio', 'termine viviendo en otro país',
    ],
    picante: [
      'vuelva con su ex', 'se enamore en la primera cita', 'le escriba a su ex esta noche', 'tenga una cuenta secreta', 'se case primero', 'conquiste a alguien solo con memes',
      'se agarre a alguien en un carrete', 'deje a alguien en visto por meses', 'tenga a más de una persona interesada ahora', 'se ponga celoso por un like', 'se tatúe el nombre de su pareja', 'termine con alguien del servidor',
    ],
    mas18: [
      'tenga la historia más hot que no ha contado', 'haga un trío', 'tenga un cajón con juguetes', 'sextee en horario de trabajo', 'lo haga en un lugar público', 'tenga la lista más larga',
      'mande un mensaje hot al grupo equivocado', 'tenga una fantasía que nos sorprendería a todos', 'proponga algo raro en la primera noche', 'despierte a los vecinos', 'se duerma en el mejor momento', 'abra una cuenta de contenido para adultos',
    ],
  },
  // Las dos opciones van separadas por |.
  prefiere: {
    tranqui: [
      'Volar | Ser invisible', 'No tener internet un mes | No comer completos nunca más', 'Vivir en la playa | Vivir en la montaña',
      'Saber todos los idiomas | Tocar todos los instrumentos', 'Ser siempre el que llega tarde | Ser siempre el que espera',
      'Jugar solo en ping 200 | Jugar con un teclado sin la W', 'Viajar al pasado | Viajar al futuro', 'Tener un dragón | Ser un dragón',
      'Leer mentes | Ver el futuro', 'Perder el celular | Perder la billetera', 'Verano todo el año | Invierno todo el año',
      'Que tu historial de búsqueda sea público | Que tus audios sean públicos',
    ],
    picante: [
      'Que tu ex lea tus chats | Que tu mamá lea tus chats', 'Una cita perfecta y nunca más | Diez citas mediocres',
      'Que te dejen en visto | Que te respondan con "jaja"', 'Besar sin saber besar | Que te besen sin saber besar',
      'Salir con alguien muy celoso | Salir con alguien que nunca te pesca', 'Una relación a distancia | Vivir juntos al mes',
      'Que te pillen stalkeando | Pillar a alguien stalkeándote', 'Declararte tú | Esperar que se declaren',
      'Primera cita en el cine | Primera cita en un carrete', 'Leer los mensajes de tu pareja | Que tu pareja lea los tuyos',
      'Volver con tu ex | Quedarte soltero un año', 'Que tu crush vea tu peor foto | Que escuche tu peor audio',
    ],
    mas18: [
      'Luz prendida | Luz apagada', 'Mañanero | Trasnoche', 'Hablar mucho | Silencio total', 'Lento y romántico | Rápido y salvaje',
      'Solo besos por un mes | Nada de besos por un mes', 'Hacerlo en la playa | Hacerlo en un auto', 'Dominar | Que te dominen',
      'Amigos con ventaja | Una sola noche con un desconocido', 'Que te escuchen los vecinos | Que te escuchen tus papás',
      'Contarle todo a tus amigos | No contarle nada a nadie', 'Un trío | Nunca uno', 'Con música | Sin música',
    ],
  },
  // Castigos chicos: se cumplen en el chat o en la llamada y siempre se pueden pasar.
  castigo: {
    tranqui: [
      'Cambia tu apodo en el servidor por el que elija el grupo hasta que termine la partida.', 'Escribe solo con mayúsculas hasta tu próximo turno.',
      'Habla en tercera persona hasta tu próximo turno.', 'Termina cada mensaje con "uwu" hasta que termine la ronda.',
      'Cuenta tu momento más vergonzoso del colegio.', 'Manda al chat el último sticker o emoji que usaste.', 'Di tres cosas buenas de quien juega a tu derecha en la lista.',
      'Canta el cumpleaños feliz con la voz más grave que puedas.', 'Escribe un poema de cuatro líneas sobre el servidor.',
      'Imita a un locutor de radio presentando al siguiente que juega.', 'Habla solo con preguntas hasta tu próximo turno.', 'Haz tu mejor risa malvada.',
    ],
    picante: [
      'Dile a alguien del grupo qué es lo que más te gusta de su voz.', 'Lee en voz alta la última conversación que tuviste con tu crush (solo una línea).',
      'Cuenta la última vez que te gustó alguien.', 'Ponle nota del 1 al 7 a tu última cita.', 'Escribe tu mejor frase para jotear y dísela a quien elija el grupo.',
      'Cuéntale al grupo cuál es tu tipo, con detalles.', 'Di el nombre de tu primer crush.', 'Muestra el último emoji que le mandaste a alguien que te gusta.',
      'Describe tu primera cita como si fuera una película de terror.', 'Responde con la verdad: ¿a quién le escribiste último anoche?',
      'Haz una declaración de amor dramática al objeto que tengas más cerca.', 'Di qué apodo cariñoso odias.',
    ],
    mas18: [
      'Cuenta tu peor experiencia en la cama, sin nombres.', 'Di tu fantasía en cinco palabras.', 'Describe tu última vez con un solo emoji y explícalo.',
      'Di en qué lugar raro te gustaría hacerlo.', 'Lee el último mensaje que te mandaron con voz de película para adultos.',
      'Ponle nota a tu última noche, con justificación.', 'Di qué es lo más atrevido que has buscado en internet.', 'Cuenta qué te pone nervioso en la intimidad.',
      'Di cuál es tu parte favorita del cuerpo de otra persona.', 'Describe tu ropa interior de hoy como si fuera un producto de lujo.',
      'Responde con la verdad la pregunta +18 que elija el grupo.', 'Haz tu mejor imitación de una escena de película romántica.',
    ],
  },
};
