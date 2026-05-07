const { default: makeWASocket, useMultiFileAuthState, fetchLatestBaileysVersion, DisconnectReason, delay } = require("baileys");
const QRCode = require("qrcode");


const userContext = {};

async function conectarWhatsapp(){

    const WA_VERSION_OLD = [2, 300, 1032141294];

    let waVersion = WA_VERSION_OLD;

    try {
        const {version} = await fetchLatestBaileysVersion();
        waVersion = version;
    } catch (error) {
        console-log("Error al obtener la version");
    }

    const { state, saveCreds } = await useMultiFileAuthState("auth_info_baileys")
    
    const sock = makeWASocket({
        auth: state,
        version: waVersion
    });

    sock.ev.on("creds.update", saveCreds);

    // conexion + qr
    sock.ev.on("connection.update", async (update) =>{
        const { connection, lastDisconnect, qr } = update;

        if(connection === 'close'){
            const puedeConectarse = lastDisconnect.error?.output?.statusCode != DisconnectReason.loggedOut;
            if(puedeConectarse){
                conectarWhatsapp()
            }
        }else if(connection === "open"){
            console.log("CONEXION ABIERTA");
        }

        if(qr){
            console.log(await QRCode.toString(qr, {type: 'terminal', small: true}));
        }

    });


    // recibir mensajes y enviar mensajes de whatsapp

    sock.ev.on("messages.upsert", async (event) => {

        for(const m of event.messages){
            console.log(m);
            const id = m.key.remoteJidAlt || m.key.remoteJid || "";

            if(event.type != 'notify' || m.key.fromMe || id.includes("@g.us") || id.includes("@broadcast")){
                return true;
            }

            // recibir el mensaje
            const mensaje = m.message?.conversation || m.message?.extendedTextMessage?.text;
            const nombre = m.pushName;
            // Leer Mensaje
            await sock.readMessages([m.key]);
            
            await delay(100);
            // escribiendo...
            await sock.sendPresenceUpdate("composing", id);
            await delay(3000);
            await sock.sendPresenceUpdate("paused", id);

            // await sock.sendMessage(id, {text: "Hola "+ nombre +", soy un Bot. *saludos*"});

            if(!userContext[id]){
                userContext[id] = {menuActual: "main"};
                enviarMenu(sock, id, "main");
                return;
            }

            const menuActual = userContext[id].menuActual;
            const menu = menuData[menuActual];

            const opcionSeleccionada = menu.opciones[mensaje];

            if(opcionSeleccionada){
                if(opcionSeleccionada.respuesta){
                    const msg = opcionSeleccionada.respuesta.msg;
                    await sock.sendMessage(id, msg);
                }
                if(opcionSeleccionada.submenu){
                    userContext[id].menuActual = opcionSeleccionada.submenu;
                    enviarMenu(sock, id, opcionSeleccionada.submenu);
                }
            }else{

            }
         


            
            
            return true;
        }


    })




}

conectarWhatsapp();


async function enviarMenu(sock, numero, menuKey){
    const menu = menuData[menuKey];

    const optionText = Object.entries(menu.opciones)
                                .map(([key, option]) => `- 👉*${key}*: ${option.text}`)
                                .join("\n");
    const menuMensaje = `${menu.mensaje}\n\n${optionText}\n\n> *Elige un opción*`;

    await sock.sendMessage(numero, {text: menuMensaje});
}

const menuData = {
    main: {
        mensaje: "👋 ¡Hola! Bienvenid@ a *Trajes Típicos Andinos* 🧵✨\n\nSelecciona una opción del menú y te enviaremos la información 📲",
        opciones: {
            A: {
                text: "🛍️ Venta de Trajes",
                submenu: "venta"
            },
            B: {
                text: "🎭 Alquiler de Trajes",
                submenu: "alquiler"
            },
            C: {
                text: "📸 Ver Catálogo",
                submenu: "catalogo"
            },
            D: {
                text: "📍 Nuestra Ubicación",
                respuesta: {
                    tipo: "location",
                    msg: {
                        location: {
                            degreesLatitude: -16.5000,
                            degreesLongitude: -68.1500,
                            name: "Trajes Típicos Andinos",
                            address: "Av. Comercio #123, La Paz - Bolivia"
                        }
                    }
                }
            },
            E: {
                text: "🕒 Horarios de Atención",
                respuesta: {
                    tipo: "image",
                    msg: {
                        image: {
                            url: "https://iicca.edu.bo/wp-content/uploads/2025/02/Post-para-instagram-horario-moderno-azul-1.png"
                        },
                        caption: "🕒 Nuestros horarios de atención:\n\n📅 Lunes a Sábado\n⏰ 09:00 am - 08:00 pm\n\n⚠️ Atención previa reserva para alquileres."
                    }
                }
            }
        }
    },

    venta: {
        mensaje: "🛍️ *VENTA DE TRAJES TÍPICOS*\n\nSelecciona una categoría 👇",
        opciones: {
            1: {
                text: "👩 Trajes para Dama",
                submenu: "venta_dama"
            },
            2: {
                text: "👨 Trajes para Varón",
                submenu: "venta_varon"
            },
            3: {
                text: "🧒 Trajes para Niños",
                submenu: "venta_ninos"
            },
            4: {
                text: "⬅️ Volver al Menú",
                submenu: "main"
            }
        }
    },

    venta_dama: {
        mensaje: "👗 *Trajes Típicos para Dama*\n\nSelecciona una opción:",
        opciones: {
            1: {
                text: "💃 Traje de Cholita Paceña",
                respuesta: {
                    tipo: "image",
                    msg: {
                        image: {
                            url: "https://iicca.edu.bo/wp-content/uploads/2025/02/Post-para-instagram-horario-moderno-azul-1.png"
                        },
                        caption: "✨ Traje de Cholita Paceña\n💰 Precio desde: Bs. 850\n📦 Incluye sombrero y manta."
                    }
                }
            },
            2: {
                text: "🌸 Traje de Caporal",
                respuesta: {
                    tipo: "image",
                    msg: {
                        image: {
                            url: "./Media/mi-imagen.png"
                        },
                        caption: "✨ Traje de Caporal para dama\n💰 Precio desde: Bs. 650"
                    }
                }
            },
            3: {
                text: "⬅️ Volver",
                submenu: "venta"
            }
        }
    },

    venta_varon: {
        mensaje: "🤵 *Trajes Típicos para Varón*\n\nSelecciona una opción:",
        opciones: {
            1: {
                text: "🕺 Traje de Morenada",
                respuesta: {
                    tipo: "image",
                    msg: {
                        image: {
                            url: "https://iicca.edu.bo/wp-content/uploads/2025/02/Post-para-instagram-horario-moderno-azul-1.png"
                        },
                        caption: "✨ Traje de Morenada\n💰 Precio desde: Bs. 1200"
                    }
                }
            },
            2: {
                text: "🔥 Traje de Tinku",
                respuesta: {
                    tipo: "image",
                    msg: {
                        image: {
                            url: "https://iicca.edu.bo/wp-content/uploads/2025/02/Post-para-instagram-horario-moderno-azul-1.png"
                        },
                        caption: "✨ Traje de Tinku\n💰 Precio desde: Bs. 700"
                    }
                }
            },
            3: {
                text: "⬅️ Volver",
                submenu: "venta"
            }
        }
    },

    venta_ninos: {
        mensaje: "🧒 *Trajes para Niños*\n\nSelecciona una opción:",
        opciones: {
            1: {
                text: "🎉 Trajes Infantiles",
                respuesta: {
                    tipo: "text",
                    msg: {
                        text: "👦👧 Contamos con trajes infantiles de:\n\n• Caporal\n• Morenada\n• Tinku\n• Diablada\n\n💰 Precios desde Bs. 250"
                    }
                }
            },
            2: {
                text: "⬅️ Volver",
                submenu: "venta"
            }
        }
    },

    alquiler: {
        mensaje: "🎭 *ALQUILER DE TRAJES*\n\nSelecciona una opción 👇",
        opciones: {
            1: {
                text: "💃 Alquiler para Damas",
                submenu: "alq_dama"
            },
            2: {
                text: "🕺 Alquiler para Varones",
                submenu: "alq_varon"
            },
            3: {
                text: "👨‍👩‍👧‍👦 Paquetes Grupales",
                respuesta: {
                    tipo: "text",
                    msg: {
                        text: "🎉 Tenemos descuentos especiales para grupos y fraternidades.\n\n📲 Consulta disponibilidad y precios."
                    }
                }
            },
            4: {
                text: "⬅️ Volver al Menú",
                submenu: "main"
            }
        }
    },

    alq_dama: {
        mensaje: "👗 *Alquiler de Trajes para Dama*",
        opciones: {
            1: {
                text: "🌟 Ver Precios",
                respuesta: {
                    tipo: "text",
                    msg: {
                        text: "💰 Precios de alquiler:\n\n• Caporal: Bs. 180\n• Morenada: Bs. 250\n• Tinku: Bs. 150"
                    }
                }
            },
            2: {
                text: "📅 Reservar Traje",
                respuesta: {
                    tipo: "text",
                    msg: {
                        text: "📲 Para reservar envíanos:\n\n✅ Nombre\n✅ Fecha del evento\n✅ Tipo de traje\n✅ Talla"
                    }
                }
            },
            3: {
                text: "⬅️ Volver",
                submenu: "alquiler"
            }
        }
    },

    alq_varon: {
        mensaje: "🤵 *Alquiler de Trajes para Varón*",
        opciones: {
            1: {
                text: "🔥 Ver Precios",
                respuesta: {
                    tipo: "text",
                    msg: {
                        text: "💰 Precios de alquiler:\n\n• Morenada: Bs. 280\n• Diablada: Bs. 320\n• Tinku: Bs. 170"
                    }
                }
            },
            2: {
                text: "📦 ¿Qué incluye?",
                respuesta: {
                    tipo: "text",
                    msg: {
                        text: "📦 El alquiler incluye:\n\n✅ Traje completo\n✅ Accesorios\n✅ Máscara (según modelo)\n✅ Limpieza"
                    }
                }
            },
            3: {
                text: "⬅️ Volver",
                submenu: "alquiler"
            }
        }
    },

    catalogo: {
        mensaje: "📸 *CATÁLOGO DIGITAL*",
        opciones: {
            1: {
                text: "📄 Descargar Catálogo PDF",
                respuesta: {
                    tipo: "document",
                    msg: {
                        document: {
                            url: "https://proyectanda.com/Catalogo_Proyectanda-Imprenta_Digital.pdf"
                        }
                    }
                }
            },
            2: {
                text: "📷 Ver Fotos",
                respuesta: {
                    tipo: "image",
                    msg: {
                        image: {
                            url: "https://iicca.edu.bo/wp-content/uploads/2025/02/Post-para-instagram-horario-moderno-azul-1.png"
                        },
                        caption: "✨ Algunos de nuestros trajes disponibles."
                    }
                }
            },
            3: {
                text: "⬅️ Volver al Menú",
                submenu: "main"
            }
        }
    }
}
/*
const menuData = {
    main: {
        mensaje: "Hola, 👋 Bienvenid@ a *miBot*. Seleciona una *Opción* que te interesa y te enviaremos la información",
        opciones: {
            A: {
                text: "Nuestros Servicios",
                submenu: "servicios"
            },
            B: {
                text: "Nuestra Ubicación",
                respuesta: {
                    tipo: "location",
                    msg: {
                        location: {
                            degreesLatitude: 24.121231,
                            degreesLongitude: 55.1121221,
                            name: "La Paz, bolivia",
                            address: "Av. 123 Zona Central (ABC)"
                        }
                    }
                }
            },
            C: {
                text: "Ver Horarios",
                respuesta: {
                    tipo: "image",
                    msg: {
                        image: {
                            url: "https://iicca.edu.bo/wp-content/uploads/2025/02/Post-para-instagram-horario-moderno-azul-1.png"
                        },
                        caption: "Estos son nuestros horarios de atención: las citas son previa confirmación"
                    }
                }
            }
        }
    },
    servicios: {
        mensaje: "Estos son nuestros servicios, Seleciona una *Opción* que te interesa y te enviaremos la información",
        opciones: {
            1: {
                text: "Asesoramiento",
                respuesta: {
                    tipo: "text",
                    msg: {
                        text: "El servicios de asesoramiento en proyecto consite en..."
                    }
                }
            },
            2: {
                text: "Catalogo: Productos",
                respuesta: {
                    tipo: "document",
                    msg: {
                        document: {
                            url: "https://proyectanda.com/Catalogo_Proyectanda-Imprenta_Digital.pdf"
                        }
                    }
                }
            },
            3: {
                text: "Volver al Menú",
                submenu: "main"
            }
        }
    },
}
    */