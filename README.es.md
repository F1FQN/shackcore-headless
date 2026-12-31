# ShackCore

**Software de control remoto para transceptores compatibles con el protocolo CAT / CI-V de ICOM.**

Diseñado por **Patrick (F1FQN)** con la asistencia de la IA **DeepSeek Flash**.

**Versión documentada: 1.0.48** · **Licencia: AGPL-3.0-only** · **Servidor: Linux x86_64 y Raspberry Pi (AppImage único)** · **Clientes: navegadores web**

## Presentación

ShackCore es un software cliente-servidor de control de transceptores. El servidor funciona en Linux y la interfaz se utiliza en un navegador web, en ordenador, tableta o smartphone.

El software permite el control local, el control remoto en la red local y el control a distancia por Internet. El acceso remoto está protegido con contraseña y el perfil SWL permite, opcionalmente, compartir la recepción en modo de solo escucha.

## Novedades de la 1.0.48

- **Todos los modos en una sola pantalla**: CW, RTTY, JS8, SSTV, Mercury y RADE V1/V2 utilizan el scope RF original, una cabecera compacta, filtros entre VFO B y los bargrafos y un raíl vertical para LOG, MACROS y AYUDA;
- **Visualización compacta sin desplazamiento de página**: waterfall reducido, columnas SSTV de igual anchura, rejilla de frecuencias RADE en cuatro columnas;
- **CW MULTI**: el segundo decodificador divide la zona de recepción en dos paneles iguales, cada uno con su propio desplazamiento;
- **SSTV**: un clic en la imagen recibida, en curso o terminada, abre una gran ventana libre actualizada durante la recepción, con cruz de cierre;
- cruces de cierre blancas sobre fondo rojo en todas las ventanas;
- incluye las novedades de la 1.0.45: almacenamiento central de medios, bibliotecas SSTV/CQ/difusión/grabador, keyer CQ vocal RADE, velocidades RTTY ampliadas y galería SSTV.

## Vista rápida

![Modo CW con el segundo decodificador dividido en dos paneles iguales](docs/manual/img-es/cw.png)

![Vista ampliada de una imagen SSTV recibida](docs/manual/img-es/sstv-preview.png)

## Funcionalidades

- control local, control remoto en la red local y control a distancia por Internet;
- acceso protegido con contraseña;
- modo SWL remoto opcional: solo recepción, emisión desactivada;
- gestión de audio (micrófono, altavoz o auriculares) para los modos LSB, USB, AM y FM;
- decodificación de los modos CW, RTTY, SSTV, JS8, RADE V1, RADE V2 y MERCURY, además de consulta de FreeDV Reporter (se añadirán más modos);
- cuaderno QSO local con relleno automático, importación/exportación ADIF y macros por modo;
- RTTY: perfiles de demodulación, segundo decodificador, AFC continuo, velocidades de 45,45 a 300 Bd y desplazamientos de 170 a 850 Hz;
- SSTV: autoguardado en el servidor, galería de imágenes recibidas, corrección automática de inclinación y preferencia persistente;
- almacenamiento central de medios en `~/ShackCore` y bibliotecas integradas (SSTV RX/TX, CQ, difusión, grabaciones), con migración de las antiguas carpetas, importación por arrastrar y soltar y modo USB portable;
- RADE: keyer CQ de voz grabable (45 s máximo), biblioteca CQ y estado de escucha SWL por defecto;
- JS8: recepción simultánea en el servidor de los cinco submodos;
- RADE V2 en USB en todas las bandas, registro QSO desde FreeDV Reporter y filtros/preamplificador/atenuador por CI-V directo;
- alcance RF real del IC-7300, waterfall y autocalibración;
- scope 3D en perspectiva, waterfall 2D, cursor y banda pasante sincronizados, colores alineados con el waterfall;
- botón SCOPE 2D/3D, media dedicada del waterfall OFF/×2/×4/×8 y 60 m protegido del bloqueo mediante paso automático a CENTER;
- AUDIO y MENÚ integrados en la pantalla principal, con perfiles de voz y BEEP ROGER; el BIP ROGER solo está activo en LSB, USB, AM y FM;
- modo CW integrado en la pantalla principal con el scope RF original, decodificación y emisión en la misma vista;
- todos los modos CW, RTTY, JS8, SSTV, Mercury y RADE V1/V2 integrados en la pantalla principal con el scope RF original, visualización compacta y raíl de acciones LOG/MACROS/AYUDA;
- PTT y micrófono Bluetooth (INRICO B01/B02) mediante HFP/SPP o relé en el PC del navegador;
- rejilla VFO de 100 Hz por defecto, paso fino de 10 Hz con RIT/XIT o tras autocalibración, e indicadores AGC F/M/S;
- AYUDA de modos completa y traducida a cinco idiomas, con documentación de los botones;
- subventanas flotantes JS8 Inbox y FreeDV Reporter; las bibliotecas de medios permanecen dentro de la zona del modo;
- faders horizontales de precisión y ajuste **GANANCIA AUDIO USB** (USB_AF);
- restauración del contexto de voz al reconectar tras un modo DATA;
- dos VU-metros analógicos S/PC en recepción y POTENCIA/ROE o ALC/COMP en emisión, con conmutación automática y tecla **METER**;
- teclas de pantalla **AUTO TUNE** y **SPAN**, modos de decodificación a pantalla completa en vertical y botón **BORRAR** que también borra los datos recibidos de CW, RTTY y Mercury;
- recuperación automática del enlace CAT al reconectar rigctld, sesión SWL compartida entre pestañas y filtros SWL desbloqueados;
- ajustes SWL por defecto aplicados al abrir y al cerrar cada sesión: 7.100 MHz, LSB, FIL1, preamplificador y atenuador desactivados, NB/NR/notch desactivados; el propietario recupera sus ajustes al reconectarse;
- interfaz clara, intuitiva y centrada en lo esencial, con ajustes predefinidos para algunos modos;
- grabación de audio en formato MP3;
- reproductor y lanzador de mensajes de audio WAV y MP3;
- control completo del transceptor;
- interfaz y documentación en cinco idiomas: FR, EN, ES, IT y PT;
- comprobación de versión al inicio, consentimiento revocable y estadísticas de estación cifradas de extremo a extremo;
- servidor Linux distribuido como un único archivo AppImage;
- clientes de navegador en Linux, Windows, macOS, Android, iOS y otros sistemas compatibles;
- software 100 % gratuito y de código abierto, con licencia AGPL-3.0-only.

## Limitaciones

- control CAT / CI-V por Ethernet: opción experimental a la espera de comentarios de probadores;
- no está diseñado para tráfico de concurso ni gestión de concursos;
- sin previsiones de propagación, meteorología, efemérides ni horóscopo (humor);
- sin cartografía;
- sin control de conmutación de antenas;
- no prepara café;
- sin pagos con tarjeta bancaria ni solicitudes de donación por PayPal.

## Requisitos

### Lado servidor

- Linux x86_64;
- terminal interactiva para la primera configuración;
- navegador web reciente;
- Hamlib 5 está incluido en el AppImage: no hace falta instalar Hamlib;
- PulseAudio o PipeWire con `parec` y `pacat` para el puente de audio del servidor;
- para el botón PTT Bluetooth (INRICO B01/B02): `bluez`, `python3`; la imagen Raspberry Pi concede `CAP_NET_RAW` al servicio para el monitor Bluetooth del kernel; sin esa capacidad, WirePlumber/PipeWire con el diario systemd (`wpctl`, `journalctl`); la vía SPP usa también `python3-dbus` y `python3-gi`;
- usuario miembro del grupo `dialout` para acceder al puerto serie USB.

```bash
sudo usermod -aG dialout "$USER"
```

Cierre y vuelva a abrir la sesión después de añadir el grupo `dialout`.

Para el acceso remoto por Internet, el servidor debe ser accesible en el puerto HTTPS **7388**: redirección de puertos en el router o acceso mediante VPN.

### Lado navegador remoto

Cuando el B01/B02 está emparejado con el PC del navegador y ShackCore se ejecuta
en otra máquina, el servidor no ve ese Bluetooth. En el PC del navegador, en la
sesión gráfica, con Node.js y `xdotool`, ejecutar
`node tools/bluetooth-ptt-client.js`. El relé escucha el HFP local y simula la
barra espaciadora; mantener la pestaña de ShackCore en primer plano, sin un
campo de texto activo. Si el servidor y el navegador están en el mismo PC, el relé se suspende automáticamente (si lo inicia el autostart). Para iniciarlo automáticamente en cada inicio de sesión:
`tools/install-bt-ptt-client-autostart.sh` (retirar con `--remove`).

El relé consulta `/api/health` en `127.0.0.1:7300` y `127.0.0.1:7388`: si detecta un servidor ShackCore local, se suspende automáticamente y reanuda en cuanto ese servidor desaparece. La entrada de autostart permanece instalada.

### Lado transceptor

Conecte un cable USB de buena calidad, preferiblemente blindado, entre el ordenador y el transceptor. Se pueden añadir ferritas de clip en cada extremo.

Configure previamente el transceptor. Ejemplo para el ICOM IC-7300; la dirección CI-V puede variar según el modelo:

```text
MENU → SET → CONNECTORS → CI-V

CI-V Baud Rate       : Auto
CI-V Address         : 94h
CI-V Transceive      : OFF
CI-V USB Port        : Unlink from [REMOTE]
CI-V USB Baud Rate   : 115200
CI-V USB Echo Back   : OFF
```

## Primer arranque

### 1. Preparar el transceptor

Encienda el transceptor. Déjelo en espera o apagado según su procedimiento habitual: ShackCore intentará despertarlo durante la validación USB/CAT.

### 2. Hacer ejecutable el AppImage y lanzarlo

Desde una terminal:

```bash
cd /ruta/a/ShackCore_Headless_1.0.48
chmod +x ShackCore_Headless_1.0.48.AppImage
./ShackCore_Headless_1.0.48.AppImage
```

El AppImage también puede iniciarse desde el entorno gráfico. Al hacer doble clic se abre automáticamente una ventana de terminal.

El paquete incluye además el lanzador portátil `ShackCore_Headless_1.0.48`, útil cuando FUSE no está disponible.

### 3. Seguir el asistente interactivo

El asistente de primer arranque aparece en la terminal. Está en inglés; la interfaz web utilizará después el idioma elegido.

El asistente solicita:

1. el idioma de la interfaz;
2. el modelo de transceptor compatible;
3. el indicativo;
4. el nombre o apellido;
5. el país;
6. la confirmación de la zona horaria;
7. el localizador QRA (Maidenhead);
8. la validación del puerto serie USB;
9. una contraseña remota opcional.

![Asistente de primer arranque: idioma, modelo, estación, QRA y puerto USB](docs/manual/img/setup-1.png)

> **Contraseña opcional.** Deje el campo vacío y pulse Intro para limitar el acceso remoto al perfil SWL. La contraseña podrá definirse o modificarse más adelante en **MENÚ → SEGURIDAD**, únicamente desde la red local. Si se indica, debe contener al menos 8 caracteres, con mayúscula, minúscula, dígito y carácter especial.

La configuración se guarda en:

```text
~/.config/shackcore-headless/config.json
```

Para restablecer completamente la instalación, elimine la carpeta `~/.config/shackcore-headless` y vuelva a iniciar el asistente.

### 4. Confirmar y validar

Confirme con **Yes, continue**, o reinicie con **No, start over**.

![Contraseña remota, resumen, validación USB/CAT e inicio en segundo plano](docs/manual/img/setup-2.png)

ShackCore valida a continuación el enlace USB/CAT. Si falla, el asistente propone reintentar, cambiar el puerto USB, reiniciar toda la configuración o salir.

Tras una validación correcta, el servidor se inicia en segundo plano y muestra la URL de conexión, por ejemplo:

```text
https://192.168.xxx.xxx:7388
```

El servidor también escucha en `http://<IP>:7300/`, que redirige a HTTPS.

### 5. Abrir el navegador

Abra un navegador web reciente e introduzca la dirección HTTPS mostrada.

El aviso de seguridad es normal: el certificado TLS es autofirmado. Acepte la excepción para continuar.

Autorice el acceso al audio y al micrófono si el navegador lo solicita y abra el menú **AUDIO** para elegir los dispositivos. Se recomienda usar auriculares con micrófono.

La conexión también funciona por Wi-Fi desde un smartphone o una tableta con la misma dirección.

## Primeros pasos

- abra **MENÚ** para recorrer los ajustes disponibles, modificar los parámetros y gestionar las memorias;
- utilice los controles de la interfaz para VFO A/B, frecuencia, modo, filtro, PTT y audio;
- los modos y sus ajustes predefinidos están disponibles desde la interfaz principal.

## Utilización

El uso está pensado para ser sencillo y directo, con automatismos que reducen las manipulaciones repetitivas.

- los perfiles automáticos por modo ajustan AGC, compresor, anchura, potencia y vigilancia SSTV;
- el menú **MENÚ** reúne los ajustes de estación, audio, memorias y seguridad;
- los modos decodificados tienen sus propios paneles y ajustes;
- la emisión puede controlarse por PTT, voz o mensajes de audio WAV/MP3.

## Acceso local, remoto y SWL

| Acceso | Autenticación | Perfil |
|---|---|---|
| Red local | automática para un navegador de la LAN fiable | operador |
| Internet | contraseña remota, obligatoriamente por HTTPS | operador |
| Internet, si está activado | anónimo, solo recepción | SWL |

La contraseña definida durante la instalación, o más tarde, controla el acceso remoto.

- **Red local:** no se pide contraseña a un navegador de la LAN fiable.
- **Internet:** la contraseña es necesaria para acceder a todas las funciones.
- **Sin contraseña configurada:** el acceso remoto se limita al perfil SWL cuando está activado. Si el perfil SWL está desactivado, no hay acceso remoto posible.
- **Modo SWL:** acceso anónimo de solo recepción, emisión y comandos de emisión desactivados, filtros y ajustes de recepción permitidos, limitado a 15 minutos; la sesión puede compartirse entre pestañas del mismo navegador, seguido de un bloqueo de 5 minutos.
- **Prioridad del operador:** si retoma el control, local o remotamente, se informa a la sesión SWL mediante un mensaje cordial con cuenta atrás de 10 segundos y luego se desconecta. En local, la toma de control es inmediata. Mientras su navegador permanezca conectado como propietario, no se acepta ninguna conexión anónima.
- **Sesiones:** solo una sesión de propietario y una sesión SWL pueden estar activas a la vez; la sesión del propietario está vinculada a una sola pestaña, mientras que la sesión SWL puede compartirse entre pestañas del mismo navegador. El propietario local y el propietario remoto no pueden estar conectados simultáneamente.
- **Gestión de la contraseña:** inicialización, cambio y restablecimiento solo en **MENÚ → SEGURIDAD**, desde la red local.
- **Desactivación:** el modo SWL puede desactivarse en cualquier momento en **MENÚ → SEGURIDAD**; el acceso remoto queda entonces reservado al propietario con contraseña.

## Actualizaciones y privacidad

- **Comprobación de versión**: al iniciar, ShackCore compara su versión con la publicada en https://shackcore.eu. Si existe una versión más reciente, una ventana localizada propone abrir la página de descargas; no se inicia ninguna descarga automática. El ajuste se encuentra en **MENÚ → SEGURIDAD**.
- **Consentimiento**: compartir las estadísticas de versión y la información de la estación está desactivado por defecto. El primer inicio solicita una elección explícita, que puede modificarse en cualquier momento. Al desactivar el uso compartido se suprimen los datos correspondientes; el botón **Eliminar mis datos** borra la información de la estación.
- **Presencia**: solo se envía cuando el servidor, el enlace CAT, el audio y el acceso HTTPS están operativos.
- **Cifrado**: la información de la estación (indicativo, nombre, QRA, modelo) se cifra antes del envío con la clave pública de administración. El servidor solo conserva el texto cifrado y nunca posee la clave privada.
- **Política de privacidad**: https://shackcore.eu/es/privacidad

## Descargas, documentación, soporte y contacto

| Recurso | Enlace |
|---|---|
| **WEB** | [https://shackcore.eu](https://shackcore.eu) |
| Estación remota | [https://shackcore.eu/es/estacion-remota](https://shackcore.eu/es/estacion-remota) |
| IC-7300 en remoto | [https://shackcore.eu/es/ic-7300-remoto](https://shackcore.eu/es/ic-7300-remoto) |
| Grupo de Telegram | [https://t.me/shackcore](https://t.me/shackcore) |
| **GITHUB** | [https://github.com/F1FQN/shackcore-headless](https://github.com/F1FQN/shackcore-headless) |
| Contacto | [radio.f1fqn@gmail.com](mailto:radio.f1fqn@gmail.com) |

La documentación completa se incluye con cada versión en francés, inglés, español, italiano y portugués.

## Licencia y créditos

- **Diseño:** Patrick (F1FQN);
- **Asistencia IA:** DeepSeek Flash;
- **Licencia:** AGPL-3.0-only;
- **Proyecto independiente:** ShackCore no está afiliado, aprobado ni patrocinado por ningún fabricante. Los nombres de modelos y las marcas citadas pertenecen a sus respectivos propietarios y se utilizan únicamente para describir la compatibilidad;
- los componentes de terceros y sus licencias se detallan en [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
