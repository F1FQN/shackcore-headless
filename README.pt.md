# ShackCore

**Software de controlo remoto para transcetores compatíveis com o protocolo CAT / CI-V da ICOM.**

Concebido por **Patrick (F1FQN)** com a assistência da IA **DeepSeek Flash**.

**Versão documentada: 1.0.48** · **Licença: AGPL-3.0-only** · **Servidor: Linux x86_64 e Raspberry Pi (AppImage único)** · **Clientes: navegadores web**

## Apresentação

O ShackCore é um software cliente-servidor de controlo de transcetor. O servidor corre em Linux e a interface é utilizada num navegador web, no computador, tablet ou smartphone.

O software permite o controlo local, o controlo remoto na rede local e o controlo remoto através da Internet. O acesso remoto está protegido por palavra-passe e o perfil SWL permite, opcionalmente, partilhar a receção em modo de escuta apenas.

## Novidades da 1.0.48

- **Todos os modos num único ecrã**: CW, RTTY, JS8, SSTV, Mercury e RADE V1/V2 usam o scope RF original, um cabeçalho compacto, filtros entre VFO B e os bargrafos e um rail vertical para LOG, MACROS e AJUDA;
- **Apresentação compacta sem deslocamento da página**: waterfall reduzido, colunas SSTV de igual largura, grelha de frequências RADE em quatro colunas;
- **CW MULTI**: o segundo descodificador divide a área de receção em dois painéis iguais, cada um com o seu próprio deslocamento;
- **SSTV**: um clique na imagem recebida, em curso ou concluída, abre uma grande janela livre atualizada durante a receção, com cruz de fecho;
- cruzes de fecho brancas sobre fundo vermelho em todas as janelas;
- inclui as novidades da 1.0.45: armazenamento central de média, bibliotecas SSTV/CQ/difusão/gravador, keyer CQ vocal RADE, velocidades RTTY alargadas e galeria SSTV.

## Vista rápida

![Modo CW com o segundo descodificador dividido em dois painéis iguais](docs/manual/img-pt/cw.png)

![Pré-visualização ampliada de uma imagem SSTV recebida](docs/manual/img-pt/sstv-preview.png)

## Funcionalidades

- controlo local, controlo remoto na rede local e controlo remoto através da Internet;
- acesso protegido por palavra-passe;
- modo SWL remoto opcional: receção apenas, transmissão desativada;
- gestão de áudio (microfone, altifalante ou auriculares) para os modos LSB, USB, AM e FM;
- descodificação dos modos CW, RTTY, SSTV, JS8, RADE V1, RADE V2 e MERCURY, além da consulta do FreeDV Reporter (serão adicionados mais modos);
- livro de registo QSO local com pré-preenchimento, importação/exportação ADIF e macros por modo;
- RTTY: perfis de demodulação, segundo descodificador, AFC contínuo, velocidades de 45,45 a 300 Bd e shifts de 170 a 850 Hz;
- SSTV: gravação automática no servidor, galeria das imagens recebidas, correção automática de inclinação e preferência persistente;
- armazenamento central de média em `~/ShackCore` e bibliotecas integradas (SSTV RX/TX, CQ, difusão, gravações), com migração das antigas pastas, importação por arrastar e largar e modo USB portátil;
- RADE: keyer CQ de voz gravável (45 s máximo), biblioteca CQ e estado de escuta SWL predefinido;
- JS8: receção simultânea no servidor dos cinco submodos;
- RADE V2 em USB em todas as bandas, registo QSO a partir do FreeDV Reporter e filtros/pré-amplificador/atenuador por CI-V direto;
- scope RF real do IC-7300, waterfall e auto-alinhamento;
- scope 3D em perspetiva, waterfall 2D, cursor e banda passante sincronizados, cores alinhadas com o waterfall;
- botão SCOPE 2D/3D, média dedicada do waterfall OFF/×2/×4/×8 e 60 m protegido do bloqueio com passagem automática para CENTER;
- AUDIO e MENU integrados no ecrã principal, com perfis de voz e BEEP ROGER; o BIP ROGER só está ativo em LSB, USB, AM e FM;
- modo CW integrado no ecrã principal com o scope RF original, descodificação e emissão na mesma vista;
- todos os modos CW, RTTY, JS8, SSTV, Mercury e RADE V1/V2 integrados no ecrã principal com o scope RF original, apresentação compacta e rail de ações LOG/MACROS/AJUDA;
- PTT e microfone Bluetooth (INRICO B01/B02) via HFP/SPP ou relé no PC do navegador;
- grelha VFO de 100 Hz por defeito, passo fino de 10 Hz com RIT/XIT ou após auto-alinhamento, e indicadores AGC F/M/S;
- AJUDA dos modos completa e traduzida em cinco línguas, com documentação dos botões;
- subjanelas flutuantes JS8 Inbox e FreeDV Reporter; as bibliotecas de média ficam dentro da área do modo;
- faders horizontais de precisão e regulação **GANHO ÁUDIO USB** (USB_AF);
- restauração do contexto de voz ao reconectar após um modo DATA;
- dois VU-metros analógicos S/PC em receção e POTÊNCIA/ROE ou ALC/COMP em transmissão, com comutação automática e botão **METER**;
- teclas de ecrã **AUTO TUNE** e **SPAN**, modos de descodificação em ecrã inteiro no modo retrato e botão **LIMPAR** que também limpa os dados recebidos CW, RTTY e Mercury;
- recuperação automática da ligação CAT após reconexão do rigctld, sessão SWL partilhada entre separadores e filtros SWL desbloqueados;
- definições SWL por predefinição aplicadas na abertura e no fim de cada sessão: 7.100 MHz, LSB, FIL1, pré-amplificador e atenuador desligados, NB/NR/notch desligados; o proprietário recupera as suas definições ao voltar a ligar-se;
- interface clara, intuitiva e centrada no essencial, com predefinições para alguns modos;
- gravação de áudio em formato MP3;
- reprodutor e lançador de mensagens de áudio WAV e MP3;
- controlo completo do transcetor;
- interface e documentação em cinco línguas: FR, EN, ES, IT e PT;
- verificação de versão no arranque, consentimento reversível e estatísticas de estação cifradas ponta a ponta;
- servidor Linux distribuído como um único ficheiro AppImage;
- clientes de navegador em Linux, Windows, macOS, Android, iOS e outros sistemas compatíveis;
- software 100% gratuito e open source, com licença AGPL-3.0-only.

## Limitações

- controlo CAT / CI-V por Ethernet: opção experimental à espera de comentários dos testadores;
- não concebido para tráfego de contest nem gestão de concursos;
- sem previsões de propagação, meteorologia, efemérides ou horóscopo (humor);
- sem cartografia;
- sem controlo de comutação de antenas;
- não faz café;
- sem pagamentos com cartão bancário nem pedidos de donativos PayPal.

## Requisitos

### Lado servidor

- Linux x86_64;
- terminal interativo para a primeira configuração;
- navegador web recente;
- o Hamlib 5 está incluído no AppImage: não é necessária uma instalação separada do Hamlib;
- PulseAudio ou PipeWire com `parec` e `pacat` para a ponte de áudio do servidor;
- para o botão PTT Bluetooth (INRICO B01/B02): `bluez`, `python3`; a imagem Raspberry Pi concede `CAP_NET_RAW` ao serviço para o monitor Bluetooth do kernel; sem essa capacidade, WirePlumber/PipeWire com o diário systemd (`wpctl`, `journalctl`); o caminho SPP usa também `python3-dbus` e `python3-gi`;
- utilizador pertencente ao grupo `dialout` para aceder à porta série USB.

```bash
sudo usermod -aG dialout "$USER"
```

Termine e reinicie a sessão depois de adicionar o grupo `dialout`.

Para o acesso remoto através da Internet, o servidor tem de estar acessível na porta HTTPS **7388**: redirecionamento de portas no router ou acesso através de VPN.

### Lado navegador remoto

Quando o B01/B02 está emparelhado com o PC do navegador e o ShackCore corre
noutra máquina, o servidor não vê esse Bluetooth. No PC do navegador, na sessão
gráfica, com Node.js e `xdotool`, executar
`node tools/bluetooth-ptt-client.js`. O relé escuta o HFP local e simula a
barra de espaços; manter o separador do ShackCore em primeiro plano, sem um
campo de texto ativo. Se o servidor e o navegador estiverem no mesmo PC, o relé suspende-se automaticamente (se for iniciado pelo autostart). Para o iniciar automaticamente em cada sessão:
`tools/install-bt-ptt-client-autostart.sh` (remover com `--remove`).

O relé consulta `/api/health` em `127.0.0.1:7300` e `127.0.0.1:7388`: se detetar um servidor ShackCore local, suspende-se automaticamente e retoma assim que esse servidor desaparecer. A entrada de autostart permanece instalada.

### Lado transcetor

Ligue um cabo USB de boa qualidade, de preferência blindado, entre o computador e o transcetor. Podem ser adicionadas ferrites de clip em cada extremidade.

Configure previamente o transcetor. Exemplo para o ICOM IC-7300; o endereço CI-V pode variar conforme o modelo:

```text
MENU → SET → CONNECTORS → CI-V

CI-V Baud Rate       : Auto
CI-V Address         : 94h
CI-V Transceive      : OFF
CI-V USB Port        : Unlink from [REMOTE]
CI-V USB Baud Rate   : 115200
CI-V USB Echo Back   : OFF
```

## Primeiro arranque

### 1. Preparar o transcetor

Ligue o transcetor. Deixe-o em espera ou desligado conforme o procedimento habitual: o ShackCore tentará acordá-lo durante a validação USB/CAT.

### 2. Tornar o AppImage executável e iniciá-lo

Num terminal:

```bash
cd /caminho/para/ShackCore_Headless_1.0.48
chmod +x ShackCore_Headless_1.0.48.AppImage
./ShackCore_Headless_1.0.48.AppImage
```

O AppImage também pode ser iniciado a partir do ambiente gráfico. Um duplo clique abre automaticamente uma janela de terminal.

O pacote inclui ainda o lançador portátil `ShackCore_Headless_1.0.48`, útil quando o FUSE não está disponível.

### 3. Seguir o assistente interativo

O assistente de primeiro arranque é apresentado no terminal. Está em inglês; a interface web utilizará depois a língua escolhida.

O assistente pede:

1. a língua da interface;
2. o modelo de transcetor compatível;
3. o indicativo;
4. o nome ou apelido;
5. o país;
6. a confirmação do fuso horário;
7. o localizador QRA (Maidenhead);
8. a validação da porta série USB;
9. uma palavra-passe remota opcional.

![Assistente de primeiro arranque: língua, modelo, estação, QRA e porta USB](docs/manual/img/setup-1.png)

> **Palavra-passe opcional.** Deixe o campo vazio e prima Enter para limitar o acesso remoto ao perfil SWL. A palavra-passe poderá ser definida ou alterada mais tarde em **MENU → SEGURANÇA**, apenas a partir da rede local. Se for indicada, deve conter pelo menos 8 caracteres, com maiúscula, minúscula, dígito e carácter especial.

A configuração é guardada em:

```text
~/.config/shackcore-headless/config.json
```

Para repor completamente a instalação, elimine a pasta `~/.config/shackcore-headless` e volte a iniciar o assistente.

### 4. Confirmar e validar

Confirme com **Yes, continue** ou recomece com **No, start over**.

![Palavra-passe remota, resumo, validação USB/CAT e arranque em segundo plano](docs/manual/img/setup-2.png)

O ShackCore valida em seguida a ligação USB/CAT. Se falhar, o assistente propõe tentar novamente, mudar a porta USB, recomeçar toda a configuração ou sair.

Depois de uma validação bem-sucedida, o servidor é iniciado em segundo plano e apresenta o URL de ligação, por exemplo:

```text
https://192.168.xxx.xxx:7388
```

O servidor também escuta em `http://<IP>:7300/`, que redireciona para HTTPS.

### 5. Abrir o navegador

Abra um navegador web recente e introduza o endereço HTTPS apresentado.

O aviso de segurança é normal: o certificado TLS é autoassinado. Aceite a exceção para continuar.

Autorize o acesso ao áudio e ao microfone se o navegador o pedir e abra o menu **AUDIO** para escolher os dispositivos. Recomenda-se um auricular com microfone.

A ligação também funciona por Wi-Fi a partir de um smartphone ou tablet com o mesmo endereço.

## Primeiros passos

- abra **MENU** para percorrer as definições disponíveis, ajustar os parâmetros e gerir as memórias;
- use os controlos da interface para VFO A/B, frequência, modo, filtro, PTT e áudio;
- os modos e as respetivas predefinições estão disponíveis na interface principal.

## Utilização

A utilização foi pensada para continuar simples e direta, com automatismos que reduzem as operações repetitivas.

- os perfis automáticos por modo ajustam AGC, compressor, largura, potência e vigilância SSTV;
- o menu **MENU** reúne as definições da estação, áudio, memórias e segurança;
- os modos descodificados têm os seus próprios painéis e definições;
- a transmissão pode ser controlada por PTT, voz ou mensagens de áudio WAV/MP3.

## Acesso local, remoto e SWL

| Acesso | Autenticação | Perfil |
|---|---|---|
| Rede local | automática para um navegador na LAN fiável | operador |
| Internet | palavra-passe remota, obrigatoriamente por HTTPS | operador |
| Internet, se ativo | anónimo, receção apenas | SWL |

A palavra-passe definida durante a instalação, ou mais tarde, controla o acesso remoto.

- **Rede local:** não é pedida palavra-passe a um navegador na LAN fiável.
- **Internet:** a palavra-passe é necessária para aceder a todas as funções.
- **Sem palavra-passe configurada:** o acesso remoto fica limitado ao perfil SWL quando está ativo. Se o perfil SWL estiver desativado, não é possível qualquer acesso remoto.
- **Modo SWL:** acesso anónimo apenas de receção, transmissão e comandos de transmissão desativados, filtros e ajustes de receção permitidos, limitado a 15 minutos; a sessão pode ser partilhada entre separadores do mesmo navegador, seguido de um bloqueio de 5 minutos.
- **Prioridade do operador:** se retomar o controlo, localmente ou à distância, a sessão SWL é avisada por uma mensagem cordial com contagem decrescente de 10 segundos e depois é desligada. Localmente, a retoma é imediata. Enquanto o navegador permanecer ligado como proprietário, não é aceite qualquer ligação anónima.
- **Sessões:** só podem estar ativas uma sessão de proprietário e uma sessão SWL; a sessão do proprietário está vinculada a um único separador, enquanto a sessão SWL pode ser partilhada entre separadores do mesmo navegador. O proprietário local e o proprietário remoto não podem estar ligados simultaneamente.
- **Gestão da palavra-passe:** inicialização, alteração e reposição apenas em **MENU → SEGURANÇA**, a partir da rede local.
- **Desativação:** o modo SWL pode ser desativado a qualquer momento em **MENU → SEGURANÇA**; o acesso remoto fica então reservado ao proprietário com palavra-passe.

## Atualizações e privacidade

- **Verificação de versão**: no arranque, o ShackCore compara a sua versão com a publicada em https://shackcore.eu. Se existir uma versão mais recente, uma janela localizada propõe abrir a página de transferências; não é iniciado nenhum download automático. O ajuste está em **MENU → SEGURANÇA**.
- **Consentimento**: a partilha das estatísticas de versão e das informações da estação está desativada por predefinição. O primeiro arranque solicita uma escolha explícita, que pode ser alterada a qualquer momento. A desativação elimina os dados em causa; o botão **Eliminar os meus dados** apaga as informações da estação.
- **Presença**: só é enviada quando o servidor, a ligação CAT, o áudio e o acesso HTTPS estão operacionais.
- **Cifra**: as informações da estação (indicativo, nome, QRA, modelo) são cifradas antes do envio com a chave pública da administração. O servidor guarda apenas o texto cifrado e nunca detém a chave privada.
- **Política de privacidade**: https://shackcore.eu/pt/privacidade

## Transferências, documentação, suporte e contacto

| Recurso | Ligação |
|---|---|
| **WEB** | [https://shackcore.eu](https://shackcore.eu) |
| Estação remota | [https://shackcore.eu/pt/estacao-remota](https://shackcore.eu/pt/estacao-remota) |
| IC-7300 em remoto | [https://shackcore.eu/pt/ic-7300-remoto](https://shackcore.eu/pt/ic-7300-remoto) |
| Grupo Telegram | [https://t.me/shackcore](https://t.me/shackcore) |
| **GITHUB** | [https://github.com/F1FQN/shackcore-headless](https://github.com/F1FQN/shackcore-headless) |
| Contacto | [radio.f1fqn@gmail.com](mailto:radio.f1fqn@gmail.com) |

A documentação completa é fornecida com cada versão em francês, inglês, espanhol, italiano e português.

## Licença e créditos

- **Conceção:** Patrick (F1FQN);
- **Assistência IA:** DeepSeek Flash;
- **Licença:** AGPL-3.0-only;
- **Projeto independente:** o ShackCore não está filiado, aprovado nem patrocinado por qualquer fabricante. Os nomes de modelos e as marcas referidas pertencem aos respetivos proprietários e são utilizados apenas para descrever a compatibilidade;
- os componentes de terceiros e as respetivas licenças estão detalhados em [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
