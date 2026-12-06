const path = require('node:path');
const qrcode = require('qrcode-terminal');

let socket = null;
let conectado = false;

function resolverAuthDir() {
  const configurado = process.env.WHATSAPP_AUTH_DIR;
  if (!configurado) return path.join(__dirname, '../../data/whatsapp_auth');
  return path.resolve(__dirname, '../..', configurado);
}

async function iniciarWhatsapp() {
  // @whiskeysockets/baileys es un paquete ESM-only ("type": "module"): Node 22 lo
  // puede resolver con require() en runtime normal, pero el runtime de Jest no
  // soporta esa interop y revienta al cargar el módulo. Se requiere acá adentro,
  // en vez de al tope del archivo, para que ningún test (que nunca llama a esta
  // función) dispare esa carga.
  const {
    default: makeWASocket,
    useMultiFileAuthState,
    DisconnectReason,
    Browsers,
    fetchLatestWaWebVersion,
  } = require('@whiskeysockets/baileys');

  const { state, saveCreds } = await useMultiFileAuthState(resolverAuthDir());

  // WhatsApp rechaza (código 405) los clientes cuya versión de WA Web quedó vieja.
  // La versión que trae Baileys está hardcodeada en el paquete, así que se pide la
  // actual a web.whatsapp.com en cada arranque.
  let version;
  try {
    const resultado = await fetchLatestWaWebVersion({});
    version = resultado.version;
    console.log(`Usando WA Web v${version.join('.')} (isLatest: ${resultado.isLatest})`);
  } catch (error) {
    console.warn('No se pudo obtener la versión de WA Web, usando la default de Baileys:', error.message);
  }

  socket = makeWASocket({
    auth: state,
    ...(version && { version }),
    markOnlineOnConnect: false,
    connectTimeoutMs: 60000,
    defaultQueryTimeoutMs: 60000,
    browser: Browsers.ubuntu('Chrome'),
  });

  socket.ev.on('creds.update', saveCreds);

  socket.ev.on('connection.update', (actualizacion) => {
    const { connection, lastDisconnect, qr, isNewLogin } = actualizacion;

    console.log('[BOT DEBUG] connection.update:', { connection, hasQr: !!qr, isNewLogin });

    if (qr) {
      console.log('=== QR CODE GENERADO ===');
      qrcode.generate(qr, { small: true });
      console.log('Escaneá el código QR con WhatsApp: Settings → Linked Devices → Link a Device');
    }

    if (connection === 'open') {
      conectado = true;
      console.log('WhatsApp conectado');
      socket.ev.removeAllListeners('messages.upsert');
      const { registrarListenerBot } = require('../services/whatsappBotService');
      registrarListenerBot(socket);
    }

    if (connection === 'close') {
      conectado = false;
      const motivo = lastDisconnect?.error?.output?.statusCode;
      console.warn('WhatsApp desconectado, código:', motivo);

      // Con login por QR, `registered` queda en false; `me` es lo que indica que
      // el dispositivo ya está vinculado.
      const registrado = socket.authState.creds.registered || !!socket.authState.creds.me;

      if (motivo === DisconnectReason.loggedOut) {
        console.error('WhatsApp deslogueado. Borrá backend/data/whatsapp_auth y volvé a escanear el QR.');
        return;
      }

      // 515: WhatsApp lo manda justo después de vincular el QR y espera que el
      // cliente se reconecte con las credenciales nuevas.
      if (motivo === DisconnectReason.restartRequired) {
        console.log('Reinicio requerido tras vincular — reconectando...');
        iniciarWhatsapp().catch((error) => console.error('Error reconectando WhatsApp:', error.message));
        return;
      }

      if (!registrado) {
        console.log('Aún no registrado — esperando que escanees el QR. No se reconecta automáticamente.');
        return;
      }

      console.log('Reconectando en 5s...');
      setTimeout(() => {
        iniciarWhatsapp().catch((error) => console.error('Error reconectando WhatsApp:', error.message));
      }, 5000);
    }
  });
}

function obtenerEstadoConexion() {
  return conectado ? 'conectado' : 'desconectado';
}

async function enviarMensajeGrupo(jid, texto) {
  if (!socket || !conectado) {
    console.warn(`WhatsApp desconectado, no se pudo enviar mensaje a ${jid}`);
    return;
  }
  try {
    const metadata = await socket.groupMetadata(jid);
    const mentions = metadata.participants.map((participante) => participante.id);
    await socket.sendMessage(jid, { text: texto, mentions });
  } catch (error) {
    console.error(`Error enviando mensaje de WhatsApp a ${jid}:`, error.message);
  }
}

async function listarGruposDisponibles() {
  if (!socket || !conectado) return [];
  const grupos = await socket.groupFetchAllParticipating();
  return Object.values(grupos).map((grupo) => ({ jid: grupo.id, nombre: grupo.subject }));
}

function obtenerSocket() {
  return socket;
}

async function enviarMensajeDirecto(jid, texto) {
  if (!socket || !conectado) {
    console.warn(`WhatsApp desconectado, no se pudo enviar mensaje directo a ${jid}`);
    return;
  }
  try {
    await socket.sendMessage(jid, { text: texto });
  } catch (error) {
    console.error(`Error enviando mensaje directo a ${jid}:`, error.message);
  }
}

module.exports = { iniciarWhatsapp, obtenerEstadoConexion, enviarMensajeGrupo, listarGruposDisponibles, obtenerSocket, enviarMensajeDirecto };
