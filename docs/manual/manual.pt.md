# Sobre este manual

Este manual descreve o **ShackCore 1.0.49**, software de controlo remoto para transcetores compatíveis com o protocolo CAT / CI-V da ICOM. O servidor funciona em Linux (PC x86_64 ou Raspberry Pi); as versões Windows e macOS estão em desenvolvimento. A configuração inicial é feita no terminal e a utilização num navegador.

**Design: Patrick F1FQN**  
**Assistência IA: DeepSeek Flash**  
**Bugs e sugestões: radio.f1fqn@gmail.com**  
**WEB**  
**Grupo Telegram:** [https://t.me/shackcore](https://t.me/shackcore)  
**GITHUB:** [https://github.com/F1FQN/shackcore-headless](https://github.com/F1FQN/shackcore-headless)

> **Transmissão real.** ShackCore pode controlar PTT, CAT e áudio a partir de um transmissor. Verifique a antena, a frequência, a potência, o modo e a presença de um operador antes de qualquer transmissão.

> **Garantia e suporte.** Este software é fornecido sem qualquer garantia. O suporte comunitário está disponível através do grupo Telegram: [https://t.me/shackcore](https://t.me/shackcore). Informações e transferências: **WEB**.

> **Independência e marcas.** O ShackCore é um projeto independente, sem afiliação, aprovação ou patrocínio de qualquer fabricante. Os nomes de modelos e marcas mencionados pertencem aos respetivos proprietários e são utilizados apenas para descrever a compatibilidade. Este software não está de modo algum afiliado a qualquer fabricante.

# Índice

1. [Apresentação](#presentation) <span class="toc-page">4</span>
2. [Instalação](#installation) <span class="toc-page">8</span>
3. [Configuração no terminal](#configuration-terminal) <span class="toc-page">10</span>
4. [Ligação com a estação](#connexion-poste) <span class="toc-page">14</span>
5. [HTTPS, rede e áudio](#https-reseau-audio) <span class="toc-page">16</span>
6. [Interface do navegador](#interface-navigateur) <span class="toc-page">19</span>
7. [Modos de trabalho](#modes) <span class="toc-page">24</span>
8. [Frequências de chamada](#frequences) <span class="toc-page">33</span>
9. [Definições, ajuda e atalhos](#reglages-aide) <span class="toc-page">36</span>
10. [Ficheiros, paragem e manutenção](#fichiers-maintenance) <span class="toc-page">38</span>
11. [Resolução de problemas](#depannage) <span class="toc-page">40</span>
12. [Perfis de utilização: operador e SWL](#securite) <span class="toc-page">42</span>
13. [Créditos e licenças](#credits) <span class="toc-page">46</span>
14. [Instalação e configuração no Raspberry Pi](#raspberry-pi) <span class="toc-page">47</span>
15. [Anexo — Windows e macOS](#annexes) <span class="toc-page">52</span>
# 1. Apresentação {#presentation}

## 1.1 ShackCore

O ShackCore é um software cliente-servidor de controlo de transcetor. O servidor corre em Linux e a interface é utilizada num navegador web, no computador, tablet ou smartphone.

O software permite o controlo local, o controlo remoto na rede local e o controlo remoto através da Internet. O acesso remoto está protegido por palavra-passe e o perfil SWL permite, opcionalmente, partilhar a receção em modo de escuta apenas.

O ShackCore não abre **nenhuma janela da aplicação**. O terminal é utilizado apenas para:

- criar o perfil do operador no primeiro lançamento;
- testar e validar o link USB/CAT;
- iniciar o servidor em segundo plano;
- parar o servidor.


## 1.2 Funções disponíveis

- controlo local, controlo remoto na rede local e controlo remoto através da Internet;
- acesso protegido por palavra-passe e perfil SWL de receção apenas;
- interface e documentação em cinco línguas;
- verificação de versão no arranque, consentimento reversível e estatísticas de estação cifradas;
- servidor Linux como AppImage único e clientes de navegador multiplataforma;

- VFO A/B, grelha **100 Hz** por defeito (10 Hz com RIT/XIT ou após auto-alinhamento), passo por defeito **100 Hz**;
- LSB, USB, AM, FM, CW, RTTY, DATA e modos DATA associados;
- RTTY, SSTV, JS8 e MERCURY em DATA por predefinição, com alternância DATA/SSB memorizada por modo; RADE bloqueado em DATA;
- sincronização NTP do servidor e ajuste automático do relógio do IC-7300;
- filtros FIL1/2/3, PBT, NB, NR, entalhe, AGC (LEDs F/M/S);
- S-meter, potência, SWR, ALC, compressão;
- âmbito RF real do IC-7300, cascata e calibração automática;
- scope 3D em perspetiva, waterfall 2D, cursor e banda passante sincronizados, cores alinhadas com o waterfall;
- botão SCOPE 2D/3D, média dedicada do waterfall OFF/×2/×4/×8 e 60 m protegido do bloqueio com passagem automática para CENTER;
- AUDIO e MENU integrados no ecrã principal, com perfis de voz e BEEP ROGER; o BIP ROGER só está ativo em LSB, USB, AM e FM;
- graduações dos espetros CW, RTTY, SSTV, JS8 e RADE alinhadas com o espetro principal;
- modo CW integrado no ecrã principal com o scope RF original;
- todos os modos CW, RTTY, JS8, SSTV, Mercury e RADE V1/V2 integrados no ecrã principal com o scope RF original, apresentação compacta e rail de ações LOG/MACROS/AJUDA;
- PTT e microfone Bluetooth (INRICO B01/B02) via HFP/SPP ou relé no PC do navegador;
- subjanelas flutuantes JS8 Inbox e FreeDV Reporter; a janela CQ de RADE fica dentro da área RADE;
- bloco DEFINIÇÕES com faders horizontais de precisão, incluindo GANHO MICRO USB (MICGAIN) e POTÊNCIA TX;
- regulação GANHO ÁUDIO USB (USB_AF) em MENU → EMISSÃO;
- 16 memórias persistentes;
- PTT por botão ou barra de espaço, segurança do servidor;
- Áudio USB recebido e micro TX para USB CODEC;
- CW, RTTY, SSTV, JS8, Mercury 1.9.28, FreeDV RADE V1/V2 e FreeDV Reporter;
- livro de registo QSO persistente, importação/exportação ADIF e macros por modo;
- RTTY: perfis de demodulação, segundo descodificador e AFC contínuo;
- SSTV: gravação automática no servidor e correção automática de inclinação;
- JS8: receção simultânea no servidor dos cinco submodos; os registos MESSAGES e STATIONS deslocam-se internamente;
- RADE V2 em USB, registo QSO a partir do FreeDV Reporter e filtros/pré-amplificador/atenuador por CI-V direto;
- gravador de áudio MP3 mono, incluindo descodificação RADE;
- transmitir um ficheiro WAV ou MP3, com STOP;
- ajuda integrada, consola CAT e separador Expert CAT.

## 1.3 Modelos suportados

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

O endereço CI-V de fábrica depende do modelo: apenas o IC-7300 está em `94h`. O endereço realmente configurado no menu CI-V do equipamento prevalece; o assistente propõe o endereço de fábrica do modelo e permite corrigi-lo.

## 1.4 Arquitetura

```text
Navegador  ← HTTP/HTTPS →  Servidor Node.js  ← Hamlib/rigctld →  IC-7300
                                  │
                                  └── áudio USB do PC (navegador)
```

CAT e PTT passam pelo servidor. O áudio é capturado e renderizado pelo navegador, com `getUserMedia` e `setSinkId`.

## 1.5 Limitações

- controlo CAT / CI-V por Ethernet: opção experimental à espera de comentários dos testadores;
- não concebido para tráfego de contest nem gestão de concursos;
- sem previsões de propagação, meteorologia, efemérides ou horóscopo (humor);
- sem cartografia;
- sem controlo de comutação de antenas;
- não faz café;
- sem pagamentos com cartão bancário nem pedidos de donativos PayPal.

# 2. Instalação {#installation}

## 2.1 Pré-requisitos

- PC Linux x86_64 ou Raspberry Pi (ver anexo);
- Hamlib 5 com suporte multicast, incluído na AppImage 1.0.49;
- `ffmpeg` para gravador MP3;
- cabo USB de boa qualidade, de preferência blindado, com ferrites de clip possíveis em cada extremidade;
- PulseAudio ou PipeWire com `parec` e `pacat` para a ponte de áudio;
- utilizador membro do grupo `dialout`;
- terminal interativo para a primeira configuração;
- browser recente.

```bash
sudo apt update
sudo apt install ffmpeg
sudo usermod -aG dialout "$USER"
```

Saia e volte a iniciar sessão após adicionar ao grupo.

Verifications:

```bash
rigctl --version
ls -l /dev/ttyUSB* /dev/ttyACM* 2>/dev/null
arecord -l
```

## 2.2 Instalação

```bash
unzip ShackCore_Headless_1.0.49.zip
cd ShackCore_Headless_1.0.49
chmod +x ShackCore_Headless_1.0.49 ShackCore_Headless_1.0.49.AppImage
./ShackCore_Headless_1.0.49
```

O lançador `ShackCore_Headless_1.0.49` força a operação sem FUSE. Arranca em todas as distribuições Linux x86_64, mesmo que o `libfuse2` não esteja instalado. O AppImage continua disponível para lançamento direto em sistemas equipados com FUSE.

Lançamento de emergência direto:

```bash
APPIMAGE_EXTRACT_AND_RUN=1 ./ShackCore_Headless_1.0.49.AppImage
```

O tempo de execução do Node. js está incluído: o Node não é necessário no sistema.

Clicar duas vezes em AppImage abre automaticamente uma janela de terminal.
O primeiro lançamento pede o perfil da operadora; se validação
USB/CAT falha, terminal permanece aberto com mensagem de erro e espera
a tecla Enter.



## 2.3 O que faz o primeiro lançamento

1. visor do assistente do terminal;
2. inserção de campos obrigatórios e, opcionalmente, da palavra-passe remota;
3. resumo e confirmação;
4. libertação da porta série;
5.º Teste de ligação USB/CAT;
6.º guardar a configuração;
7. instalação do runtime em segundo plano;
8. iniciar o servidor desanexado;
9.º volte ao prompt.

Nenhum browser abre automaticamente.

# 3. Configuração no Terminal {#configuration-terminal}

## 3.1 Campos solicitados

Todos os textos do guião estão em inglês, mas a primeira escolha **Interface language / Langue de l’interface** é apresentada em cinco idiomas.

| Pergunta | Conteúdo |
|---|---|
| **Interface language / Langue de l’interface** | Français, English, Español, Italiano ou Português |
| **Modelo** | IC-7800, IC-7200, IC-7700, IC-7600, IC-7410, IC-7100, IC-7300, IC-7850/7851, IC-7610, IC-9700, IC-705 e IC-7300 MK2 (CI-V USB + áudio USB) |
| **CI-V address (hex)** | endereço CI-V do equipamento, proposto com o valor de fábrica do modelo escolhido (ou o endereço já validado se o perfil for retomado); editável de `01` a `DF` |
| **indicativo** | sinal de estação |
| **Nome ou Apelido** | nome ou apelido do operador |
| **País** | país operador |
| **Fuso horário** | Zona IANA, lista filtrável |
| **QRA localizador** | localizador Maidenhead, por exemplo `JN25KT` |
| **Porta USB** | detetada porta série, por exemplo `/dev/ttyUSB0` |
| **Palavra-passe de acesso remoto (opcional)** | palavra-passe de acesso remoto; deixe vazia para permitir apenas o perfil SWL em remoto |

O endereço CI-V de fábrica depende do modelo: `94h` para o IC-7300, `8Eh` para o IC-7850/7851, `7Ah` para o IC-7600, etc. Se o equipamento estiver configurado com outro endereço, introduza esse valor.

A velocidade de série é **fixa em 115200 baud**. Não é solicitado: é obrigatório para a cascata.

As listas são navegadas com **↑ / ↓** e depois **Enter**. Para o fuso horário, a introdução de algumas letras filtra a lista.

![Assistente de primeiro arranque: língua, modelo, estação, QRA e porta USB](img/setup-1.png)

## 3.2 Resumo e recuperação

Depois de entrar:

```text
Configuration summary
  Language     : Português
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

Depois :

```text
Usar estas definições?
  > Yes, continue
    No, start over
```

Escolher **Não, recomeçar** inicia toda a configuração novamente.

![Palavra-passe remota, resumo, validação USB/CAT e arranque em segundo plano](img/setup-2.png)

## 3.3 Libertar a porta série

Antes do teste, o inicializador:

1. desligue o servidor ShackCore antigo se estiver a ser executado;
2. procura processos que contenham `/dev/ttyUSBx`;
3. interrompe o `rigctld` / `rigctl` associado;
4. interrompe outros processos do utilizador que protegem a porta;
5. exclui os bloqueios `/var/lock/LCK..ttyUSBx` ou `/run/lock/LCK..ttyUSBx` expirados;
6. inicia o teste CAT.

Os processos ancestrais do terminal e os que pertencem a outro utilizador estão protegidos. Um processo raiz que protege a porta deve ser interrompido manualmente.

## Validação 3.4 USB/CAT

O teste é executado:

```text
rigctl -m <modèle> -r <port> -s 115200 -c <adresse CI-V> f
```

Uma frequência digital válida confirma a ligação.

Em caso de falha:

```text
Teste USB/CAT falhou. O que deseja fazer?
  > Repetir o teste USB/CAT
    Alterar a porta USB
    Recomeçar com todas as definições
    Sair sem iniciar
```

A configuração só é guardada após sucesso.

# 4. Ligação com a estação {#connexion-poste}

No arranque, se o teste USB/CAT falhar, ShackCore escreve a trama CI-V `18 01` diretamente na porta série, sem passar pela abertura Hamlib que falha quando a estação de trabalho está completamente em espera. Aguarda 4,5 segundos para que o CI-V esteja disponível e depois repete o teste. Se não for bem-sucedido, a sequência do botão POWER será reproduzida automaticamente.

## 4.1 Definições IC-7300

No menu da estação:

1. **SET → Conectores → CI-V**
   - *Endereço CI-V*: `94h` para IC-7300
   - *Porta USB CI-V*: **`Unlink from [REMOTE]`**
   - *Taxa de transmissão USB CI-V*: **`115200`** (definição da porta USB CI-V, distinta de *Taxa de transmissão CI-V*)
   - *CI-V USB Echo Back*: **`OFF`**
   - *CI-V Transceive*: **`OFF`** recomendado; mantê-lo em `ON` acrescenta tráfego CI-V.
   - *Taxa de transmissão CI-V*: `115200` apenas para a porta `[REMOTE]`; não substitui *Taxa de transmissão USB CI-V*.
2. **SET → Conectores → Entrada MOD**: `USB`
3. **Nível MOD USB**: aproximadamente 50%
4. **ENVIO USB**: `OFF` se o PTT for controlado por CAT
5. **USB Keying (CW)** e **USB Keying (RTTY)**: `OFF` se o keying for controlado por CAT
6. **Nível de saída AF ACC/USB**: aproximadamente 50%
7. **SQL AF ACC/USB**: `OFF (OPEN)` para que o áudio USB permaneça disponível
8. desative o monitor e o VOX para evitar feedback.

Depois de alterar *Porta USB CI-V* ou *Taxa de transmissão USB CI-V*, reinicie o ShackCore. Sem *Unlink from [REMOTE]*, *Taxa de transmissão USB CI-V* não é utilizada.

O ShackCore sincroniza o relógio do servidor por NTP e ajusta o relógio do IC-7300 no arranque e depois de hora a hora. O ajuste é feito no início de um minuto; os segundos não podem ser ajustados por CI-V nesta estação. Em caso de falha (estação desligada, PTT ativo, NTP não sincronizado), o ShackCore tenta novamente a cada minuto.

> **Cadência do scope:** O fluxo SSE do ShackCore está a 10 Hz, mas a cadência real depende dos quadros CI-V da estação. Um quadro do IC-7300 ocupa cerca de 475 bytes. Cerca de 4 imagens/s correspondem a ~19.200 baud: verifique *Taxa de transmissão USB CI-V* = `115200` e *Porta USB CI-V* = `Unlink from [REMOTE]` antes de procurar noutro lado.

## 4.2 Definições guardadas

| Parâmetro | Valor |
|---|---|
| Moda | hamlib local |
| Modelo | de acordo com o assistente |
| Porto | `/dev/ttyUSB0` ou detetado |
| Velocidade | **115200 fixo** |
| Endereço CI-V | dependendo do modelo |
| Reconexão | ativado |

![Definições de ligação](img-pt/connection.png)

## 4.3 CATConsola

A consola, em **MENU → CONSOLE CAT**, apresenta os frames `→` e `←`, permite filtrar e enviar comandos em bruto:

```text
f
m USB 2400
l AF 0.5
u NB 1
T 1
```

Um comando incorreto pode modificar a posição: utilize-o com precaução.

# 5. HTTPS, rede e áudio {#https-reseau-audio}

## 5.1 Portas

| Uso | Endereço |
|---|---|
| HTTP local | `http://127.0.0.1:7300/` |
| Rede HTTP | `http://<IP>:7300/` → redirecionar |
| Rede HTTPS | `https://<IP>:7388/` |

O servidor escuta em `0.0.0.0`.

## 5.2 Certificado auto-assinado

Na primeira inicialização, o inicializador cria um certificado para o endereço de rede:

```text
~/.config/shackcore-headless/tls/shackcore-cert.pem
~/.config/shackcore-headless/tls/shackcore-key.pem
~/.config/shackcore-headless/tls/lan-ip
```

O certificado contém `localhost`, `127.0.0.1` e o endereço IP do PC.

A abertura de `http://<IP>:7300/` redireciona para `https://<IP>:7388/`. O browser apresenta um aviso: **Avançado → Continuar**.

O certificado é autoassinado: não substitui a autenticação nem um certificado público.

## 5.3 Porque é que o HTTPS é necessário para o áudio

Os browsers apenas permitem `getUserMedia` e `enumerateDevices` num **contexto seguro**:

- `https://...` ;
- `http://localhost` ou `http://127.0.0.1`.

Um endereço `http://192.168.x.x` não é seguro. O navegador:

- não pede autorização de microfone;
- não devolve nenhum dispositivo real;
- deixa as listas em “default”.

O acesso HTTPS na porta 7388 corrige este ponto.

## 5.4 Escolha de dispositivos de áudio

1. abra o `https://<IP>:7388/` no PC ligado à estação;
2.º clique em **ATIVAR ÁUDIO**;
3. permitir microfone;
4.º clique em **AUDIO** no canto superior direito (ou abra **MENU → ÁUDIO**);
5.º selecione o USB CODEC **analógico** para a entrada RX;
6.º selecione USB CODEC **IEC958** para a saída TX;
7.º selecione o auscultador do PC como saída de audição;
8. teste com **TESTE 1 kHz**.

A entrada RX deve ser **Codec de áudio estéreo analógico PCM2901**. Entradas
`IEC958`, `S/PDIF`, `Digital` e `Monitor` são ocultados automaticamente.
Na inicialização, ShackCore corrige o perfil PCM2901 se a entrada for alterada para
digitais: `output:iec958-stereo+input:analog-stereo`.

![Audio panel](img-pt/audio.png)

O CODEC USB não é proposto como saída de escuta: fica reservado à transmissão.

### Microfone Bluetooth (INRICO B01, B02PTT)

Um auricular ou microfone Bluetooth emparelhado com o PC que executa o
ShackCore pode expor apenas o altifalante no perfil A2DP; o seu microfone não
aparece então na lista **Microfone (PC)**. Selecione o auricular como saída de
escuta (INRICO B01, B02PTT…) ou clique em **MICROFONE BLUETOOTH** no cartão TX:
o ShackCore muda a placa Bluetooth para o perfil HFP `headset-head-unit`,
atualiza a lista e pré-seleciona o microfone do mesmo dispositivo. A
reprodução passa para qualidade de telefonia enquanto este perfil estiver
ativo. A partir de um posto remoto, mude o auricular Bluetooth desse posto
para o perfil HFP nas definições de áudio do sistema.

### PTT Bluetooth (INRICO B01, B02PTT)

O botão PTT do B01/B02 não é uma tecla do teclado. É anunciado pelo comando HFP
`AT+XEVENT=TALK,1` ao premir e `AT+XEVENT=TALK,0` ao soltar; alguns dispositivos
usam também o serviço SPP (GAIA) com `+PTT=P` / `+PTT=R`. O ShackCore escuta esses eventos no PC servidor — ou no PC do navegador
através do relé descrito abaixo — e aciona diretamente o PTT do transceptor, como a
barra de espaços, com libertação imediata. Com o serviço da imagem Raspberry Pi (capacidade `CAP_NET_RAW`), o ShackCore
lê esses comandos HFP de forma passiva através do monitor Bluetooth do kernel.
Sem essa capacidade, ativa temporariamente o registo de depuração do backend
Bluetooth do WirePlumber/PipeWire (tópico `spa.bluez5.native`) e lê o diário
systemd do utilizador; o nível de registo é restaurado ao encerrar. O B01/B02 deve estar emparelhado, ligado e em perfil HFP (microfone
selecionado) no PC que o utiliza: o PC servidor em modo local, ou o PC do
navegador com o relé descrito abaixo. Os dispositivos cujo nome contém
`B01`, `B02`, `INRICO`, `PTT` ou `RSM` são detetados automaticamente.
`SHACKCORE_BT_PTT_MAC=XX:XX:XX:XX:XX:XX` aponta para um dispositivo específico e
`SHACKCORE_BT_PTT=0` desativa a escuta. O caminho SPP usa `python3-dbus` e
`python3-gi` quando disponíveis.


Se o B01/B02 estiver emparelhado noutro PC que não o servidor (navegador
remoto), o servidor não vê esse Bluetooth. Nesse PC, na sessão gráfica e com
Node.js e `xdotool`, executar: `node tools/bluetooth-ptt-client.js`. O relé
escuta o HFP local e simula a barra de espaços; manter o separador do ShackCore
em primeiro plano, sem um campo de texto ativo. Se o servidor e o navegador estiverem no mesmo PC, o relé não precisa de injetar Espaço: se for iniciado pelo autostart, suspende-se automaticamente. Para o iniciar automaticamente em cada sessão gráfica: `tools/install-bt-ptt-client-autostart.sh` (remover com `--remove`). O relé consulta `/api/health` em `127.0.0.1:7300` e `127.0.0.1:7388`: se detetar um servidor ShackCore local, suspende-se automaticamente e retoma assim que esse servidor desaparecer. A entrada de autostart permanece instalada.

## 5.5 Áudio remoto e navegador

O áudio do rádio é captado no lado do servidor. A partir de outro PC, o browser utiliza periféricos próprios (auscultador, microfone e altifalante internos, Android). O CODEC do rádio permanece ligado ao PC servidor: ShackCore transporta o áudio do rádio através de um servidor WebSocket ↔ ponte de browser, com `parec`/`pacat`. Selecione os auscultadores ou colunas locais em **ÁUDIO**; PTT e áudio funcionam remotamente. O servidor deve ter `parec` e `pacat` (PipeWire/PulseAudio) e USB CODEC como fonte/saída de áudio.

As escolhas de microfone e saída de um smartphone ou de um PC remoto são guardadas no navegador desse cliente. Para o proprietário, é também conservada uma cópia de segurança no servidor, por endereço IP, restaurada quando o armazenamento local está vazio. Uma sessão SWL utiliza o seu próprio armazenamento local e não pode alterar estas definições. As etiquetas do PC servidor não se aplicam a esses dispositivos. Em retrato, o microfone **Speakerphone** é pré-selecionado quando existe; uma escolha manual (auricular, microfone USB, etc.) tem prioridade. Para ouvir o som pelo altifalante do telefone, manter **Iniciar áudio e microfone automaticamente** selecionado ou ativar o microfone TX; caso contrário, selecionar **Speakerphone** em **Microfone (PC)**. Apagar os dados do site elimina estas definições locais.

# 6. Interface do navegador {#interface-navigateur}

## 6.1 Ecrã principal

O ecrã inclui:

- banner superior: modelo, indicativo, CAT, hora, tempo, menu;
- coluna da esquerda: fonte de alimentação, filtros, memórias, níveis;
- centro: VFO, frequência, medidor S, mira, cascata, interruptores;
- coluna direita: RIT/XIT, volante, modos, bandas, TUNE/PTT;
- banner inferior: estado e atalhos; apenas para o proprietário, carga de CPU, memória RAM e espaço livre do suporte de média (SD, USB ou disco).
- sob o scope: teclas de ecrã SCOPE, SPECTRUM, AUTO TUNE, SPAN, HOLD e METER;


## 6.2 Frequência e VFO

- VFO A/B, troca e cópia;
- grelha **100 Hz** por defeito: as frequências terminam em 0;
- o passo de 10 Hz só está disponível com RIT/XIT ativo ou temporariamente após um auto-alinhamento;
- um ajuste manual de frequência reativa o bloqueio dos 100 Hz;
- **passo por defeito: 100 Hz**;
- clique no âmbito do QSY;
- mostrador do painel;
- setas `↑`/`↓` para sintonizar, `←`/`→` para afinação.

## 6.3 Modos e filtros

Botões de modo: LSB, USB, AM, FM, CW, RTTY, SSTV, JS8, RADEv1, RADEv2, MERCURY, DADOS.

Os filtros FIL1/2/3 são específicos do modo. CW e RTTY utilizam FIL1 por defeito.

RTTY, SSTV, JS8 e MERCURY usam o modo DATA por predefinição. Quando uma destas janelas está aberta, o botão DATA alterna DATA ↔ SSB sem a fechar; a escolha é memorizada por modo e mantida nas mudanças de banda. RADE V1/V2 permanece bloqueado em DATA. Os indicadores acendem o modo, DATA e LSB/USB de acordo com o modo realmente aplicado. No modo DATA, NR, NB, entalhe e COMP são desativados e restaurados na saída; COMP permanece ativo em voz LSB/USB. Os modos DATA são transitórios: ao recarregar ou reconectar, o ShackCore restaura o contexto de voz anterior (modo, frequência, filtro, largura). O SSTV regressa a FIL1 (2400 Hz) ao abrir.

O botão AGC apresenta o modo atual:

```text
AGC-F  FAST
AGC-M  MID
AGC-S  SLOW
AGC-O  OFF
```

Três pequenos indicadores verdes empilhados indicam o modo ativo: FAST em cima,
MID ao meio, SLOW em baixo. O AGC-O não acende nenhum indicador.

## 6.4 Memórias

As 16 memórias contêm o nome, a frequência, o modo, o filtro, a largura e o estado do TUNER.

## 6,5 S-metros e medidores TX

Dois VU-metros analógicos ocupam o lado direito do ecrã. Em receção mostram o S-meter e o nível do PC. Em transmissão passam automaticamente aos pares POTÊNCIA/ROE e ALC/COMP; o botão METER alterna esses dois pares durante a transmissão.

## 6.6 Escopo RF

O osciloscópio utiliza os quadros CI-V reais do IC-7300. Ele sugere:

- span total de 5 kHz a 1 MHz, apresentado como semi-largura (±2,5 kHz a ±500 kHz);
- retenção e retenção de pico;
- paletes;
- clique para sintonizar;
- clique duas vezes para centrar;
- **AUTO TUNE** para bloquear uma portadora estável, e tecla de ecrã **SPAN** para mudar a largura.
- os espetros das janelas CW, RTTY, SSTV, JS8 e RADE usam as graduações do espetro principal: 7 marcadores de frequência, 5 níveis em dB e etiquetas legíveis.

O fluxo SSE é enviado a 10 Hz, mas a cadência real dos novos quadros depende do CI-V e da estação. Um quadro do IC-7300 ocupa cerca de 475 bytes: cerca de 4 imagens/s correspondem a ~19.200 baud. Verifique *Taxa de transmissão USB CI-V* = `115200` e *Porta USB CI-V* = `Unlink from [REMOTE]`, depois compare SLOW/MID/FAST com o ecrã da estação.

### 6.6.1 Scope 3D

O botão **SCOPE** alterna entre a vista 2D e a vista 3D. A vista 3D conserva o waterfall 2D, o cursor e a banda passante do 2D e usa as mesmas cores do waterfall. As graduações, a grelha de base e as linhas de fuga permanecem visíveis. Em **60 m**, o scope passa automaticamente para **CENTER** para receber as tramas e repõe o modo memorizado ao sair da banda.

![Scope 3D com waterfall 2D](img-pt/scope3d.png)

## 6.7 PTT

- mantenha pressionado o botão PTT;
- mantenha a barra de espaço fora do campo de entrada;
- solte para parar;
- em RADE, o PTT principal mantém a trama EOO e a sinalização FreeDV Reporter;
- corte de segurança após 3 minutos;
- solte se a interface desaparecer.

## 6.8 Gravador de áudio

O botão **RECORDER**, no canto inferior direito, substitui o antigo botão MENU.
O MENU permanece acessível no canto superior direito.

- **primeiro clique**: inicia a gravação do áudio atual;
- o ponto vermelho pisca durante a gravação;
- **segundo clique**: pára a gravação e grava-a no servidor em `RECORDER/rx`;
- o ficheiro é um **MP3 mono**, 22,05 kHz, 32 kbit/s;
- a gravação segue o volume de audição e também capta a voz descodificada
  quando **RADE** está ativo;
- as gravações consultam-se e descarregam-se em **Definições → MÉDIA**;
  só se a gravação no servidor falhar é que o browser descarrega um ficheiro de reserva.

A gravação requer que o áudio RX esteja ativo. A conversão de MP3 é
realizado por `ffmpeg` no servidor.

## 6.9 Transmissão de áudio

O botão **BROADCAST** abre a biblioteca de ficheiros guardados em
`DIFFUSION/tx`; **ADICIONAR DO PC** copia um ficheiro **WAV** ou **MP3**
local para essa pasta. O ficheiro é lido do servidor, descodificado por
`ffmpeg` e depois transmitido para o CODEC USB com o PTT CAT.

- o botão **STOP** interrompe a transmissão e liberta o PTT;
- a transmissão é independente do modo de audição atual;
- também funciona quando a modo RADE está aberta;
- o ficheiro é reproduzido em mono de 48 kHz para o CODEC;
- o PTT existente e a segurança do servidor permanecem ativos.

Os botões RECORDER, BROADCAST e STOP ocupam três áreas de largura
idêntico no canto inferior direito.

> **Perfis automáticos por modo.** Ao abrir CW, RTTY, SSTV, JS8, RADE ou Mercury, o ShackCore aplica AGC rápido, desliga o compressor, ajusta a largura e limita a potência TX conforme o modo. Os valores anteriores são restaurados ao fechar, sem substituir um ajuste alterado manualmente. A opção desativa-se em **Receção → Perfis automáticos por modo**. O ganho RF permanece manual. Em SSTV, o indicativo é incorporado na imagem e o watchdog PTT é prolongado até à duração do modo. A correção de inclinação é ajustável manualmente na janela SSTV e um ID CW pode ser adicionado após a imagem.

### Armazenamento de média

Os média dinâmicos são agrupados numa raiz única, `~/ShackCore` por predefinição (ou `SHACKCORE_MEDIA_DIR`, ou `mediaRoot` na configuração):

- `SSTV/rx`: imagens SSTV recebidas, auto-gravação, gravação manual e galeria;
- `SSTV/tx`: imagens preparadas para emissão;
- `RADE/rx` e `RADE/tx`: reservados para média RADE;
- `CQ/tx`: biblioteca CQ MP3/WAV e mensagens CQ de voz gravadas;
- `RECORDER/rx`: gravações MP3 recebidas;
- `DIFFUSION/tx`: ficheiros de áudio preparados para difusão.

O botão **GALERIA SSTV** lê `SSTV/rx`. O separador **MÉDIA** das definições mostra estes caminhos e permite importar ficheiros antigos, em especial os MP3 guardados pelo navegador. As antigas pastas `~/Images/ShackCore-SSTV` (ou `~/Pictures/...`) e `public/cq` são copiadas uma só vez para a nova raiz no primeiro arranque. Um CQ de voz ainda guardado no navegador é migrado para `CQ/tx` no primeiro início de sessão do proprietário.

Num servidor headless, a raiz fica guardada no servidor, por predefinição na pasta pessoal da conta de serviço; pode escolher-se um disco externo com `SHACKCORE_MEDIA_DIR` (por exemplo `/mnt/radio/ShackCore`). Em modo USB, coloque o AppImage numa pasta chamada `ShackCore` (ou um ficheiro `ShackCore.portable` ao lado do AppImage): os média e a configuração passam a ser portáteis, sendo a configuração anterior copiada no primeiro arranque.

As bibliotecas de média abrem-se dentro da área do modo que as abre (ou do ecrã do transceptor para a difusão), e não como uma sobreposição em ecrã inteiro.

# 7. Modos de trabalho {#modes}

Os modos RTTY, SSTV, JS8, Mercury e RADE V1/V2 estão integrados no ecrã principal com CW e o scope RF original. A apresentação compacta cabe num único ecrã: waterfall reduzido, filtros no cabeçalho entre VFO B e os bargrafos e um rail vertical para LOG, MACROS e AJUDA. Não é necessário deslocar a página; apenas os registos de conteúdo se deslocam.

## 7.1 CW

![CW Modo](img-pt/cw.png)

- modo CW integrado no ecrã principal, sem janela dedicada nem segundo espetro;
- scope RF e waterfall originais reduzidos, com graduações finas;
- cabeçalho VFO A/B, bargrafos S-meter / PO / ALC e estado do descodificador;
- filtros no cabeçalho entre VFO B e os bargrafos; ações AUTO, MULTI, 2.º tom, SCAN, LOG, MACROS e AJUDA no rail de ações;
- descodificação DeepCW;
- **MULTI**: segundo descodificador DeepCW, 2.º tom ajustável ou escolhido por **SCAN**; o bloco de receção é dividido em dois painéis iguais, cada um com o seu próprio deslocamento;
- velocidade estimada, tom e estado do áudio;
- mensagem, velocidade 10–40 WPM, ENVIAR/STOP e manipulador interno do IC-7300;
- FIL1 (500 Hz por defeito, alargado automaticamente para shifts alargados);
- BIP ROGER desativado automaticamente em CW; só está ativo em LSB, USB, AM e FM;
- botão **✕** do cabeçalho para voltar ao ecrã principal e ao contexto de voz.

## 7.2 RTTY

![Modo RTTY](img-pt/rtty.png)

- AFSK 45,45 baud padrão, velocidades alargadas de 45,45 a 300 Bd;
- shift 170 Hz padrão, ajustável de 170 a 850 Hz;
- tons mark/space calculados em torno do centro de áudio;
- Baudot/ITA2 5 bits;
- descodificador clássico, DeepRTTY opcional limitado a 45,45 Bd / 170 Hz;
- perfis **FLAT**, **FLUTTER**, **SELECTIVE**, **SPREAD** e **AUTO**;
- segundo descodificador mostrado por baixo do descodificador principal;
- **AFC** contínuo e centragem automática pontual **AUTO**;
- indicativo detetado e alerta **CALL** opcional;
- FIL1 (500 Hz) por defeito;
- seletor USB/LSB e inversão;
- **DATA por predefinição**: LSB-D abaixo de 10 MHz, USB-D acima, **USB-D em 60 m**; o botão DATA permite voltar a LSB/USB;
- NR, NB, entalhe e COMP desativados em DATA e restaurados na saída;
- largura RTTY preservada nas mudanças de banda e entre DATA/SSB;
- rail de ações **LOG / MACROS / AJUDA**.

## 7.3 SSTV

![Modo SSTV](img-pt/sstv.png)

![Pré-visualização ampliada da imagem SSTV](img-pt/sstv-preview.png)

- 18 modos: Scottie, Martin, Robot, Wraase, Pasokon, PD;
- receção e desmodulação VIS 1200/1500/2300 Hz;
- transmissão de imagens;
- **MODELOS E RETOQUE**: modelos de sobreposição (indicativo, indicativo + QRA, barra info, moldura, CQ), texto livre, rotação, zoom e enquadramento antes da emissão;
- **ESCOLHER IMAGEM** abre a biblioteca `SSTV/tx`; **ADICIONAR DO PC** copia uma imagem PNG, JPEG ou WebP local para essa pasta;
- o seletor de importação abre na sua última pasta e não pode apontar para uma pasta do servidor; a biblioteca `SSTV/tx` e arrastar e largar são os métodos normais de seleção;
- botão GUARDAR em PNG;
- **GRAVAÇÃO AUTOMÁTICA** das imagens recebidas, no servidor;
- **GALERIA SSTV**: miniaturas, pré-visualização, navegação, transferência e eliminação pelo proprietário; o SWL só vê a sua sessão;
- correção automática de inclinação;
- ao clicar na imagem recebida (em curso ou concluída) abre-se uma grande janela livre, atualizada durante a receção, com cruz de fecho;
- **DATA por predefinição**: LSB-D abaixo de 10 MHz (USB-D em 60 m), USB-D acima; alternância DATA/SSB;
- FIL1 (2400 Hz) por predefinição;
- NR, NB, entalhe e COMP desativados em DATA;
- rail de ações **LOG / AJUDA**.

### Gravação automática SSTV

O botão **AUTO-SAVE: OFF/ON** ativa a escrita automática de cada imagem
recebida pelo servidor.

- pasta predefinida: `~/ShackCore/SSTV/rx`;
- criação automática da pasta;
- ficheiro PNG com data e hora, nomeado com o modo SSTV;
- sem caixa de diálogo: o servidor descodifica e escreve diretamente a imagem;
- o botão guarda o seu estado na configuração do servidor;
- a preferência é restaurada ao reiniciar o servidor;
- é pedido ao navegador um protetor de ecrã quando a gravação está ativa.

A receção no servidor e a gravação continuam após o fecho da janela ou do
navegador enquanto o servidor estiver em execução. Se a gravação automática
estiver ativa, o servidor reinicia a receção SSTV no arranque. O ajuste manual
da inclinação continua disponível; o valor automático é mostrado na janela.

### Galeria SSTV

O botão **GALERIA SSTV** abre as imagens PNG guardadas na pasta SSTV do servidor. As miniaturas são carregadas a pedido; um clique abre a pré-visualização com navegação anterior/seguinte, transferência e, para o proprietário, eliminação. O SWL só vê as imagens recebidas desde a abertura da sua sessão e não as pode eliminar.

## 7.4 JS8

![Modo JS8](img-pt/js8.png)

- codec JS8Call em WebAssembly;
- submodos Normal, Fast, JS8 40, Slow, JS8 60;
- receção simultânea no servidor dos cinco submodos, independentemente do submodo de emissão;
- receção em intervalos UTC;
- estações, SNR e frequência de áudio;
- mensagens, CQ, fila de tramas;
- emissão no intervalo seguinte;
- **USB-D em todas as bandas**; botão DATA: USB-D/USB;
- NR, NB, entalhe e COMP desativados em DATA;
- janela integrada com deslocamento único; o registo preenche o bloco MESSAGES e o cabeçalho permanece fixo;
- rail de ações **LOG / MACROS / AJUDA**.

## 7.5 Mercury 1.9.28

![Modo Mercury](img-pt/mercury.png)

Mercury é o modem HF ARQ de código aberto da **Rhizomatica / HERMES**. Ele é
integrado no servidor sob a forma de um motor nativo acionado pelo seu TNC TCP.

- Mercury **1.9.28** (confirmação `c336566a`);
- **Fiável** Ligação ponto a ponto ARQ;
- Formas de onda **OFDM e MFSK**;
- larguras **500 Hz**, **2300 Hz** e **2750 Hz**;
- Áudio PulseAudio do CODEC USB;
- **PTT via rigctld**, partilhado com ShackCore CAT;
- ARQ, PTT, buffer, fluxo e log SNR;
- CQ, escuta, ligação e mensagens;
- **USB-D por predefinição**, alternância DATA/SSB;
- NR, NB, entalhe e COMP desativados em DATA;
- rail de ações **LOG / MACROS / AJUDA**.

O motor é arrancado a partir da modo Mercury e depois parado quando é
fechado. Não usa Qt nem Xvfb: o binário Mercury não tem cabeça.

Mercury não é compatível com JS8Call: é um transporte ARQ, não um
rede de mensagens de sinal fraco. Ambas as estações devem usar um
versão Mercury compatível.

## 7.6 FreeDV RADE V1/V2

![Modo RADE](img-pt/rade.png)

- RADE V1: 30 portadoras OFDM, cerca de 2,1 kHz;
- RADE V2: 14 portadoras, cerca de 820 Hz;
- codificação/descodificação LPCNet/FARGAN;
- PTT com trama EOO contendo o indicativo em RADE V1;
- frequências de chamada e QSY ±3, ±6, ±9 kHz;
- escuta analógica;
- espetros micro TX e banda recebida RX;
- mensagem FreeDV vazia por predefinição;
- keyer CQ de voz gravável (45 s máximo), importação MP3/WAV e biblioteca `CQ/tx`;
- **RX ONLY** bloqueia PTT, espaço, CQ e mensagens;
- rail de ações **LOG / AJUDA**.

RADE V1 utiliza **DATA LSB-D** abaixo dos 10 MHz (USB-D em 60 m e acima);
RADE V2 utiliza **DATA USB-D** em todas as bandas.

Ao selecionar RADEv1 ou RADEv2, o VFO passa para a frequência de chamada predefinida da banda atual; a mudança V1↔V2 e as teclas de banda aplicam também esse valor. A grelha de modos acende RADEx, DATA e LSB ou USB. Os filtros RADE são 3000, 1800 e 600 Hz e a largura escolhida é conservada nas mudanças de banda e nos QSY.

## 7.7 FreeDV Reporter

![FreeDV Reporter](img-pt/reporter.png)

- estações, indicativo, QRA, frequência, modo e estado;
- SNR, estação escutada, mensagem e atualidade;
- filtro por continente;
- prioridade TX e depois QSO;
- clique num indicativo para voltar a RADE e ajustar a frequência;
- botão **LOG** para abrir o livro de registo QSO com os campos pré-preenchidos.

Quando o modem está ativo, a estação regista-se com:

```text
ShackCore 1.0.49 by <indicatif>
```

## 7.8 Livro de registo QSO e macros

### Livro de registo QSO

- livro de registo local persistente, acessível pelo botão **LOG** das barras de ferramentas dos modos;
- pré-preenchimento de indicativo, banda, frequência, modo e RST;
- pesquisa, edição e eliminação;
- exportação e importação **ADIF**;
- armazenamento em `qso-log.json`, junto à configuração.

### Macros

- macros configuráveis para CW, RTTY, JS8 e Mercury;
- variáveis `{CALL}`, `{TO}`, `{QRA}`, `{GRID}`, `{FREQ}`, `{MODE}`, `{UTC}`, `{DATE}`, `{NAME}` e `{SERIAL}`;
- barra de macros nos modos CW, RTTY, JS8 e Mercury; o botão **MACROS** do rail de ações abre o editor numa janela flutuante.
- armazenadas no servidor em `config.json`, chave `macros`; partilhadas por todos os navegadores. SSTV e RADE não têm macros de texto; a mensagem RADE permanece em `config.json`.

## 7.9 Modos integrados e ferramentas

Todos os modos partilham o mesmo ecrã compacto. O cabeçalho reúne o VFO A/B, os filtros e os bargrafos; o rail vertical à direita agrupa LOG, MACROS, AJUDA e as ações próprias do modo. A cruz do cabeçalho fecha o modo e restaura o contexto de voz. As janelas LOG, MACROS, AJUDA e as bibliotecas de média abrem-se como janelas flutuantes não bloqueantes, contidas na área do modo quando dele dependem.

 abre o livro de registo QSO sem sair do modo;
- **MACROS** abre o editor de macros do modo (CW, RTTY, JS8 e Mercury);
- **AJUDA** abre o guia do modo; o guia RADE é dedicado;
- **Subjanelas**: JS8 Inbox e FreeDV Reporter abrem em janelas flutuantes, deslocáveis e não bloqueantes; a janela CQ de RADE abre dentro da área RADE. Esc ou a sua cruz fecha-as.
- **Fechar** (✕) fecha o modo e restaura o contexto anterior.
- **LIMPAR** limpa os dados recebidos e reinicia o descodificador em CW, RTTY e Mercury.

Em JS8, os registos MESSAGES e STATIONS deslocam-se dentro do seu quadro; a disposição do modo permanece fixa.

Os guias integrados estão disponíveis em cinco línguas; documentam as definições, a operação e os botões de cada modo.

# 8. Frequências de chamada {#frequences}

A seleção de um modo com frequência de chamada (RTTY, SSTV, JS8, RADE), ou as teclas de banda, aplica a frequência predefinida da banda. RTTY, SSTV e JS8 seguem o perfil EU/US. RADE não tem frequência predefinida em 30 m e 6 m; SSTV não a tem em 60 m e 30 m.

## 8.1 FreeDV / RADE

| Banda | MHz | Modo V1 |
|---|---|---|
| 160m | 1.870 | LSB |
| 80m | 3.625/3.643/3.693/3.697/3.803 | LSB |
| 60m | 5.3685 / 5.4035 | USB |
| 40m | 7.177/7.197 | LSB |
| 20m | 14.236/14.240 | USB |
| 17m | 18.118 | USB |
| 15m | 21.313 | USB |
| 12m | 24.933 | USB |
| 10m | 28.330 / 28.720 | USB |

Sem frequência FreeDV por defeito a 30m ou 6m. RADE V2 utiliza USB em todas as bandas, incluindo as indicadas como LSB para RADE V1.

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

# 9. Definições, ajuda e atalhos {#reglages-aide}

## 9.1 Menu

- **LIGAÇÃO**: modelo, porta, CI-V, indicativo, idioma, fuso horário, QRA;
- **IDIOMA DA INTERFACE**: francês, inglês, espanhol, italiano ou português, no primeiro arranque e em Definições;
- **RECEPÇÃO**: AF, RF, silenciador, AGC, pré-amplificador, atenuador;
- **EMISSÃO**: alimentação, GANHO ÁUDIO USB (USB_AF), microfone, compressor, VOX, TUNE;
- **SCOPE**: span, velocidade, média, paleta, espera, pico;
- **ÁUDIO**: dispositivos e níveis;
- **MEMÓRIAS**: 16 canais;
- **EXPERT CAT**: funções Hamlib;
- **CONSOLE CAT**: trocas e encomendas brutas;
- **SEGURANÇA**: palavra-passe remota e registo de ligações, apenas proprietário LAN;
- **SOBRE**: versão e créditos.

Os botões **AUDIO** e **MENU** da barra superior abrem o conteúdo dentro do ecrã do transceptor, sem janela.

## 9.2 Ajudas de modo

Os botões **AJUDA** de CW, RTTY, SSTV, JS8, Mercury e RADE abrem um guia flutuante não modal que pode ser movido. O guia RADE é dedicado; os outros cinco partilham o mesmo painel. Os guias estão disponíveis em cinco línguas e documentam as definições, a operação e os botões de cada modo.

## 9.3 Atalhos

| Chave | Ação |
|---|---|
| `Espace` | PTT mantido |
| `↑` / `↓` | Acordo |
| `←` / `→` | Não |
| `F` | Introdução direta de frequência |
| `M` | Próximo modo |
| `B` | Próxima banda |
| `+` / `−` | AF |
| `Échap` | Fechar / silenciar PTT |

Os atalhos são ignorados nos campos de entrada.

# 10. Ficheiros, paragem e manutenção {#fichiers-maintenance}

## 10.1 Estrutura em árvore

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
├── . versão
├── nó
└── aplicação/

~/ShackCore/              média (raiz predeterminada)
├── SSTV/rx
├── SSTV/tx
├── RADE/rx
├── RADE/tx
├── CQ/tx
├── RECORDER/rx
└── DIFFUSION/tx
```

## 10.2 Configuração

`config.json` contém:

- perfil do operador;
- modelo, porta, CI-V e velocidade fixa;
- memórias;
- filtros;
- âmbito;
- dispositivos de áudio armazenados;
- mensagem FreeDV;
- raiz dos média (`mediaRoot`, vazia por predefinição).

Nenhum ficheiro pessoal está incluído no AppImage.

## 10.3 Desligamento

```bash
./ShackCore_Headless_1.0.49.AppImage --stop
```

## Atualização 10.4

Substitua o AppImage e reinicie. O lançador:

- libertar as antigas portas HTTPS 7343, 7373 e 7443;
- deteta um servidor antigo sem HTTPS e reinicia-o;
- reinstala o tempo de execução se a sua impressão digital tiver sido alterada.

No arranque, o ShackCore verifica a versão publicada em https://shackcore.eu. Uma versão mais recente abre uma janela que propõe abrir a página de transferências, sem download automático.

# 11. Resolução de problemas {#depannage}

## 11.1 Sem acesso HTTPS

```bash
ss -ltnp | grep -E ':7300|:7343|:7373|:7388|:7443'
tail -50 ~/.config/shackcore-headless/server.log
```

Verifique se apenas o novo servidor está a escutar em 7300 e 7388.

## 11.2 Nenhum certificado apresentado

O certificado é criado no arranque real. Verifique `~/.config/shackcore-headless/tls/` e registe.

## 11.3 Áudio em falta

- utilize HTTPS 7388 ou `http://127.0.0.1:7300/`;
- aceitar o certificado;
- clique em **ATIVAR ÁUDIO**;
- autorizar o microfone;
- selecione o CODEC USB e o auricular.
- num smartphone, se o som permanecer no auricular, selecionar **Speakerphone** em **Microfone (PC)**; em retrato é pré-selecionado quando existe;
- manter o microfone TX ativo (**Iniciar áudio e microfone automaticamente**) para que o encaminhamento móvel seja aplicado;
- as escolhas de áudio de um smartphone ou de um PC remoto são guardadas no navegador desse cliente, não no servidor; apagar os dados do site elimina-as.

## 11.4 Porta série ocupada

O inicializador interrompe os processos do utilizador que protegem a porta. Um processo raiz deve ser interrompido manualmente.

## 11.5 CAT ausente

```bash
rigctl -m 3073 -r /dev/ttyUSB0 -s 115200 f
```

Verifique cabo, direitos, CI-V e `Unlink from [REMOTE]`.

## 11.6 PTT bloqueado

Solte o botão ou a barra de espaço, prima `Échap` e silencie PTT na estação. A segurança do servidor é terminada após 3 minutos.

## 11.7 O servidor não arranca

Se o lançador mostrar `FAILED: the server did not start` enquanto `server.log` contém o banner, `[CAT] Données CAT lues` e depois `[SIGTERM] arrêt…`, o servidor arrancou e foi depois parado pelo lançador.

Verifique a linha `Interface` do registo:

- `http://127.0.0.1:7300`: o servidor está a escutar corretamente em local;
- `http://<nome-da-máquina>:7300`: o servidor foi ligado ao nome do anfitrião através de uma variável `HOST` herdada da shell (o zsh exporta-a por omissão).

Desde a versão 1.0.49, o lançador ignora esse `HOST` e escuta em `0.0.0.0`. Numa versão anterior:

```bash
env -u HOST ./ShackCore_Headless_1.0.48.AppImage
```

`SHACKCORE_HOST` permite escolher deliberadamente um endereço de escuta. `SHACKCORE_DEBUG=1` detalha as sondas de arranque.

# 12. Perfis de utilização: operador e SWL {#securite}

O ShackCore distingue dois perfis de acesso. A palavra **SWL** é utilizada em todos os idiomas; não é traduzida.

## 12.1 Os dois perfis

| Perfil | Utilização | Acesso |
|---|---|---|
| Operador | proprietário legítimo | completo: receção, transmissão, definições, segurança |
| SWL | demonstração | apenas receção, duração limitada |

O perfil SWL é um modo de demonstração. Nunca bloqueia o proprietário legítimo.

## 12.2 LAN fiável e acesso local

O LAN fiável é a sub-rede IPv4 da interface LAN principal do servidor. A deteção é automática. O loopback `127.0.0.0/8` também é local. Os restantes endereços, incluindo endereços IPv6, são remotos. O ShackCore é utilizado diretamente, sem proxy inverso; os cabeçalhos de proxy não são considerados.

- um navegador do LAN fiável abre o perfil operador sem palavra-passe;
- uma sessão de proprietário = um navegador, um separador;
- para o proprietário, um segundo separador, um segundo navegador ou outro dispositivo é recusado;
- a única sessão SWL pode ser partilhada entre separadores do mesmo navegador;
- um separador ativo ou em segundo plano permanece ligado, sem tempo limite de inatividade;
- atualizar o mesmo separador conserva a sessão;
- o fecho do último separador liberta a sessão após um breve período de tolerância.

O proprietário local e o proprietário remoto não podem estar ligados ao mesmo tempo. Se um proprietário remoto estiver ligado e a estação for aberta no LAN, a retoma local é imediata e a sessão remota é revogada. Se o proprietário local estiver ligado, qualquer tentativa remota é recusada.

## 12.3 Acesso remoto e palavra-passe

- sem palavra-passe configurada, o acesso remoto fica limitado ao perfil SWL quando está ativado; se estiver desativado, não é possível qualquer acesso remoto;
- a palavra-passe é opcional durante a primeira configuração no terminal: introduzir a palavra-passe e premir Enter, ou deixar vazio e premir Enter para acesso remoto limitado a SWL; a introdução é oculta e nunca aparece no resumo;
- pode depois ser inicializada, alterada ou reiniciada em **MENU → SEGURANÇA**, apenas a partir do LAN;
- regras: pelo menos 8 caracteres, maiúscula, minúscula, número e carácter especial; sem lista de palavras-passe proibidas;
- armazenamento com `scrypt` e sal aleatório; a palavra-passe nunca é escrita nos registos;
- o início de sessão remoto com palavra-passe requer HTTPS; a sessão usa um cookie `HttpOnly`, `SameSite=Strict`, `Secure` em HTTPS;
- não existe qualquer comando local para reiniciar a palavra-passe.

Enquanto um proprietário está ligado, o ecrã remoto mostra um aviso com o seu indicativo e a ligação SWL não está disponível.

## 12.4 Perfil SWL

O perfil SWL só está disponível quando não há nenhum proprietário ligado e o interruptor SWL está ativado. Só pode existir uma sessão SWL ativa. Pode ser partilhada entre separadores do mesmo navegador (por exemplo o iframe de demonstração e um novo separador), mas continua recusada a partir de outro navegador ou dispositivo.

### Interruptor do perfil SWL

Em **MENU → SEGURANÇA**, o proprietário do LAN pode ativar ou desativar o perfil SWL com um interruptor deslizante: **laranja = ativado**, **cinzento = desativado**. Está **ativado por predefinição**.

Quando está desativado, não é possível abrir qualquer sessão SWL; o botão **Ligação SWL** permanece visível mas cinzento no ecrã de início de sessão. Qualquer sessão SWL ativa é encerrada imediatamente com uma mensagem cordial e o bloqueio de 5 minutos é conservado. Os proprietários local e remoto não são afetados. A alteração é registada no registo. Sem palavra-passe remota, deixa de ser possível qualquer acesso remoto.

- duração rigorosa: **15 minutos** desde a abertura;
- permitido: sintonizar a frequência, mudar ou permutar VFO A/B, modo, filtro ou largura, recuperar uma memória, ajustar RF e SQL, bem como filtros, PBT, NB, NR, notch, AGC, pré-amplificador e atenuador;
- o primeiro potenciómetro **AF do transcetor** é forçado a **0** e desativado para SWL;
- RADE V1/V2: **RX ONLY** é forçado, ativo e bloqueado; o botão **REPORTER** abre o painel público em **modo de leitura** (SWL não é registado como estação, porque o indicativo «SWL» não é aceite pelo FreeDV Reporter); a transmissão permanece bloqueada;
- **EXPERT CAT** está totalmente desativado; os controlos **METER** e **passo de sintonia** continuam ativos;
- uma contagem decrescente de 15 minutos é apresentada no cabeçalho, entre o QRA e a data, no formato «XX min : XX s antes da desconexão»: **verde** até ao último minuto, depois **vermelho intermitente** no último minuto.
- proibido: RIT, XIT, split, potência TX, sintonizador/ATU, ganho de microfone, alteração da configuração, CAT em bruto, escrita de memórias, TUNE e qualquer transmissão (PTT, CW, RTTY, SSTV, JS8, Mercury, RADE, áudio TX, transmissão automática);
- os botões e controlos proibidos permanecem visíveis mas em cinzento, incluindo no formato vertical e quadrado;
- o indicativo apresentado é substituído por **SWL**;
- a chegada do proprietário durante uma sessão SWL mostra uma mensagem cordial com uma contagem decrescente de 10 segundos e depois desliga a sessão;
- o fim de uma sessão SWL, por qualquer motivo, inicia um bloqueio SWL de 5 minutos;
- o bloqueio é global e é complementado por uma restrição IP/cookie; começa na desconexão efetiva;
- o ecrã de início de sessão mostra a contagem decrescente;
- o proprietário nunca é bloqueado por este período.

## 12.5 Prioridade do proprietário e regresso SWL por predefinição

Quando o último separador do proprietário se desliga, o ShackCore memoriza o seu contexto completo: frequências VFO A e B, VFO ativo, modo, filtro, largura, AF, RF, SQL, potência TX, ganho de microfone, pré-amplificador, atenuador, AGC, PBT, NB/NR/notch, RIT/XIT, split, passo de sintonia e modo do bargrafo.

Na abertura de cada sessão SWL, o ShackCore reaplica o seguinte estado de escuta por predefinição; o SWL nunca começa com as definições deixadas pelo proprietário ou pela sessão anterior. O mesmo estado é aplicado no fim de cada sessão SWL — expiração dos 15 minutos, fecho voluntário, desconexão ou expulsão pelo proprietário:

- frequência: **7.100 MHz** no VFO A;
- modo: **LSB** (voz), largura **2400 Hz**;
- filtro: **FIL1**;
- **P.AMP OFF** e **ATT OFF**;
- **NB, NR e notch OFF**, PBT recentrado.

Enquanto o proprietário não retomar o controlo, estas definições permanecem no estado por predefinição acima. Quando o proprietário volta a ligar-se após uma sessão SWL, o ShackCore restaura todas as definições que tinha deixado no fim da sua sessão, incluindo as alteradas pelo SWL. Se não existir um estado do proprietário guardado, é usado como alternativa o estado presente no arranque do servidor.

Um reinício durante uma sessão SWL aplica o regresso por predefinição e conserva o contexto do proprietário para a próxima ligação. Um reinício após a sessão SWL conserva o mesmo estado por predefinição e o restauro diferido. O bloqueio de 5 minutos é aplicado nos dois casos. O perfil SWL nunca pode, portanto, deixar a estação num estado incoerente nem impedir o proprietário de retomar o controlo. O limite de um só separador aplica-se ao perfil do proprietário; a sessão SWL pode ser partilhada entre separadores do mesmo navegador.

Os dispositivos de áudio do proprietário (entrada RX, saída de escuta, microfone TX e saída TX) são memorizados separadamente: no seu navegador e, como cópia de segurança, no servidor por endereço IP do proprietário. Não são alterados por uma sessão SWL e são restaurados quando o proprietário volta a ligar-se.

## 12.6 Registo de ligações

O registo é conservado durante 30 dias em `connections.log`. Cada linha é um objeto JSON Lines com:

- data e hora UTC;
- endereço IP de origem;
- perfil (`operator`, `SWL` ou `anonymous`);
- evento e detalhe opcional.

São registadas as aberturas, recusas, desconexões, expulsões, bloqueios e operações sobre a palavra-passe. Não aparece qualquer palavra-passe nem token de sessão. O registo é consultável em **MENU → SEGURANÇA**, apenas a partir do LAN do proprietário.

## 12.7 Segurança e privacidade

- os ficheiros de configuração, estado de acesso e registo são criados com permissões restritivas;
- os pacotes não contêm qualquer perfil pessoal;
- o certificado autoassinado cifra a ligação mas não substitui a palavra-passe remota;
- os pedidos são protegidos contra chamadas cross-origin; as tentativas de palavra-passe são limitadas;
- a autenticação, os registos de ligação e a configuração permanecem locais; os únicos dados enviados a um serviço remoto são os ativados explicitamente nas definições de estatísticas.

## 12.8 Atualizações, estatísticas e privacidade

- No arranque, o ShackCore compara a sua versão com a publicada em https://shackcore.eu. Uma versão mais recente abre uma janela, na língua da interface, que propõe abrir a página de transferências; não é realizado nenhum download automático. A verificação pode ser desativada em **MENU → SEGURANÇA**.
- A partilha das estatísticas de versão e das informações da estação está desativada por predefinição. O primeiro arranque propõe uma escolha explícita, reversível em qualquer momento em **MENU → SEGURANÇA**.
- Se a partilha da estação estiver ativa, o indicativo, o nome, o QRA e o modelo são cifrados no ShackCore antes do envio. O servidor guarda apenas o texto cifrado; a chave privada de decifração permanece no navegador do administrador.
- A presença só é comunicada quando o servidor, a ligação CAT, o áudio e o acesso HTTPS estão operacionais. A desativação da partilha interrompe os envios e elimina os dados em causa. O botão **Eliminar os meus dados** apaga as informações da estação.
- Política de privacidade: https://shackcore.eu/pt/privacidade

# 13. Créditos e licenças {#credits}

## 13.1 Projeto

**Patrick F1FQN**  
Assistência IA: **DeepSeek Flash**  
Bugs e sugestões: **radio.f1fqn@gmail.com**

## 13.2 Componentes de terceiros

| Componente | Função | Licença |
|---|---|---|
| Hamlib | CAT/rigctld | LGPL |
| Node.js | Headless Tempo de execução | MIT |
| radae_nopy | RADE V1 | BSD-2 |
| rade_c | RADE V2 | BSD-2 |
| Opus/FARGAN/LPCNet | Codec de voz | BSD/MIT |
| Speex | Reamostragem | BSD-3 |
| sstv (ferrugem) | Codec SSTV | MIT |
| ProfundoCW | Descodificação CW | AGPL-3.0 |
| ProfundoRTTY | descodificação RTTY | MIT |
| JS8Call /WFWEB | Codec JS8 | GPL-3.0 |
| Mercury 1.9.28 / HERMES | Modem ARQ HF | GPL-3.0 ou posterior |
| Web em tempo de execução ONNX | Inferência | MIT |
| DSEG/Barlow/Inter | Fontes | OFL-1.1 |
| FreeDV Reporter | Dados públicos | serviço |
| Tempo aberto | Tempo | serviço |

Os textos completos aparecem em `THIRD_PARTY_NOTICES.md` e no ficheiro `licenses/`.

## 13.3 Licença do Projeto

ShackCore é distribuído em **apenas AGPL-3.0**. O código-fonte correspondente é fornecido com cada pacote.

---

# 14. Instalação e configuração no Raspberry Pi {#raspberry-pi}

O ShackCore está disponível para PC Linux x86_64 e para Raspberry Pi. Esta secção descreve a instalação, o primeiro arranque e a configuração no Raspberry Pi. As versões Windows e macOS estão em desenvolvimento (ver o anexo 15).

## 14.1 Imagem SD BASE pronta a usar

| Destino | Imagem SD BASE a gravar | AppImage ARM64 |
| --- | --- | --- |
| Raspberry Pi 2 v1.2, 3, 4, Zero 2 W, CM compatíveis | `ShackCore_RPi234_ARMv8_BASE.img.xz` | `ShackCore_Headless_1.0.49_arm64.AppImage` |
| Raspberry Pi 5 | `ShackCore_RPi5_ARMv8_BASE.img.xz` | `ShackCore_Headless_1.0.49_arm64-pi5.AppImage` |

A imagem SD BASE já está funcional: contém uma base ShackCore 1.0.36, o runtime Node.js, o Hamlib 5, o serviço de arranque e a atualização automática. Não há sistema operativo para instalar nem AppImage para copiar manualmente. Após a gravação, a estação arranca e o assistente de primeiro login configura o ShackCore.

As imagens SD BASE são imagens de base, sem número de versão: não são reconstruídas em cada atualização e atualizam-se automaticamente no arranque.

Não descomprima as imagens `.img.xz`: grave-as diretamente num cartão SD com o [Balena Etcher](https://etcher.balena.io/). Recomenda-se um cartão de pelo menos 8 GB. A imagem RPi5 é específica para o Raspberry Pi 5; a imagem RPi234 cobre Raspberry Pi 2 v1.2, 3, 4, Zero 2 W e placas CM compatíveis.

A AppImage ARM64 isolada destina-se a quem quer instalar o ShackCore no seu próprio sistema Raspberry Pi OS ou DietPi ARM64 já instalado; não contém a imagem SD. É a mesma para as duas variantes; os nomes de ficheiro `arm64` e `arm64-pi5` são distintos para as estatísticas de descarga. Hamlib 5 e Node.js estão incluídos.

## 14.2 Gravar e arrancar

1. Gravar a imagem correspondente à placa com o Balena Etcher.
2. Ligar o Raspberry Pi à rede Ethernet e arrancá-lo. O primeiro arranque expande a partição e pode demorar um minuto.
3. Deixar a Pi concluir o arranque. Fica depois acessível por SSH e, após a configuração, através da interface web.

## 14.3 Primeiro login: SSH recomendado, consola de reserva

O primeiro login recomendado é feito por SSH a partir de um computador da mesma rede:

       ssh shackcore@shackcore.local

A palavra-passe inicial é **shackcore**; recomenda-se vivamente a sua alteração no primeiro login. O teclado da sessão SSH é o do seu computador: a disposição configurada no Raspberry Pi não o altera.

Se estiver ligado um teclado físico à Pi, aparece um menu de escolha da disposição do teclado **antes** do prompt de login. Navega-se apenas com as setas e Enter. A imagem usa AZERTY por omissão; para um teclado QWERTY, escolha **US** ou **GB**. O menu não aparece sem teclado e não afeta a sessão SSH.

![Menu de escolha da disposição do teclado da consola antes do login](img/rpi-keyboard-menu.png)

O SSH continua a ser o método recomendado porque evita qualquer ambiguidade de teclado. A consola continua disponível como solução de reserva.

## 14.4 Assistente de primeiro login

O primeiro login lança o assistente de configuração. Propõe:

- a escolha da língua (francês, inglês, espanhol, italiano, português);
- a disposição do teclado da consola (não é pedida novamente se já foi escolhida no menu anterior ao login);
- a alteração da palavra-passe predefinida;
- o lançamento da instalação interativa do ShackCore.

![Assistente de primeiro login: escolha da língua](img/rpi-language-menu.png)

## 14.5 Configuração do ShackCore no Raspberry Pi

A instalação interativa pede o modelo do equipamento, o indicativo, o nome ou apelido, o país, o fuso horário, o QRA, a porta USB/CAT e, opcionalmente, uma palavra-passe de acesso remoto. Depois valida a ligação USB/CAT, guarda a configuração e inicia o serviço em segundo plano.

![Assistente de configuração do ShackCore: língua, modelo, estação, QRA e porta USB](img/setup-1.png)

![Palavra-passe remota, resumo, validação USB/CAT e arranque em segundo plano](img/setup-2.png)

Uma vez configurado, o serviço inicia-se automaticamente em cada arranque. Para voltar a lançar o assistente:

       shackcore-setup

## 14.6 Atualizações automáticas

A imagem BASE já está funcional e gere as suas atualizações: no caso normal, não é necessário ligar-se ao Raspberry Pi para depositar uma AppImage.

No arranque, o `shackcore-update.service` verifica o manifesto publicado em `https://shackcore.eu/api/version`. Se estiver disponível uma versão ARM64 mais recente, é descarregada, são verificadas a arquitetura, a versão e a soma SHA-256, a versão atual é salvaguardada em `/var/backups/shackcore/` e, em seguida, a nova AppImage e o respetivo runtime são instalados antes de o ShackCore arrancar. Uma AppImage x86_64 é sempre recusada.

O menu final do assistente também permite verificar e instalar uma atualização. A atualização manual continua a ser possível num sistema offline: copiar uma AppImage ARM64 para `/home/shackcore/updates/` (SFTP/SCP) e reiniciar a Pi; o `shackcore-update.service` verifica-a e instala-a.

## 14.7 Acesso, rede e segurança

Depois de configurado, abrir:

       https://shackcore.local:7388/

O certificado HTTPS é autoassinado: aceitar o aviso uma vez. O login root por SSH está desativado; a administração faz-se com `sudo` (ou `sudo -i`). Cada cartão gera as suas próprias chaves SSH e o seu próprio certificado.

Para vários Raspberry Pi na mesma rede, alterar `shackcore-hostname` na partição de arranque antes do primeiro arranque.

# 15. Anexo — Windows e macOS {#annexes}

As versões Windows e macOS estão em desenvolvimento; as suas secções de descarga serão ativadas quando estiverem disponíveis.

Este manual é comum às versões PC Linux x86_64 e Raspberry Pi. As cinco línguas (francês, inglês, espanhol, italiano, português) estão disponíveis na secção Transferências do site.

A ficha de funcionamento do ShackCore-Headless é incluída no final deste manual.
