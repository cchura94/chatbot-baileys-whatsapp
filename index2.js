const {
    default: makeWASocket,
    useMultiFileAuthState,
    fetchLatestBaileysVersion,
    DisconnectReason,
    delay
} = require("baileys");

const QRCode = require("qrcode");

// ===============================
// CONTEXTO USUARIO
// ===============================
const userContext = {};

// ===============================
// CONEXION WHATSAPP
// ===============================
async function conectarWhatsapp() {

    const WA_VERSION_OLD = [2, 300, 1015901307];

    let waVersion = WA_VERSION_OLD;

    try {
        const { version } = await fetchLatestBaileysVersion();
        waVersion = version;
    } catch (error) {
        console.log("Error obteniendo versión");
    }

    const { state, saveCreds } = await useMultiFileAuthState("auth_info_baileys");

    const sock = makeWASocket({
        auth: state,
        version: waVersion
    });

    sock.ev.on("creds.update", saveCreds);

    // ===============================
    // CONEXION
    // ===============================
    sock.ev.on("connection.update", async (update) => {

        const { connection, lastDisconnect, qr } = update;

        if (connection === "close") {

            const reconnect =
                lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;

            if (reconnect) {
                conectarWhatsapp();
            }

        } else if (connection === "open") {
            console.log("✅ BOT CONECTADO");
        }

        if (qr) {
            console.log(await QRCode.toString(qr, {
                type: "terminal",
                small: true
            }));
        }

    });

    // ===============================
    // MENSAJES
    // ===============================
    sock.ev.on("messages.upsert", async (event) => {

        for (const m of event.messages) {

            const id = m.key.remoteJid || "";

            if (
                event.type !== "notify" ||
                m.key.fromMe ||
                id.includes("@g.us") ||
                id.includes("@broadcast")
            ) {
                return;
            }

            // ===============================
            // TEXTO MENSAJE
            // ===============================
            const mensaje =
                m.message?.conversation ||
                m.message?.extendedTextMessage?.text ||
                "";

            const texto = mensaje.trim();

            const nombre = m.pushName || "Usuario";

            await sock.readMessages([m.key]);

            await delay(500);

            await sock.sendPresenceUpdate("composing", id);

            await delay(1500);

            await sock.sendPresenceUpdate("paused", id);

            // ===============================
            // NUEVO USUARIO
            // ===============================
            if (!userContext[id]) {

                userContext[id] = {
                    menuActual: "main",
                    agendando: false,
                    pasoCita: 0,
                    cita: {}
                };

                await sock.sendMessage(id, {
                    text:
                        `👋 Hola *${nombre}*\n\n` +
                        `Bienvenido(a) a *Clínica Salud Integral* 🏥\n\n` +
                        `Será un gusto ayudarte 😊`
                });

                await enviarMenu(sock, id, "main");
                return;
            }

            // ===============================
            // CONTEXTO USUARIO
            // ===============================
            const contexto = userContext[id];

            // ===============================
            // AGENDANDO CITA
            // ===============================
            if (contexto.agendando) {

                await flujoAgendamiento(sock, id, texto);
                return;
            }

            // ===============================
            // MENU ACTUAL
            // ===============================
            const menuActual = contexto.menuActual;

            const menu = menuData[menuActual];

            const opcionSeleccionada = menu.opciones[texto];

            // ===============================
            // OPCION EXISTE
            // ===============================
            if (opcionSeleccionada) {

                // RESPUESTA
                if (opcionSeleccionada.respuesta) {

                    await sock.sendMessage(
                        id,
                        opcionSeleccionada.respuesta.msg
                    );
                }

                // SUBMENU
                if (opcionSeleccionada.submenu) {

                    contexto.menuActual =
                        opcionSeleccionada.submenu;

                    await enviarMenu(
                        sock,
                        id,
                        opcionSeleccionada.submenu
                    );
                }

                // INICIAR CITA
                if (opcionSeleccionada.accion === "agendar_cita") {

                    contexto.agendando = true;

                    contexto.pasoCita = 1;

                    contexto.cita = {};

                    await sock.sendMessage(id, {
                        text:
                            "📝 *AGENDAMIENTO DE CITA*\n\n" +
                            "Por favor escribe tu *nombre completo* 👤"
                    });
                }

            } else {

                await sock.sendMessage(id, {
                    text:
                        "⚠️ Opción no válida.\n\n" +
                        "Por favor selecciona una opción del menú."
                });

                await enviarMenu(sock, id, menuActual);
            }

        }

    });

}

conectarWhatsapp();

// ===================================
// FLUJO AGENDAR CITA
// ===================================
async function flujoAgendamiento(sock, id, texto) {

    const contexto = userContext[id];

    // PASO 1
    if (contexto.pasoCita === 1) {

        contexto.cita.nombre = texto;

        contexto.pasoCita = 2;

        await sock.sendMessage(id, {
            text:
                "📱 Ahora escribe tu *número de celular*"
        });

        return;
    }

    // PASO 2
    if (contexto.pasoCita === 2) {

        contexto.cita.telefono = texto;

        contexto.pasoCita = 3;

        await sock.sendMessage(id, {
            text:
                "🩺 Indica la *especialidad médica*:\n\n" +
                "1️⃣ Medicina General\n" +
                "2️⃣ Pediatría\n" +
                "3️⃣ Cardiología\n" +
                "4️⃣ Ginecología"
        });

        return;
    }

    // PASO 3
    if (contexto.pasoCita === 3) {

        let especialidad = "";

        switch (texto) {

            case "1":
                especialidad = "Medicina General";
                break;

            case "2":
                especialidad = "Pediatría";
                break;

            case "3":
                especialidad = "Cardiología";
                break;

            case "4":
                especialidad = "Ginecología";
                break;

            default:

                await sock.sendMessage(id, {
                    text:
                        "⚠️ Selecciona una especialidad válida."
                });

                return;
        }

        contexto.cita.especialidad = especialidad;

        contexto.pasoCita = 4;

        await sock.sendMessage(id, {
            text:
                "📅 Escribe la *fecha* de la cita\n\n" +
                "Ejemplo: 25/06/2026"
        });

        return;
    }

    // PASO 4
    if (contexto.pasoCita === 4) {

        contexto.cita.fecha = texto;

        contexto.pasoCita = 5;

        await sock.sendMessage(id, {
            text:
                "⏰ Escribe la *hora* de la cita\n\n" +
                "Ejemplo: 15:30"
        });

        return;
    }

    // PASO 5
    if (contexto.pasoCita === 5) {

        contexto.cita.hora = texto;

        const cita = contexto.cita;

        // FINALIZAR
        await sock.sendMessage(id, {
            text:
                "✅ *CITA AGENDADA CORRECTAMENTE*\n\n" +

                `👤 Nombre: ${cita.nombre}\n` +
                `📱 Celular: ${cita.telefono}\n` +
                `🩺 Especialidad: ${cita.especialidad}\n` +
                `📅 Fecha: ${cita.fecha}\n` +
                `⏰ Hora: ${cita.hora}\n\n` +

                "📌 Nuestro personal confirmará tu cita en breve."
        });

        // RESETEAR
        contexto.agendando = false;
        contexto.pasoCita = 0;
        contexto.cita = {};
        contexto.menuActual = "main";

        // VOLVER MENU
        await enviarMenu(sock, id, "main");
    }

}

// ===================================
// ENVIAR MENU
// ===================================
async function enviarMenu(sock, numero, menuKey) {

    const menu = menuData[menuKey];

    const optionText = Object.entries(menu.opciones)
        .map(([key, option]) =>
            `👉 *${key}* : ${option.text}`
        )
        .join("\n");

    const menuMensaje =
        `${menu.mensaje}\n\n` +
        `${optionText}\n\n` +
        `✍️ Responde con una opción`;

    await sock.sendMessage(numero, {
        text: menuMensaje
    });

}

// ===================================
// MENUS
// ===================================
const menuData = {

    main: {

        mensaje:
            "🏥 *CLÍNICA SALUD INTEGRAL*\n\n" +
            "Bienvenido(a) 😊\n" +
            "Selecciona una opción:",

        opciones: {

            A: {
                text: "🩺 Especialidades Médicas",
                submenu: "especialidades"
            },

            B: {
                text: "📅 Agendar Cita",
                accion: "agendar_cita"
            },

            C: {
                text: "🕒 Horarios de Atención",
                respuesta: {
                    tipo: "text",
                    msg: {
                        text:
                            "🕒 *HORARIOS*\n\n" +
                            "📅 Lunes a Viernes\n" +
                            "⏰ 08:00 am - 20:00 pm\n\n" +
                            "📅 Sábados\n" +
                            "⏰ 08:00 am - 14:00 pm"
                    }
                }
            },

            D: {
                text: "📍 Ubicación",
                respuesta: {
                    tipo: "location",
                    msg: {
                        location: {
                            degreesLatitude: -16.5000,
                            degreesLongitude: -68.1500,
                            name: "Clínica Salud Integral",
                            address: "Av. Principal #456, La Paz - Bolivia"
                        }
                    }
                }
            }

        }

    },

    especialidades: {

        mensaje:
            "🩺 *NUESTRAS ESPECIALIDADES*",

        opciones: {

            1: {
                text: "👨‍⚕️ Medicina General",
                respuesta: {
                    tipo: "text",
                    msg: {
                        text:
                            "👨‍⚕️ Atención médica general para niños y adultos."
                    }
                }
            },

            2: {
                text: "❤️ Cardiología",
                respuesta: {
                    tipo: "text",
                    msg: {
                        text:
                            "❤️ Diagnóstico y tratamiento cardiovascular."
                    }
                }
            },

            3: {
                text: "👶 Pediatría",
                respuesta: {
                    tipo: "text",
                    msg: {
                        text:
                            "👶 Atención médica infantil especializada."
                    }
                }
            },

            4: {
                text: "🤰 Ginecología",
                respuesta: {
                    tipo: "text",
                    msg: {
                        text:
                            "🤰 Control y salud integral femenina."
                    }
                }
            },

            5: {
                text: "⬅️ Volver",
                submenu: "main"
            }

        }

    }

};