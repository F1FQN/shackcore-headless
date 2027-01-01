# Acerca de este manual

Este manual describe **ShackCore 1.0.49**, software de control remoto para transceptores compatibles con el protocolo CAT / CI-V de ICOM. El servidor funciona en Linux (PC x86_64 o Raspberry Pi); las versiones de Windows y macOS están en desarrollo. La configuración inicial se realiza en la terminal y el uso en un navegador.

**Diseño: Patrick F1FQN**  
**Asistencia IA: DeepSeek Flash**  
**Errores y sugerencias: radio.f1fqn@gmail.com**  
**WEB**  
**Grupo de Telegram:** [https://t.me/shackcore](https://t.me/shackcore)  
**GITHUB:** [https://github.com/F1FQN/shackcore-headless](https://github.com/F1FQN/shackcore-headless)

> **Transmisión real.** ShackCore puede controlar el PTT, CAT y el audio de un transmisor. Verifique la antena, frecuencia, potencia, modo y presencia de un operador antes de cualquier transmisión.

> **Garantía y soporte.** El software se proporciona sin ninguna garantía. El soporte comunitario está disponible a través del grupo de Telegram: [https://t.me/shackcore](https://t.me/shackcore). Información y descargas: **WEB**.

> **Independencia y marcas.** ShackCore es un proyecto independiente, sin afiliación, aprobación ni patrocinio de ningún fabricante. Los nombres de modelos y marcas mencionados pertenecen a sus respectivos propietarios y se utilizan únicamente para describir la compatibilidad. Este software no está afiliado en modo alguno a ningún fabricante.

# Tabla de contenido

1. [Presentación](#presentation) <span class="toc-page">4</span>
2. [Instalación](#installation) <span class="toc-page">8</span>
3. [Configuración en terminal](#configuration-terminal) <span class="toc-page">10</span>
4. [Conexión a estación](#connexion-poste) <span class="toc-page">14</span>
5. [HTTPS, red y audio](#https-reseau-audio) <span class="toc-page">16</span>
6. [Interfaz del navegador](#interface-navigateur) <span class="toc-page">19</span>
7. [Modos de trabajo](#modes) <span class="toc-page">24</span>
8. [Frecuencias de llamadas](#frequences) <span class="toc-page">33</span>
9. [Configuración, ayuda y accesos directos](#reglages-aide) <span class="toc-page">36</span>
10. [Archivos, apagado y mantenimiento](#fichiers-maintenance) <span class="toc-page">38</span>
11. [Solución de problemas](#depannage) <span class="toc-page">40</span>
12. [Perfiles de uso: operador y SWL](#securite) <span class="toc-page">42</span>
13. [Créditos y licencias](#credits) <span class="toc-page">46</span>
14. [Instalación y configuración en Raspberry Pi](#raspberry-pi) <span class="toc-page">47</span>
15. [Anexo — Windows y macOS](#annexes) <span class="toc-page">52</span>
# 1. Presentación {#presentation}

## 1.1 ShackCore

ShackCore es un software cliente-servidor de control de transceptores. El servidor funciona en Linux y la interfaz se utiliza en un navegador web, en ordenador, tableta o smartphone.

El software permite el control local, el control remoto en la red local y el control a distancia por Internet. El acceso remoto está protegido con contraseña y el perfil SWL permite, opcionalmente, compartir la recepción en modo de solo escucha.

ShackCore no abre **ninguna ventana de aplicación**. El terminal solo se utiliza para:

- crear el perfil del operador en el primer lanzamiento;
- probar y validar el enlace USB/CAT;
- iniciar el servidor en segundo plano;
- detenerlo.


## 1.2 Funciones disponibles

- control local, control remoto en la red local y control a distancia por Internet;
- acceso protegido con contraseña y perfil SWL de solo recepción;
- interfaz y documentación en cinco idiomas;
- comprobación de versión al inicio, consentimiento revocable y estadísticas de estación cifradas;
- servidor Linux como AppImage único y clientes de navegador multiplataforma;

- VFO A/B, rejilla **100 Hz** por defecto (10 Hz con RIT/XIT o tras una autocalibración), paso predeterminado **100 Hz**;
- LSB, USB, AM, FM, CW, RTTY, DATOS y modos de DATOS asociados;
- RTTY, SSTV, JS8 y MERCURY en DATA por defecto, con conmutación DATA/SSB memorizada por modo; RADE bloqueado en DATA;
- sincronización NTP del servidor y ajuste automático del reloj del IC-7300;
- filtros FIL1/2/3, PBT, NB, NR, muesca, AGC (indicadores F/M/S);
- S-metro, potencia, SWR, ALC, compresión;
- SCOPE RF real del IC-7300, cascada y autocalibración;
- scope 3D en perspectiva, waterfall 2D, cursor y banda pasante sincronizados, colores alineados con el waterfall;
- botón SCOPE 2D/3D, media dedicada del waterfall OFF/×2/×4/×8 y 60 m protegido del bloqueo mediante paso automático a CENTER;
- AUDIO y MENÚ integrados en la pantalla principal, con perfiles de voz y BEEP ROGER; el BIP ROGER solo está activo en LSB, USB, AM y FM;
- graduaciones de los espectros CW, RTTY, SSTV, JS8 y RADE alineadas con el espectro principal;
- modo CW integrado en la pantalla principal con el scope RF original;
- todos los modos CW, RTTY, JS8, SSTV, Mercury y RADE V1/V2 integrados en la pantalla principal con el scope RF original, visualización compacta y raíl de acciones LOG/MACROS/AYUDA;
- PTT y micrófono Bluetooth (INRICO B01/B02) mediante HFP/SPP o relé en el PC del navegador;
- subventanas flotantes JS8 Inbox y FreeDV Reporter; la ventana CQ de RADE permanece dentro de la zona RADE;
- bloque AJUSTES con faders horizontales de precisión, incluidos GANANCIA MICRO USB (MICGAIN) y POTENCIA TX;
- ajuste GANANCIA AUDIO USB (USB_AF) en MENÚ → EMISIÓN;
- 16 recuerdos persistentes;
- PTT mediante botón o barra espaciadora, seguridad del servidor;
- Audio USB recibido y micro TX al CODEC USB;
- CW, RTTY, SSTV, JS8, Mercury 1.9.28, FreeDV RADE V1/V2 y FreeDV Reporter;
- cuaderno QSO persistente, importación/exportación ADIF y macros por modo;
- RTTY: perfiles de demodulación, segundo decodificador y AFC continuo;
- SSTV: autoguardado en el servidor y corrección automática de inclinación;
- JS8: recepción simultánea en el servidor de los cinco submodos; los registros MESSAGES y STATIONS se desplazan internamente;
- RADE V2 en USB, registro QSO desde FreeDV Reporter y filtros/preamplificador/atenuador por CI-V directo;
- grabadora de audio mono MP3, incluida decodificación RADE;
- transmitir un archivo WAV o MP3, con STOP;
- ayuda integrada, consola CAT y pestaña Experto CAT.

## 1.3 Modelos compatibles

| Modelo | ID Hamlib | CI-V de fábrica |
|---|---:|---:|
| IC-7800 | 3056 | `6Ah` |
| IC-7200 | 3061 | `76h` |
| IC-7700 | 3062 | `74h` |
| IC-7600 | 3063 | `7Ah` |
| IC-7410 | 3067 | `80h` |
| IC-7100 | 3070 | `88h` |
| IC-7300 | 3073 | `94h` |
| IC-7850/7851 | 3075 | `8Eh` |
| IC-7610 | 3078 | `98h` |
| IC-9700 | 3081 | `A2h` |
| IC-705 | 3085 | `A4h` |
| IC-7300 MK2 | 3094 | `B6h` |

La dirección CI-V de fábrica depende del modelo: solo el IC-7300 está en `94h`. Prevalece la dirección realmente configurada en el menú CI-V del equipo; el asistente propone la dirección de fábrica del modelo y permite corregirla.

## 1.4 Arquitectura

```text
Navegador  ← HTTP/HTTPS →  Servidor Node.js  ← Hamlib/rigctld →  IC-7300
                                  │
                                  └── audio USB del PC (navegador)
```

CAT y PTT pasan por el servidor. El audio es capturado y renderizado por el navegador, con `getUserMedia` y `setSinkId`.

## 1.5 Limitaciones

- control CAT / CI-V por Ethernet: opción experimental a la espera de comentarios de probadores;
- no está diseñado para tráfico de concurso ni gestión de concursos;
- sin previsiones de propagación, meteorología, efemérides ni horóscopo (humor);
- sin cartografía;
- sin control de conmutación de antenas;
- no prepara café;
- sin pagos con tarjeta bancaria ni solicitudes de donación por PayPal.

# 2. Instalación {#installation}

## 2.1 Requisitos previos

- PC Linux x86_64 o Raspberry Pi (véase el anexo);
- Hamlib 5 con soporte multicast, incluido en la AppImage 1.0.49;
- `ffmpeg` para grabadora MP3;
- cable USB de buena calidad, preferiblemente blindado, con ferritas de clip posibles en cada extremo;
- PulseAudio o PipeWire con `parec` y `pacat` para el puente de audio;
- usuario miembro del grupo `dialout`;
- terminal interactivo para la primera configuración;
- navegador reciente.

```bash
sudo apt update
sudo apt install ffmpeg
sudo usermod -aG dialout "$USER"
```

Cierra sesión y vuelve a iniciarla después de agregarte al grupo.

Verificaciones:

```bash
rigctl --version
ls -l /dev/ttyUSB* /dev/ttyACM* 2>/dev/null
arecord -l
```

## 2.2 Instalación

```bash
unzip ShackCore_Headless_1.0.49.zip
cd ShackCore_Headless_1.0.49
chmod +x ShackCore_Headless_1.0.49 ShackCore_Headless_1.0.49.AppImage
./ShackCore_Headless_1.0.49
```

El lanzador `ShackCore_Headless_1.0.49` fuerza la operación sin FUSE. Arranca en todas las distribuciones de Linux x86_64, incluso si `libfuse2` no está instalado. AppImage sigue estando disponible para su lanzamiento directo en sistemas equipados con FUSE.

Lanzamiento directo de emergencia:

```bash
APPIMAGE_EXTRACT_AND_RUN=1 ./ShackCore_Headless_1.0.49.AppImage
```

El tiempo de ejecución de Node.js está incluido: Node no es necesario en el sistema.

Al hacer doble clic en AppImage se abre automáticamente una ventana de terminal.
El primer lanzamiento solicita el perfil del operador; si validación
USB/CAT falla, el terminal permanece abierto con un mensaje de error y espera
la tecla Intro.



## 2.3 Qué hace el primer lanzamiento

1. visualización del asistente del terminal;
2. entrada de campos obligatorios y, opcionalmente, contraseña remota;
3. resumen y confirmación;
4. liberación del puerto serie;
5. Prueba de enlace USB/CAT;
6. guardar la configuración;
7. instalación del runtime en segundo plano;
8. iniciar el servidor desconectado;
9. volver al mensaje.

Ningún navegador se abre automáticamente.

# 3. Configuración en Terminal {#configuration-terminal}

## 3.1 Campos solicitados

Todos los textos del guión están en inglés, pero la primera elección **Interface language / Langue de l’interface** se ofrece en cinco idiomas.

| Pregunta | Contenido |
|---|---|
| **Interface language / Langue de l’interface** | Français, English, Español, Italiano o Português |
| **Modelo** | IC-7800, IC-7200, IC-7700, IC-7600, IC-7410, IC-7100, IC-7300, IC-7850/7851, IC-7610, IC-9700, IC-705 e IC-7300 MK2 (CI-V USB + audio USB) |
| **CI-V address (hex)** | dirección CI-V del equipo, propuesta con el valor de fábrica del modelo elegido (o la dirección ya validada si se reanuda el perfil); modificable de `01` a `DF` |
| **Indicativo de llamada** | señal de estación |
| **Nombre o Apellido** | nombre o apellido del operador |
| **País** | país operador |
| **Zona horaria** | Zona IANA, lista filtrable |
| **QRA localizador** | localizador Maidenhead, por ejemplo `JN25KT` |
| **Puerto USB** | puerto serie detectado, por ejemplo `/dev/ttyUSB0` |
| **Contraseña de acceso remoto (opcional)** | contraseña de acceso remoto; déjela vacía para permitir solo el perfil SWL en remoto |

La dirección CI-V de fábrica depende del modelo: `94h` para el IC-7300, `8Eh` para el IC-7850/7851, `7Ah` para el IC-7600, etc. Si el equipo está configurado con otra dirección, introduzca ese valor.

La velocidad en serie está **fijada en 115200 baudios**. No es solicitado: es obligatorio para la cascada.

Las listas se navegan con ** ↑ / ↓ ** y luego ** Enter **. Para la zona horaria, escribir algunas letras filtra la lista.

![Asistente de primer arranque: idioma, modelo, estación, QRA y puerto USB](img/setup-1.png)

## 3.2 Resumen y recuperación

Después de entrar:

```text
Configuration summary
  Language     : Español
  Model        : IC-7300 (Hamlib 3073)
  Callsign     : F1FQN
  Name/Surname : Patrick
  Country      : France
  Timezone     : Europe/Paris
  QRA locator  : JN25KT
  USB port     : /dev/ttyUSB0
  Remote pass  : not configured (SWL only)
  Baud rate    : 115200 (fixed)
  CI-V address : 148 (94h)
```

Entonces :

```text
¿Usar estos ajustes?
  > Yes, continue
    No, start over
```

Al elegir **No, empezar de nuevo**, se inicia toda la configuración nuevamente.

![Contraseña remota, resumen, validación USB/CAT e inicio en segundo plano](img/setup-2.png)

## 3.3 Liberando el puerto serie

Antes de la prueba, el lanzador:

1. apague el antiguo servidor ShackCore si se está ejecutando;
2. busca procesos que contengan `/dev/ttyUSBx`;
3. detiene el `rigctld` / `rigctl` asociado;
4. detiene otros procesos de usuario que protegen el puerto;
5. elimina las cerraduras `/var/lock/LCK..ttyUSBx` o `/run/lock/LCK..ttyUSBx` caducadas;
6. inicia la prueba CAT.

Se protegen los procesos antecesores del terminal y los de otro usuario. Un proceso raíz que protege el puerto debe detenerse manualmente.

## 3.4 USB/CAT validación

La prueba se ejecuta:

```text
rigctl -m <modèle> -r <port> -s 115200 -c <adresse CI-V> f
```

Una frecuencia digital válida confirma el enlace.

En caso de fallo:

```text
Fallo en la prueba USB/CAT. ¿Qué desea hacer?
  > Repetir la prueba USB/CAT
    Cambiar el puerto USB
    Empezar de nuevo con todos los ajustes
    Salir sin iniciar
```

La configuración sólo se guarda después del éxito.

# 4. Conexión a la estación {#connexion-poste}

En el lanzamiento, si la prueba USB/CAT falla, ShackCore escribe el marco CI-V `18 01` directamente en el puerto serie, sin pasar por la apertura Hamlib, que falla cuando la estación de trabajo está completamente en espera. Espera 4,5 segundos hasta que el CI-V esté disponible y luego repite la prueba. Si no tiene éxito, la secuencia del botón de ENCENDIDO se reproduce automáticamente.

## 4.1 Configuración de IC-7300

En el menú de la estación:

1. **SET → Conectores → CI-V**
   - *Dirección CI-V*: `94h` para el IC-7300
   - *Puerto USB CI-V*: **`Unlink from [REMOTE]`**
   - *Velocidad de baudios USB CI-V*: **`115200`** (ajuste del puerto USB CI-V, distinto de *Velocidad de baudios CI-V*)
   - *Retroceso de eco USB CI-V*: **`OFF`**
   - *CI-V Transceive*: **`OFF`** recomendado; dejarlo en `ON` añade tráfico CI-V.
   - *Velocidad de baudios CI-V*: `115200` solo para el puerto `[REMOTE]`; no sustituye a *Velocidad de baudios USB CI-V*.
2. **SET → Conectores → Entrada MOD**: `USB`
3. **Nivel MOD USB**: aproximadamente 50%
4. **ENVÍO USB**: `OFF` si PTT está controlado por CAT
5. **USB Keying (CW)** y **USB Keying (RTTY)**: `OFF` si el keying está controlado por CAT
6. **Nivel de salida AF ACC/USB**: aproximadamente 50%
7. **SQL AF ACC/USB**: `OFF (OPEN)` para que el audio USB siga disponible
8. Desactive el monitor y VOX para evitar retroalimentación.

Después de cambiar *Puerto USB CI-V* o *Velocidad de baudios USB CI-V*, reinicie ShackCore. Sin *Unlink from [REMOTE]*, *Velocidad de baudios USB CI-V* no se utiliza.

ShackCore sincroniza el reloj del servidor mediante NTP y ajusta el reloj del IC-7300 al arrancar y luego cada hora. El ajuste se realiza al comienzo de un minuto; los segundos no se pueden ajustar por CI-V en este equipo. Si falla (equipo apagado, PTT activo, NTP no sincronizado), ShackCore reintenta cada minuto.

> **Cadencia del scope:** El flujo SSE de ShackCore funciona a 10 Hz, pero la cadencia real depende de las tramas CI-V del equipo. Una trama del IC-7300 ocupa unos 475 bytes. Unas 4 imágenes/s corresponden a ~19.200 baudios: compruebe *Velocidad de baudios USB CI-V* = `115200` y *Puerto USB CI-V* = `Unlink from [REMOTE]` antes de buscar en otro sitio.

## 4.2 Configuraciones guardadas

| Parámetro | Valor |
|---|---|
| Moda | hamblib local |
| Modelo | según el mago |
| Puerto | `/dev/ttyUSB0` o detectado |
| Velocidad | **115200 fijo** |
| Dirección CI-V | según el modelo |
| Reconexión | activado |

![Configuración de conexión](img-es/connection.png)

## 4.3 CAT Consola

La consola, en **MENÚ → CONSOLA CAT**, muestra los marcos `→` y `←`, le permite filtrar y enviar comandos sin formato:

```text
f
m USB 2400
l AF 0.5
u NB 1
T 1
```

Un comando incorrecto puede modificar la posición: utilícelo con precaución.

# 5. HTTPS, red y audio {#https-reseau-audio}

## 5.1 Puertos

| Uso | Dirección |
|---|---|
| HTTP local | `http://127.0.0.1:7300/` |
| Red HTTP | `http://<IP>:7300/` → redirigir |
| Red HTTPS | `https://<IP>:7388/` |

El servidor escucha en `0.0.0.0`.

## 5.2 Certificado autofirmado

En el primer inicio, el iniciador crea un certificado para la dirección de red:

```text
~/.config/shackcore-headless/tls/shackcore-cert.pem
~/.config/shackcore-headless/tls/shackcore-key.pem
~/.config/shackcore-headless/tls/lan-ip
```

El certificado contiene `localhost`, `127.0.0.1` y la dirección IP de la PC.

Al abrir `http://<IP>:7300/` se redirige a `https://<IP>:7388/`. El navegador muestra una advertencia: **Avanzado → Continuar**.

El certificado es autofirmado: no sustituye a la autenticación ni a un certificado público.

## 5.3 Por qué se requiere HTTPS para el audio

Los navegadores solo permiten `getUserMedia` y `enumerateDevices` en un **contexto seguro**:

- `https://...`;
- `http://localhost` o `http://127.0.0.1`.

Una dirección `http://192.168.x.x` no es segura. El navegador:

- no solicita autorización de micrófono;
- no devuelve ningún dispositivo real;
- deja las listas en “predeterminado”.

El acceso HTTPS en el puerto 7388 corrige este punto.

## 5.4 Elección de dispositivos de audio

1. abrir `https://<IP>:7388/` en el PC conectado a la estación;
2. haga clic en **ACTIVAR AUDIO**;
3. permitir micrófono;
4. haga clic en **AUDIO** arriba a la derecha (o abra **MENÚ → AUDIO**);
5. seleccione el CODEC USB **analógico** para la entrada RX;
6. seleccione el CODEC USB **IEC958** para salida TX;
7. seleccione los auriculares de la PC como salida de escucha;
8. Pruebe con **PRUEBA 1 kHz**.

La entrada RX debe ser **Códec de audio estéreo analógico PCM2901**. Entradas
`IEC958`, `S/PDIF`, `Digital` y `Monitor` se ocultan automáticamente.
Al inicio, ShackCore corrige el perfil PCM2901 si la entrada se cambia a
digitales: `output:iec958-stereo+input:analog-stereo`.

![Panel de audio](img-es/audio.png)

El CODEC USB no se ofrece como salida de escucha: está reservado para la transmisión.

### Micrófono Bluetooth (INRICO B01, B02PTT)

Un auricular o micrófono Bluetooth emparejado con el PC que ejecuta ShackCore
puede exponer solo el altavoz en el perfil A2DP; su micrófono no aparece
entonces en la lista **Micrófono (PC)**. Seleccione el auricular como salida de
escucha (INRICO B01, B02PTT…) o pulse **MICRÓFONO BLUETOOTH** en la tarjeta TX:
ShackCore cambia la tarjeta Bluetooth al perfil HFP `headset-head-unit`,
actualiza la lista y preselecciona el micrófono del mismo dispositivo. La
reproducción pasa a calidad de telefonía mientras este perfil esté activo.
Desde un puesto remoto, cambie el auricular Bluetooth de ese puesto al perfil
HFP en los ajustes de audio del sistema.

### PTT Bluetooth (INRICO B01, B02PTT)

El botón PTT del B01/B02 no es una tecla del teclado. Se anuncia mediante el
comando HFP `AT+XEVENT=TALK,1` al pulsar y `AT+XEVENT=TALK,0` al soltar; algunos
dispositivos usan también el servicio SPP (GAIA) con `+PTT=P` / `+PTT=R`.
ShackCore escucha esos eventos en el PC servidor — o en el PC del navegador
mediante el relé descrito abajo — y acciona directamente el PTT del equipo, como la barra espaciadora, con liberación inmediata. Con el servicio de la imagen Raspberry Pi (capacidad `CAP_NET_RAW`), ShackCore
lee esos comandos HFP de forma pasiva mediante el monitor Bluetooth del
núcleo. Sin esa capacidad, activa temporalmente el registro de depuración del
backend Bluetooth de WirePlumber/PipeWire (tema `spa.bluez5.native`) y lee el
diario systemd del usuario; el nivel de registro se restaura al apagar. El B01/B02 debe estar emparejado, conectado y en perfil HFP (micrófono
seleccionado) en el PC que lo utiliza: el PC servidor en modo local, o el PC del
navegador con el relé descrito abajo. Los dispositivos cuyo nombre contiene `B01`, `B02`, `INRICO`, `PTT` o
`RSM` se detectan automáticamente. `SHACKCORE_BT_PTT_MAC=XX:XX:XX:XX:XX:XX`
apunta a un dispositivo concreto y `SHACKCORE_BT_PTT=0` desactiva la escucha. La
vía SPP usa `python3-dbus` y `python3-gi` cuando están disponibles.


Si el B01/B02 está emparejado con un PC distinto del servidor (navegador
remoto), el servidor no ve ese Bluetooth. En ese PC, en la sesión gráfica y con
Node.js y `xdotool`, ejecutar: `node tools/bluetooth-ptt-client.js`. El relé
escucha el HFP local y simula la barra espaciadora; mantener la pestaña de
ShackCore en primer plano, sin un campo de texto activo. Si el servidor y el navegador están en el mismo PC, el relé no necesita inyectar Espacio: si lo inicia el autostart, se suspende automáticamente. Para iniciarlo automáticamente en cada inicio de sesión gráfica: `tools/install-bt-ptt-client-autostart.sh` (retirar con `--remove`). El relé consulta `/api/health` en `127.0.0.1:7300` y `127.0.0.1:7388`: si detecta un servidor ShackCore local, se suspende automáticamente y reanuda en cuanto ese servidor desaparece. La entrada de autostart permanece instalada.

## 5.5 Audio remoto y navegador

El audio de la radio se captura en el lado del servidor. Desde otro PC, el navegador utiliza sus propios periféricos (auriculares, micrófono y altavoz internos, Android). El CODEC de radio permanece conectado al PC servidor: ShackCore transporta el audio de la radio a través de un servidor WebSocket ↔ puente navegador, con `parec`/`pacat`. Seleccione auriculares o parlantes locales en **AUDIO**; PTT y el audio funcionan de forma remota. El servidor debe tener `parec` y `pacat` (PipeWire/PulseAudio) y USB CODEC como fuente/salida de audio.

Las selecciones de micrófono y salida de un smartphone o un PC remoto se guardan en el navegador de ese cliente. Para el propietario, también se conserva una copia de seguridad en el servidor, por dirección IP, que se restaura si el almacenamiento local está vacío. Una sesión SWL utiliza su propio almacenamiento local y no puede modificar estos ajustes. Las etiquetas del PC servidor no se aplican a esos dispositivos. En vertical, el micrófono **Speakerphone** se preselecciona si existe; una elección manual (auriculares, micrófono USB, etc.) tiene prioridad. Para escuchar el sonido por el altavoz del teléfono, mantenga **Iniciar audio y micrófono automáticamente** marcado o active el micrófono TX; si no, seleccione **Speakerphone** en **Micrófono (PC)**. Borrar los datos del sitio elimina estas configuraciones locales.

# 6. Interfaz del navegador {#interface-navigateur}

## 6.1 Pantalla principal

La pantalla incluye:

- banner superior: modelo, indicativo, CAT, hora, clima, menú;
- columna izquierda: fuente de alimentación, filtros, memorias, niveles;
- centro: VFO, frecuencia, S-metro, SCOPE, cascada, teclas;
- columna derecha: RIT/XIT, volante, modos, bandas, TUNE/PTT;
- banner inferior: estado y accesos directos; solo para el propietario, carga de CPU, uso de memoria RAM y espacio libre del soporte de medios (SD, USB o disco).
- bajo el SCOPE: teclas de pantalla SCOPE, SPECTRUM, AUTO TUNE, SPAN, HOLD y METER;


## 6.2 Frecuencia y VFO

- VFO A/B, intercambio y copia;
- rejilla **100 Hz** por defecto: las frecuencias terminan en 0;
- el paso de 10 Hz solo está disponible con RIT/XIT activo o temporalmente tras una autocalibración;
- un ajuste manual de frecuencia reactiva el bloqueo de 100 Hz;
- **paso predeterminado: 100 Hz**;
- clic en el SCOPE para QSY;
- rueda del panel;
- flechas `↑`/`↓` para afinar, `←`/`→` para el paso.

## 6.3 Modos y filtros

Botones de modo: LSB, USB, AM, FM, CW, RTTY, SSTV, JS8, RADEv1, RADEv2, MERCURY, DATA.

Los filtros FIL1/2/3 son específicos del modo. CW y RTTY usan FIL1 de forma predeterminada.

RTTY, SSTV, JS8 y MERCURY usan el modo DATA por defecto. Cuando una de estas ventanas está abierta, el botón DATA conmuta DATA ↔ SSB sin cerrarla; la elección se memoriza por modo y se conserva al cambiar de banda. RADE V1/V2 permanece bloqueado en DATA. Los indicadores iluminan el modo, DATA y LSB/USB según el modo realmente aplicado. En modo DATA, NR, NB, muesca y COMP se desactivan y se restauran al salir; COMP permanece activo en voz LSB/USB. Los modos DATA son transitorios: al recargar o reconectar, ShackCore restaura el contexto de voz anterior (modo, frecuencia, filtro, ancho). SSTV vuelve a FIL1 (2400 Hz) al abrirse.

El botón AGC muestra el modo actual:

```text
AGC-F  FAST
AGC-M  MID
AGC-S  SLOW
AGC-O  OFF
```

Tres pequeños indicadores verdes apilados indican el modo activo: FAST arriba,
MID en el centro, SLOW abajo. AGC-O no enciende ningún indicador.

## 6.4 Recuerdos

Las 16 memorias contienen nombre, frecuencia, modo, filtro, ancho y estado del SINTONIZADOR.

## 6,5 medidores S y TX

Dos VU-metros analógicos ocupan la parte derecha de la pantalla. En recepción muestran el S-metro y el nivel del PC. En emisión pasan automáticamente a los pares POTENCIA/ROE y ALC/COMP; el botón METER alterna esos dos pares durante la emisión.

## 6.6 Alcance de RF

El SCOPE utiliza los marcos CI-V reales del IC-7300. Él sugiere:

- span total de 5 kHz a 1 MHz, mostrado como semiancho (±2,5 kHz a ±500 kHz);
- retención y retención de pico;
- paletas;
- haga clic para sintonizar;
- haga doble clic para volver a centrar;
- **AUTO TUNE** para bloquear un portador estable, y tecla de pantalla **SPAN** para cambiar el ancho.
- los espectros de las ventanas CW, RTTY, SSTV, JS8 y RADE usan las graduaciones del espectro principal: 7 marcadores de frecuencia, 5 niveles en dB y etiquetas legibles.

El flujo SSE se envía a 10 Hz, pero la cadencia real de las nuevas tramas depende del CI-V y del equipo. Una trama del IC-7300 ocupa unos 475 bytes: unas 4 imágenes/s corresponden a ~19.200 baudios. Compruebe *Velocidad de baudios USB CI-V* = `115200` y *Puerto USB CI-V* = `Unlink from [REMOTE]`, y compare SLOW/MID/FAST con la pantalla del equipo.

### 6.6.1 Scope 3D

El botón **SCOPE** alterna entre la vista 2D y la vista 3D. La vista 3D conserva el waterfall 2D, el cursor y la banda pasante del 2D y utiliza los mismos colores que el waterfall. Las graduaciones, la rejilla base y las líneas de fuga siguen visibles. En **60 m**, el scope pasa automáticamente a **CENTER** para recibir las tramas y recupera el modo memorizado al salir de la banda.

![Scope 3D con waterfall 2D](img-es/scope3d.png)

## 6.7 PTT

- mantenga presionado el botón PTT;
- mantener la barra espaciadora fuera del campo de entrada;
- soltar para parar;
- en RADE, el PTT principal conserva la trama EOO y la señalización de FreeDV Reporter;
- corte de seguridad después de 3 minutos;
- suéltelo si la interfaz desaparece.

## 6.8 Grabador de audio

El botón **RECORDER**, en la parte inferior derecha, reemplaza el antiguo botón MENÚ.
El MENÚ permanece accesible en la parte superior derecha.

- **primer clic**: comienza a grabar el audio actual;
- el punto rojo parpadea durante la grabación;
- **segundo clic**: detiene la grabación y la escribe en el servidor en `RECORDER/rx`;
- el archivo es **mono MP3**, 22,05 kHz, 32 kbit/s;
- la grabación sigue el volumen de escucha y también captura la voz decodificada
  cuando **RADE** está activo;
- las grabaciones se consultan y descargan en **Ajustes → MEDIOS**;
  solo si falla el guardado en el servidor, el navegador descarga un archivo de reserva.

La grabación requiere que el audio RX esté activo. La conversión de MP3 es
realizado por `ffmpeg` en el servidor.

## 6.9 Transmisión de audio

El botón **BROADCAST** abre la biblioteca de archivos almacenados en
`DIFFUSION/tx`; **AÑADIR DESDE PC** copia un archivo **WAV** o **MP3**
local en esa carpeta. El archivo se lee desde el servidor, se decodifica con
`ffmpeg` y se transmite al CODEC USB con el PTT CAT.

- el botón **STOP** deja de transmitir y libera el PTT;
- la transmisión es independiente del modo de escucha actual;
- también funciona cuando la modo RADE está abierta;
- el archivo se reproduce en mono de 48 kHz en el CODEC;
- el PTT existente y la seguridad del servidor permanecen activos.

Los botones RECORDER, BROADCAST y STOP ocupan tres áreas de ancho
idéntico en la parte inferior derecha.

> **Perfiles automáticos por modo.** Al abrir CW, RTTY, SSTV, JS8, RADE o Mercury, ShackCore aplica AGC rápida, desconecta el compresor, ajusta el ancho y limita la potencia TX según el modo. Los valores anteriores se restauran al cerrar, sin sobrescribir un ajuste modificado manualmente. La opción se desactiva en **Recepción → Perfiles automáticos por modo**. El RF gain sigue siendo manual. En SSTV, el indicativo se incrusta en la imagen y el watchdog PTT se amplía a la duración del modo. La corrección de inclinación se ajusta manualmente en la ventana SSTV y se puede añadir un ID CW después de la imagen.

### Almacenamiento de medios

Los medios dinámicos se agrupan bajo una raíz única, `~/ShackCore` por defecto (o `SHACKCORE_MEDIA_DIR`, o `mediaRoot` en la configuración):

- `SSTV/rx`: imágenes SSTV recibidas, autoguardado, guardado manual y galería;
- `SSTV/tx`: imágenes preparadas para la emisión;
- `RADE/rx` y `RADE/tx`: reservados para medios RADE;
- `CQ/tx`: biblioteca CQ MP3/WAV y mensajes CQ de voz grabados;
- `RECORDER/rx`: grabaciones MP3 recibidas;
- `DIFFUSION/tx`: archivos de audio preparados para la difusión.

El botón **GALERÍA SSTV** lee `SSTV/rx`. La pestaña **MEDIOS** de los ajustes muestra estas rutas y permite importar archivos antiguos, especialmente los MP3 guardados por el navegador. Las antiguas carpetas `~/Images/ShackCore-SSTV` (o `~/Pictures/...`) y `public/cq` se copian una vez en la nueva raíz al primer arranque. Un CQ de voz aún almacenado en el navegador se migra a `CQ/tx` la primera vez que el propietario inicia sesión.

En un servidor headless, la raíz se guarda en el servidor, por defecto en el directorio personal de la cuenta de servicio; se puede elegir un disco externo con `SHACKCORE_MEDIA_DIR` (por ejemplo `/mnt/radio/ShackCore`). En modo USB, coloque la AppImage en una carpeta llamada `ShackCore` (o un archivo `ShackCore.portable` junto a la AppImage): los medios y la configuración serán portables, y la configuración anterior se copiará en el primer arranque.

Las bibliotecas de medios se abren dentro de la zona del modo que las lanza (o de la pantalla del transceptor para la difusión), no como una superposición a pantalla completa.

# 7. Modos de trabajo {#modes}

Los modos RTTY, SSTV, JS8, Mercury y RADE V1/V2 están integrados en la pantalla principal con CW y el scope RF original. La visualización compacta cabe en una sola pantalla: waterfall reducido, filtros en la cabecera entre VFO B y los bargrafos, y un raíl vertical para LOG, MACROS y AYUDA. No hace falta desplazar la página; solo los registros de contenido se desplazan.

## 7.1 CW

![CW Modo](img-es/cw.png)

- modo CW integrado en la pantalla principal, sin ventana dedicada ni segundo espectro;
- scope RF y waterfall originales reducidos, con graduaciones finas;
- cabecera VFO A/B, bargrafos S-meter / PO / ALC y estado del decodificador;
- filtros en la cabecera entre VFO B y los bargrafos; acciones AUTO, MULTI, 2.º tono, SCAN, LOG, MACROS y AYUDA en el raíl de acciones;
- descodificación DeepCW;
- **MULTI**: segundo decodificador DeepCW, 2.º tono ajustable o elegido por **SCAN**; el bloque de recepción se divide en dos paneles iguales, cada uno con su propio desplazamiento;
- velocidad estimada, tono y estado del audio;
- mensaje, velocidad 10–40 WPM, ENVIAR/PARAR y manipulador interno del IC-7300;
- FIL1 (500 Hz de forma predeterminada, ampliado automáticamente para shifts extendidos);
- BIP ROGER desactivado automáticamente en CW; solo está activo en LSB, USB, AM y FM;
- botón **✕** de la cabecera para volver a la pantalla principal y al contexto de voz.

## 7.2 RTTY

![RTTY modo](img-es/rtty.png)

- AFSK 45,45 baudios estándar, velocidades extendidas de 45,45 a 300 Bd;
- desplazamiento de 170 Hz estándar, ajustable de 170 a 850 Hz;
- tonos mark/space calculados alrededor del centro de audio;
- Baudot/ITA2 5 bits;
- decodificador clásico, DeepRTTY opcional limitado a 45,45 Bd / 170 Hz;
- perfiles **FLAT**, **FLUTTER**, **SELECTIVE**, **SPREAD** y **AUTO**;
- segundo decodificador mostrado bajo el decodificador principal;
- **AFC** continuo y autocentrado puntual **AUTO**;
- indicativo detectado y alerta **CALL** opcional;
- FIL1 (500 Hz estándar, ampliado automáticamente para desplazamientos extendidos) por defecto;
- selector USB/LSB e inversión;
- **DATA por defecto**: LSB-D por debajo de 10 MHz, USB-D por encima, **USB-D en 60 m**; el botón DATA permite volver a LSB/USB;
- NR, NB, muesca y COMP desactivados en DATA y restaurados al salir;
- ancho RTTY conservado al cambiar de banda y entre DATA/SSB;
- raíl de acciones **LOG / MACROS / AYUDA**.

## 7.3 SSTV

![SSTV Modo](img-es/sstv.png)

![Vista ampliada de la imagen SSTV](img-es/sstv-preview.png)

- 18 modos: Scottie, Martin, Robot, Wraase, Pasokon, PD;
- recepción y demodulación VIS 1200/1500/2300 Hz;
- transmisión de imágenes;
- **PLANTILLAS Y RETOQUE**: plantillas de superposición (indicativo, indicativo + QRA, barra info, marco, CQ), texto libre, rotación, zoom y encuadre antes de la emisión;
- **ELEGIR IMAGEN** abre la biblioteca `SSTV/tx`; **AÑADIR DESDE PC** copia una imagen PNG, JPEG o WebP local en esa carpeta;
- el selector de importación se abre en su última carpeta y no puede apuntar a una carpeta del servidor; la biblioteca `SSTV/tx` y arrastrar y soltar son los métodos normales de selección;
- botón GUARDAR en PNG;
- **AUTOGUARDADO** de las imágenes recibidas, en el servidor;
- **GALERÍA SSTV**: miniaturas, vista previa, navegación, descarga y eliminación del propietario; el SWL solo ve su sesión;
- corrección automática de inclinación;
- al hacer clic en la imagen recibida (en curso o terminada) se abre una gran ventana libre, actualizada durante la recepción, con cruz de cierre;
- **DATA por defecto**: LSB-D por debajo de 10 MHz (USB-D en 60 m), USB-D por encima; conmutación DATA/SSB;
- FIL1 (2400 Hz) por defecto;
- NR, NB, muesca y COMP desactivados en DATA;
- raíl de acciones **LOG / AYUDA**.

### Guardado automático SSTV

El botón **AUTO-SAVE: OFF/ON** activa la escritura automática de cada imagen
recibida por el servidor.

- carpeta predeterminada: `~/ShackCore/SSTV/rx`;
- creación automática de la carpeta;
- archivo PNG con marca de tiempo, nombrado con el modo SSTV;
- sin cuadro de diálogo: el servidor decodifica y escribe directamente la imagen;
- el botón guarda su estado en la configuración del servidor;
- la preferencia se restaura al reiniciar el servidor;
- se solicita un salvapantallas al navegador cuando el guardado está activo.

La recepción en el servidor y el guardado continúan después de cerrar la ventana
o el navegador mientras el servidor siga funcionando. Si el autoguardado está
activo, el servidor reinicia la recepción SSTV al arrancar. El ajuste manual de
la inclinación sigue disponible; el valor automático se muestra en la ventana.

### Galería SSTV

El botón **GALERÍA SSTV** abre las imágenes PNG guardadas en la carpeta SSTV del servidor. Las miniaturas se cargan a demanda; al hacer clic se abre la vista previa con navegación anterior/siguiente, descarga y, para el propietario, eliminación. El SWL solo ve las imágenes recibidas desde la apertura de su sesión y no puede eliminarlas.

## 7.4 JS8

![JS8 Modo](img-es/js8.png)

- códec JS8Call en WebAssembly;
- submodos Normal, Fast, JS8 40, Slow, JS8 60;
- recepción simultánea en el servidor de los cinco submodos, independientemente del submodo de emisión;
- recepción en franjas UTC;
- estaciones, SNR y frecuencia de audio;
- mensajes, CQ, cola de tramas;
- emisión en la siguiente franja;
- **USB-D en todas las bandas**; botón DATA: USB-D/USB;
- NR, NB, muesca y COMP desactivados en DATA;
- ventana integrada con desplazamiento único; el registro llena el bloque MESSAGES y la cabecera permanece fija;
- raíl de acciones **LOG / MACROS / AYUDA**.

## 7.5 Mercury 1.9.28

![Modo Mercury](img-es/mercury.png)

Mercury es el módem HF ARQ de código abierto de **Rhizomatica / HERMES**. el es
integrado en el servidor en forma de motor nativo impulsado por su TNC TCP.

- Mercury **1.9.28** (confirmar `c336566a`);
- Conexión punto a punto ARQ **confiable**;
- Formas de onda **OFDM y MFSK**;
- anchos **500 Hz**, **2300 Hz** y **2750 Hz**;
- Audio PulseAudio del CODEC USB;
- **PTT vía rigctld**, compartido con ShackCore CAT;
- ARQ, PTT, buffer, flujo y registro SNR;
- QC, escucha, conexión y mensajes;
- **USB-D por defecto**, conmutación DATA/SSB;
- NR, NB, muesca y COMP desactivados en DATA;
- raíl de acciones **LOG / MACROS / AYUDA**.

El motor arranca desde la modo Mercury y luego se detiene cuando está
cerrado. No utiliza Qt ni Xvfb: el binario Mercury no tiene cabeza.

Mercury no es compatible con JS8Call: es un transporte ARQ, no un
Red de mensajería con señal débil. Ambas estaciones deben utilizar un
versión Mercury compatible.

## 7.6 FreeDV RADE V1/V2

![Modo RADE](img-es/rade.png)

- RADE V1: 30 portadoras OFDM, aproximadamente 2,1 kHz;
- RADE V2: 14 portadoras, aproximadamente 820 Hz;
- codificación/decodificación LPCNet/FARGAN;
- PTT con trama EOO que contiene el indicativo en RADE V1;
- frecuencias de llamada y QSY ±3, ±6, ±9 kHz;
- escucha analógica;
- espectros micro TX y banda recibida RX;
- mensaje FreeDV vacío por defecto;
- keyer CQ de voz grabable (45 s máximo), importación MP3/WAV y biblioteca `CQ/tx`;
- **RX ONLY** bloquea PTT, espacio, CQ y mensajes;
- raíl de acciones **LOG / AYUDA**.

RADE V1 utiliza **DATA LSB-D** por debajo de 10 MHz (USB-D en 60 m y más);
RADE V2 utiliza **DATA USB-D** en todas las bandas.

Al seleccionar RADEv1 o RADEv2, el VFO se sitúa en la frecuencia de llamada por defecto de la banda actual; el cambio V1↔V2 y las teclas de banda aplican también ese valor por defecto. La rejilla de modos ilumina RADEx, DATA y LSB o USB. Los filtros RADE son de 3000, 1800 y 600 Hz y el ancho elegido se conserva al cambiar de banda y en los QSY.

## 7.7 FreeDV Reporter

![FreeDV Reporter](img-es/reporter.png)

- estaciones, indicativo, QRA, frecuencia, modo y estado;
- SNR, estación escuchada, mensaje y frescura;
- filtro por continente;
- prioridad TX y luego QSO;
- clic en un indicativo para volver a RADE y ajustar la frecuencia;
- botón **LOG** para abrir el registro QSO con los campos prerrellenados.

Cuando el módem está activo, la estación se registra con:

```text
ShackCore 1.0.49 by <indicatif>
```

## 7.8 Registro QSO y macros

### Registro QSO

- registro local persistente, accesible desde el botón **LOG** de las raíles de acciones de los modos;
- prerrelleno de indicativo, banda, frecuencia, modo y RST;
- búsqueda, edición y eliminación;
- exportación e importación **ADIF**;
- almacenamiento en `qso-log.json`, junto a la configuración.

### Macros

- macros configurables para CW, RTTY, JS8 y Mercury;
- variables `{CALL}`, `{TO}`, `{QRA}`, `{GRID}`, `{FREQ}`, `{MODE}`, `{UTC}`, `{DATE}`, `{NAME}` y `{SERIAL}`;
- barra de macros en los modos CW, RTTY, JS8 y Mercury; el botón **MACROS** del raíl de acciones abre el editor en una ventana flotante.
- almacenadas en el servidor en `config.json`, clave `macros`; compartidas por todos los navegadores. SSTV y RADE no tienen macros de texto; el mensaje RADE permanece en `config.json`.

## 7.9 Modos integrados y herramientas

Todos los modos comparten la misma pantalla compacta. La cabecera reúne el VFO A/B, los filtros y los bargrafos; el raíl vertical de la derecha agrupa LOG, MACROS, AYUDA y las acciones propias del modo. La cruz de la cabecera cierra el modo y restaura el contexto de voz. Las ventanas LOG, MACROS, AYUDA y las bibliotecas de medios se abren como ventanas flotantes no bloqueantes, contenidas en la zona del modo cuando dependen de él.

 abre el registro QSO sin salir del modo;
- **MACROS** abre el editor de macros del modo (CW, RTTY, JS8 y Mercury);
- **AYUDA** abre la guía del modo; la guía de RADE es específica;
- **Subventanas**: JS8 Inbox y FreeDV Reporter se abren en ventanas flotantes, desplazables y no bloqueantes; la ventana CQ de RADE se abre dentro de la zona RADE. Escape o su cruz las cierran.
- **Cerrar** (✕) cierra el modo y restaura el contexto anterior.
- **BORRAR** borra los datos recibidos y reinicia el decodificador en CW, RTTY y Mercury.

En JS8, los registros MESSAGES y STATIONS se desplazan dentro de su marco; la disposición del modo permanece fija.

Las guías integradas están disponibles en cinco idiomas; documentan los ajustes, el uso y los botones de cada modo.

# 8. Frecuencias de llamadas {#frequences}

La selección de un modo con frecuencia de llamada (RTTY, SSTV, JS8, RADE), o las teclas de banda, aplica la frecuencia por defecto de la banda. RTTY, SSTV y JS8 siguen el perfil EU/US. RADE no tiene frecuencia por defecto en 30 m y 6 m; SSTV no la tiene en 60 m y 30 m.

## 8.1 FreeDV / RADE

| Banda | MHz | Modo V1 |
|---|---|---|
| 160m | 1.870 | LSB |
| 80m | 3,625 / 3,643 / 3,693 / 3,697 / 3,803 | LSB |
| 60m | 5,3685 / 5,4035 | USB |
| 40m | 7.177 / 7.197 | LSB |
| 20m | 14.236 / 14.240 | USB |
| 17m | 18.118 | USB |
| 15m | 21.313 | USB |
| 12m | 24.933 | USB |
| 10m | 28.330 / 28.720 | USB |

Sin frecuencia FreeDV de forma predeterminada en 30 m o 6 m. RADE V2 utiliza USB en todas las bandas, incluidas las indicadas como LSB para RADE V1.

## 8.2 SSTV

| Banda | MHz | Moda |
|---|---|---|
| 160m | 1.890 | LSB |
| 80m | 3.845 | LSB |
| 40m | 7.171 | LSB |
| 20m | 14.230 | USB |
| 17m | 18.160 | USB |
| 15m | 21.340 | USB |
| 12m | 24.940 | USB |
| 10m | 28.680 | USB |
| 6m | 50.950 | USB |

## 8.3 JS8

| Banda | MHz | Moda |
|---|---|---|
| 160m | 1.842 | USB-D |
| 80m | 3.578 | USB-D |
| 60m | 5.357 | USB-D |
| 40m | 7.078 | USB-D |
| 30m | 10.130 | USB-D |
| 20m | 14.078 | USB-D |
| 17m | 18.078 | USB-D |
| 15m | 21.078 | USB-D |
| 12m | 24.915 | USB-D |
| 10m | 28.078 | USB-D |
| 6m | 50.318 | USB-D |

## 8.4 RTTY

| Banda | MHz | Banda | MHz |
|---|---:|---|---:|
| 160m | 1.807 | 80m | 3.590 |
| 60m | 5.3545 | 40m | 7.040 |
| 30m | 10.140 | 20m | 14.080 |
| 17m | 18.100 | 15m | 21.080 |
| 12m | 24.920 | 10m | 28.080 |
| 6m | 50.300 | | |

# 9. Configuraciones, ayuda y accesos directos {#reglages-aide}

## 9.1 Menú

- **CONEXIÓN**: modelo, puerto, CI-V, indicativo de llamada, idioma, zona horaria, QRA;
- **IDIOMA DE LA INTERFAZ**: francés, inglés, español, italiano o portugués, en el primer inicio y en Configuración;
- **RECEPCIÓN**: AF, RF, silenciador, AGC, preamplificador, atenuador;
- **EMISIÓN**: alimentación, GANANCIA AUDIO USB (USB_AF), micrófono, compresor, VOX, TUNE;
- **SCOPE**: intervalo, velocidad, promedio, paleta, retención, pico;
- **AUDIO**: dispositivos y niveles;
- **MEMORIAS**: 16 canales;
- **EXPERTO CAT**: funciones Hamlib;
- **CONSOLA CAT**: intercambios y pedidos sin procesar;
- **SEGURIDAD**: contraseña remota y registro de conexiones, solo propietario del LAN;
- **ACERCA DE**: versión y créditos.

Los botones **AUDIO** y **MENÚ** de la barra superior abren su contenido dentro de la pantalla del transceptor, sin ventana.

## 9.2 Ayudas de modo

Los botones **AYUDA** de CW, RTTY, SSTV, JS8, Mercury y RADE abren una guía flotante no modal y desplazable. La guía de RADE es específica; las otras cinco comparten el mismo panel. Las guías están disponibles en cinco idiomas y documentan los ajustes, el uso y los botones de cada modo.

## 9.3 Atajos

| Clave | Acción |
|---|---|
| `Espace` | PTT mantenido |
| `↑` / `↓` | Acuerdo |
| `←` / `→` | No |
| `F` | Entrada directa de frecuencia |
| `M` | Modo siguiente |
| `B` | Siguiente banda |
| `+` / `−` | FA |
| `Échap` | Cerrar/silenciar PTT |

Los atajos se ignoran en los campos de entrada.

# 10. Archivos, Apagado y Mantenimiento {#fichiers-maintenance}

## 10.1 Estructura de árbol

```text
~/.config/shackcore-headless/
├── config.json
├── server.pid
├── server.log
├── auth-state.json
├── connections.log
├── privacy-state.json
└── tls/
    ├── shackcore-cert.pem
    ├── shackcore-key.pem
    └── lan-ip

~/.local/share/shackcore-headless/runtime/
├── .versión
├── nodo
└── aplicación/

~/ShackCore/              medios (raíz por defecto)
├── SSTV/rx
├── SSTV/tx
├── RADE/rx
├── RADE/tx
├── CQ/tx
├── RECORDER/rx
└── DIFFUSION/tx
```

## 10.2 Configuración

`config.json` contiene:

- perfil del operador;
- modelo, puerto, CI-V y velocidad fija;
- recuerdos;
- filtros;
- SCOPE;
- dispositivos de audio almacenados;
- Mensaje FreeDV;
- raíz de medios (`mediaRoot`, vacía por defecto).

No se incluyen archivos personales en AppImage.

## 10.3 Apagar

```bash
./ShackCore_Headless_1.0.49.AppImage --stop
```

## Actualización 10.4

Reemplace AppImage y reinicie. El lanzador:

- liberar los antiguos puertos HTTPS 7343, 7373 y 7443;
- detecta un servidor antiguo sin HTTPS y lo reinicia;
- reinstala el tiempo de ejecución si su huella digital ha cambiado.

Al iniciar, ShackCore comprueba la versión publicada en https://shackcore.eu. Una versión más reciente abre una ventana que propone abrir la página de descargas, sin descarga automática.

# 11. Solución de problemas {#depannage}

## 11.1 Sin acceso HTTPS

```bash
ss -ltnp | grep -E ':7300|:7343|:7373|:7388|:7443'
tail -50 ~/.config/shackcore-headless/server.log
```

Verifique que solo el nuevo servidor esté escuchando en 7300 y 7388.

## 11.2 No se muestra ningún certificado

El certificado se crea durante el inicio real. Marque `~/.config/shackcore-headless/tls/` e inicie sesión.

## 11.3 Falta audio

- utilice HTTPS 7388 o `http://127.0.0.1:7300/`;
- aceptar el certificado;
- haga clic en **ACTIVAR AUDIO**;
- autorizar el micrófono;
- seleccione el CODEC USB y los auriculares.
- en un smartphone, si el sonido permanece en el auricular, seleccione **Speakerphone** en **Micrófono (PC)**; en vertical se preselecciona si existe;
- mantenga el micrófono TX activo (**Iniciar audio y micrófono automáticamente**) para que se aplique el enrutamiento móvil;
- las elecciones de audio de un smartphone o un PC remoto se guardan en el navegador de ese cliente, no en el servidor; borrar los datos del sitio las elimina.

## 11.4 Puerto serie ocupado

El iniciador detiene los procesos del usuario que protegen el puerto. Un proceso raíz debe detenerse manualmente.

## 11.5 CAT ausente

```bash
rigctl -m 3073 -r /dev/ttyUSB0 -s 115200 f
```

Revisar cable, derechos, CI-V y `Unlink from [REMOTE]`.

## 11.6 PTT bloqueado

Suelta el botón o la barra espaciadora, presiona `Échap`, luego silencia el PTT en la estación. La seguridad del servidor se cierra después de 3 minutos.

## 11.7 El servidor no arranca

Si el lanzador muestra `FAILED: the server did not start` mientras `server.log` contiene el cartel, `[CAT] Données CAT lues` y luego `[SIGTERM] arrêt…`, el servidor arrancó y después fue detenido por el lanzador.

Compruebe la línea `Interface` del registro:

- `http://127.0.0.1:7300`: el servidor escucha correctamente en local;
- `http://<nombre-de-equipo>:7300`: el servidor se vinculó al nombre de host mediante una variable `HOST` heredada del shell (zsh la exporta por defecto).

Desde la versión 1.0.49, el lanzador ignora ese `HOST` y escucha en `0.0.0.0`. En una versión anterior:

```bash
env -u HOST ./ShackCore_Headless_1.0.48.AppImage
```

`SHACKCORE_HOST` permite elegir deliberadamente una dirección de escucha. `SHACKCORE_DEBUG=1` detalla las sondas de arranque.

# 12. Perfiles de uso: operador y SWL {#securite}

ShackCore distingue dos perfiles de acceso. La palabra **SWL** se utiliza en todos los idiomas; no se traduce.

## 12.1 Los dos perfiles

| Perfil | Uso | Acceso |
|---|---|---|
| Operador | propietario legítimo | completo: recepción, transmisión, ajustes, seguridad |
| SWL | demostración | solo recepción, duración limitada |

El perfil SWL es un modo de demostración. Nunca bloquea al propietario legítimo.

## 12.2 LAN fiable y acceso local

El LAN fiable es la subred IPv4 de la interfaz LAN principal del servidor. La detección es automática. La dirección de bucle local `127.0.0.0/8` también es local. Las demás direcciones, incluidas las IPv6, son remotas. ShackCore se utiliza directamente, sin proxy inverso; las cabeceras de proxy no se tienen en cuenta.

- un navegador del LAN fiable abre el perfil operador sin contraseña;
- una sesión de propietario = un navegador, una pestaña;
- para el propietario, se rechaza una segunda pestaña, un segundo navegador u otro dispositivo;
- la única sesión SWL puede compartirse entre pestañas del mismo navegador;
- una pestaña activa o en segundo plano permanece conectada, sin tiempo máximo de inactividad;
- actualizar la misma pestaña conserva la sesión;
- cerrar la última pestaña libera la sesión tras un breve margen.

El propietario local y el propietario remoto no pueden estar conectados al mismo tiempo. Si un propietario remoto está conectado y la estación se abre en el LAN, la recuperación local es inmediata y la sesión remota se revoca. Si el propietario local está conectado, cualquier intento remoto se rechaza.

## 12.3 Acceso remoto y contraseña

- sin contraseña configurada, el acceso remoto se limita al perfil SWL cuando está activado; si está desactivado, no es posible ningún acceso remoto;
- la contraseña es opcional durante la primera configuración en el terminal: introduzca la contraseña y pulse Intro, o déjela vacía y pulse Intro para un acceso remoto limitado a SWL; la entrada está oculta y nunca aparece en el resumen;
- después puede inicializarse, cambiarse o restablecerse desde **MENÚ → SEGURIDAD**, solo desde el LAN;
- reglas: 8 caracteres como mínimo, mayúscula, minúscula, número y carácter especial; sin lista de contraseñas prohibidas;
- almacenamiento con `scrypt` y sal aleatoria; la contraseña nunca se escribe en los registros;
- el inicio de sesión remoto con contraseña requiere HTTPS; la sesión usa una cookie `HttpOnly`, `SameSite=Strict`, `Secure` en HTTPS;
- no existe ninguna orden local para restablecer la contraseña.

Mientras hay un propietario conectado, la pantalla remota muestra un aviso con su indicativo y la conexión SWL no está disponible.

## 12.4 Perfil SWL

El perfil SWL solo está disponible cuando no hay ningún propietario conectado y el interruptor SWL está activado. Solo puede haber una sesión SWL activa. Puede compartirse entre pestañas del mismo navegador (por ejemplo el iframe de demostración y una nueva pestaña), pero se sigue rechazando desde otro navegador o dispositivo.

### Interruptor del perfil SWL

En **MENÚ → SEGURIDAD**, el propietario del LAN puede activar o desactivar el perfil SWL con un interruptor deslizante: **naranja = activado**, **gris = desactivado**. Está **activado por defecto**.

Cuando está desactivado, no se puede abrir ninguna sesión SWL; el botón **Conexión SWL** permanece visible pero en gris en la pantalla de conexión. Cualquier sesión SWL activa se cierra inmediatamente con un mensaje cordial y se conserva el bloqueo de 5 minutos. Los propietarios local y remoto no se ven afectados. El cambio se registra en el registro. Sin contraseña remota, no será posible ningún acceso remoto.

- duración estricta: **15 minutos** desde la apertura;
- permitido: sintonizar la frecuencia, cambiar o permutar VFO A/B, modo, filtro o anchura, recuperar una memoria, ajustar RF y SQL, así como filtros, PBT, NB, NR, notch, AGC, preamplificador y atenuador;
- el primer potenciómetro **AF del transceptor** se fuerza a **0** y se desactiva para SWL;
- RADE V1/V2: **RX ONLY** se fuerza, queda activo y bloqueado; el botón **REPORTER** abre el panel público en **solo lectura** (SWL no se registra como estación, ya que FreeDV Reporter no acepta el indicativo «SWL»); la transmisión permanece bloqueada;
- **EXPERT CAT** está completamente desactivado; los controles **METER** y **paso de sintonía** siguen activos;
- un cuenta atrás de 15 minutos aparece en la cabecera, entre el QRA y la fecha, con el formato «XX min : XX s antes de la desconexión»: **verde** hasta el último minuto y **rojo intermitente** durante el último minuto.
- prohibido: RIT, XIT, split, potencia TX, sintonizador/ATU, ganancia de micrófono, modificación de la configuración, CAT bruto, escritura de memorias, TUNE y toda transmisión (PTT, CW, RTTY, SSTV, JS8, Mercury, RADE, audio TX, transmisión automática);
- los botones y controles prohibidos siguen visibles pero en gris, también en formato vertical y cuadrado;
- el indicativo mostrado se sustituye por **SWL**;
- si el propietario llega durante una sesión SWL, aparece un mensaje cordial con una cuenta atrás de 10 segundos y después se desconecta la sesión;
- el fin de una sesión SWL, por cualquier causa, inicia un bloqueo SWL de 5 minutos;
- el bloqueo es global y se complementa con una restricción de IP/cookie; empieza en la desconexión efectiva;
- la pantalla de conexión muestra la cuenta atrás;
- el propietario nunca queda bloqueado por este plazo.

## 12.5 Prioridad del propietario y retorno SWL por defecto

Al desconectarse la última pestaña del propietario, ShackCore memoriza su contexto completo: frecuencias VFO A y VFO B, VFO activo, modo, filtro, anchura, AF, RF, SQL, potencia TX, ganancia de micrófono, preamplificador, atenuador, AGC, PBT, NB/NR/notch, RIT/XIT, split, paso de sintonía y modo del bargrafo.

Al abrir cada sesión SWL, ShackCore vuelve a aplicar el siguiente estado de escucha por defecto; el SWL nunca comienza con los ajustes dejados por el propietario ni por la sesión anterior. El mismo estado se aplica al final de cada sesión SWL —vencimiento de los 15 minutos, cierre voluntario, desconexión o expulsión por el propietario—:

- frecuencia: **7.100 MHz** en el VFO A;
- modo: **LSB** (voz), anchura **2400 Hz**;
- filtro: **FIL1**;
- **P.AMP OFF** y **ATT OFF**;
- **NB, NR y notch OFF**, PBT recentrado.

Mientras el propietario no recupere el control, estos ajustes permanecen en el estado por defecto anterior. Cuando el propietario se reconecta tras una sesión SWL, ShackCore restaura todos los ajustes que había dejado al final de su sesión, incluidos los modificados por el SWL. Si no existe un estado del propietario guardado, se usa como respaldo el estado presente al iniciar el servidor.

Un reinicio durante una sesión SWL aplica el retorno por defecto y conserva el contexto del propietario para su próxima conexión. Un reinicio después de la sesión SWL conserva ese mismo estado por defecto y la restauración diferida. El bloqueo de 5 minutos se aplica en ambos casos. El perfil SWL nunca puede dejar la estación en un estado incoherente ni impedir que el propietario recupere el control. El límite de una sola pestaña se aplica al perfil del propietario; la sesión SWL puede compartirse entre pestañas del mismo navegador.

Los dispositivos de audio del propietario (entrada RX, salida de escucha, micrófono TX y salida TX) se memorizan por separado: en su navegador y, como respaldo, en el servidor por dirección IP del propietario. No son modificados por una sesión SWL y se restauran al reconectarse.

## 12.6 Registro de conexiones

El registro se conserva 30 días en `connections.log`. Cada línea es un objeto JSON Lines con:

- fecha y hora UTC;
- dirección IP de origen;
- perfil (`operator`, `SWL` o `anonymous`);
- evento y detalle opcional.

Se registran las aperturas, rechazos, desconexiones, expulsiones, bloqueos y operaciones de contraseña. No aparece ninguna contraseña ni token de sesión. El registro se consulta en **MENÚ → SEGURIDAD**, solo desde el LAN del propietario.

## 12.7 Seguridad y privacidad

- los archivos de configuración, estado de acceso y registro se crean con permisos restrictivos;
- los paquetes no contienen ningún perfil personal;
- el certificado autofirmado cifra el enlace, pero no sustituye la contraseña remota;
- las solicitudes se protegen contra llamadas cross-origin; los intentos de contraseña están limitados;
- la autenticación, los registros de conexión y la configuración permanecen locales; los únicos datos enviados a un servicio remoto son los activados explícitamente en los ajustes de estadísticas.

## 12.8 Actualizaciones, estadísticas y privacidad

- Al iniciar, ShackCore compara su versión con la publicada en https://shackcore.eu. Una versión más reciente abre una ventana, en el idioma de la interfaz, que propone abrir la página de descargas; no se realiza ninguna descarga automática. La comprobación se puede desactivar en **MENÚ → SEGURIDAD**.
- El uso compartido de las estadísticas de versión y de la información de la estación está desactivado por defecto. El primer inicio ofrece una elección explícita, reversible en cualquier momento en **MENÚ → SEGURIDAD**.
- Si se activa el uso compartido de la estación, el indicativo, el nombre, el QRA y el modelo se cifran en ShackCore antes del envío. El servidor solo conserva el texto cifrado; la clave privada de descifrado permanece en el navegador del administrador.
- La presencia solo se comunica cuando el servidor, el enlace CAT, el audio y el acceso HTTPS están operativos. Al desactivar el uso compartido se detienen los envíos y se suprimen los datos correspondientes. El botón **Eliminar mis datos** borra la información de la estación.
- Política de privacidad: https://shackcore.eu/es/privacidad

# 13. Créditos y Licencias {#credits}

## 13.1 Diseño

**Patrick F1FQN**  
Asistencia IA: **DeepSeek Flash**  
Errores y sugerencias: **radio.f1fqn@gmail.com**

## 13.2 Componentes de terceros

| Componente | Rol | Licencia |
|---|---|---|
| Hamlib | CAT/rigctld | LGPL |
| Nodo.js | Tiempo de ejecución headless | MIT |
| radae_nopy | RADE V1 | BSD-2 |
| rade_c | RADE V2 | BSD-2 |
| Opus/FARGAN/LPCNet | Códec de voz | BSD/MIT |
| discurso | Remuestreo | BSD-3 |
| sstv (óxido) | ⟦Códec H15⟧ | MIT |
| ProfundoCW | CW decodificación | AGPL-3.0 |
| ProfundoRTTY | RTTY decodificación | MIT |
| JS8Call / WFWEB | ⟦Códec H21⟧ | GPL-3.0 |
| Mercury 1.9.28 / HERMES | Módem ARQ HF | GPL-3.0 o posterior |
| Web en tiempo de ejecución de ONNX | Inferencia | MIT |
| DSEG / Barlow / Inter | Fuentes | OFL-1.1 |
| FreeDV Reporter | Datos públicos | servicio |
| Clima abierto | Tiempo | servicio |

Los textos completos aparecen en `THIRD_PARTY_NOTICES.md` y fichero `licenses/`.

## 13.3 Licencia de proyecto

ShackCore se distribuye bajo **AGPL-3.0-only**. El código fuente correspondiente se proporciona con cada paquete.

---

# 14. Instalación y configuración en Raspberry Pi {#raspberry-pi}

ShackCore está disponible para PC Linux x86_64 y para Raspberry Pi. Esta sección describe la instalación, el primer arranque y la configuración en Raspberry Pi. Las versiones Windows y macOS están en desarrollo (véase el anexo 15).

## 14.1 Imagen SD BASE lista para usar

| Destino | Imagen SD BASE que grabar | AppImage ARM64 |
| --- | --- | --- |
| Raspberry Pi 2 v1.2, 3, 4, Zero 2 W, CM compatibles | `ShackCore_RPi234_ARMv8_BASE.img.xz` | `ShackCore_Headless_1.0.49_arm64.AppImage` |
| Raspberry Pi 5 | `ShackCore_RPi5_ARMv8_BASE.img.xz` | `ShackCore_Headless_1.0.49_arm64-pi5.AppImage` |

La imagen SD BASE ya es funcional: contiene una base ShackCore 1.0.36, el runtime Node.js, Hamlib 5, el servicio de arranque y la actualización automática. No hay que instalar un sistema operativo ni copiar una AppImage manualmente. Después de grabar la imagen, la estación arranca y el asistente de primer inicio configura ShackCore.

Las imágenes SD BASE son imágenes de base, sin número de versión: no se reconstruyen en cada actualización y se actualizan automáticamente al arrancar.

No descomprima las imágenes `.img.xz`: grávelas directamente en una tarjeta SD con [Balena Etcher](https://etcher.balena.io/). Se recomienda una tarjeta de 8 GB como mínimo. La imagen RPi5 es específica para Raspberry Pi 5; la imagen RPi234 cubre Raspberry Pi 2 v1.2, 3, 4, Zero 2 W y las placas CM compatibles.

La AppImage ARM64 sola está pensada para quienes quieren instalar ShackCore en su propio sistema Raspberry Pi OS o DietPi ARM64 ya instalado; no incluye la imagen SD. Es la misma para las dos variantes; los nombres de archivo `arm64` y `arm64-pi5` son distintos por las estadísticas de descarga. Hamlib 5 y Node.js están incluidos.

## 14.2 Grabación y arranque

1. Grabar la imagen correspondiente a la placa con Balena Etcher.
2. Conectar la Raspberry Pi a Ethernet y arrancarla. El primer arranque amplía la partición y puede tardar un minuto.
3. Dejar que la Pi termine el arranque. A continuación será accesible por SSH y, una vez configurada, mediante su interfaz web.

## 14.3 Primer inicio: SSH recomendado, consola de respaldo

El primer inicio de sesión recomendado se hace por SSH desde un equipo de la misma red:

       ssh shackcore@shackcore.local

La contraseña inicial es **shackcore**; se recomienda encarecidamente cambiarla en el primer inicio de sesión. El teclado de la sesión SSH es el de su ordenador: la disposición configurada en la Raspberry Pi no lo modifica.

Si se conecta un teclado físico a la Pi, aparece un menú de disposición del teclado **antes** del prompt de inicio de sesión. Se navega únicamente con las flechas y Enter. La imagen usa AZERTY por omisión; para un teclado QWERTY, elegir **US** o **GB**. El menú no aparece sin teclado y no afecta a la sesión SSH.

![Menú de disposición del teclado de la consola antes del inicio de sesión](img/rpi-keyboard-menu.png)

SSH sigue siendo el método recomendado porque evita cualquier ambigüedad de teclado. La consola sigue disponible como solución de respaldo.

## 14.4 Asistente de primer inicio

El primer inicio de sesión lanza el asistente de configuración. Propone:

- la elección del idioma (francés, inglés, español, italiano, portugués);
- la disposición del teclado de la consola (no se vuelve a preguntar si ya se eligió en el menú previo al inicio de sesión);
- el cambio de la contraseña predeterminada;
- el inicio de la instalación interactiva de ShackCore.

![Asistente de primer inicio: elección del idioma](img/rpi-language-menu.png)

## 14.5 Configuración de ShackCore en Raspberry Pi

La instalación interactiva solicita el modelo de equipo, el indicativo, el nombre o apellido, el país, la zona horaria, el QRA, el puerto USB/CAT y, opcionalmente, una contraseña de acceso remoto. Después valida el enlace USB/CAT, guarda la configuración e inicia el servicio en segundo plano.

![Asistente de configuración de ShackCore: idioma, modelo, estación, QRA y puerto USB](img/setup-1.png)

![Contraseña remota, resumen, validación USB/CAT e inicio en segundo plano](img/setup-2.png)

Una vez configurado, el servicio se inicia automáticamente en cada arranque. Para relanzar el asistente:

       shackcore-setup

## 14.6 Actualizaciones automáticas

La imagen BASE ya es funcional y gestiona sus actualizaciones: en el caso normal no es necesario conectarse a la Raspberry Pi para depositar una AppImage.

Al arrancar, `shackcore-update.service` comprueba el manifiesto publicado en `https://shackcore.eu/api/version`. Si hay una versión ARM64 más reciente, se descarga, se comprueban su arquitectura, versión y suma SHA-256, se guarda la versión actual en `/var/backups/shackcore/` y después se instalan la nueva AppImage y su runtime antes de que arranque ShackCore. Una AppImage x86_64 se rechaza siempre.

El menú final del asistente también permite comprobar e instalar una actualización. La actualización manual sigue siendo posible en un sistema sin conexión: copiar una AppImage ARM64 en `/home/shackcore/updates/` (SFTP/SCP) y reiniciar la Pi; `shackcore-update.service` la comprueba y la instala.

## 14.7 Acceso, red y seguridad

Una vez configurado, abrir:

       https://shackcore.local:7388/

El certificado HTTPS es auto-firmado: aceptar el aviso una vez. El inicio de sesión root por SSH está desactivado; la administración se hace con `sudo` (o `sudo -i`). Cada tarjeta genera sus propias claves SSH y su propio certificado.

Para varias Raspberry Pi en la misma red, modificar `shackcore-hostname` en la partición de arranque antes del primer arranque.

# 15. Anexo — Windows y macOS {#annexes}

Las versiones Windows y macOS están en desarrollo; sus secciones de descarga se activarán cuando estén disponibles.

Este manual es común a las versiones PC Linux x86_64 y Raspberry Pi. Los cinco idiomas (francés, inglés, español, italiano, portugués) están disponibles en la sección Descargas del sitio.

La ficha de funcionamiento de ShackCore-Headless se incluye al final de este manual.
