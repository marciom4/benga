# Filtro do garfo

Câmera → garfo de plástico de peruca e terno, com seus olhos e sua boca. Roda no navegador; a imagem da câmera não sai do computador.

## Abrir

Precisa do Python 3. Nesta pasta:

```bash
python servidor.py
```

Abre `http://localhost:8000`. Clique em **Ligar câmera**.

## Usar no OBS

### Captura de janela (recomendado)

1. Tire a webcam das fontes do OBS se der erro de câmera ocupada.
2. No Chrome, abra o filtro, escolha o cenário e clique em **Modo limpo pro OBS**. Ele esconde os botões e vai pra tela cheia (tecla H volta os botões sem sair da tela cheia; Esc sai).
3. No OBS: Fontes → + → **Captura de janela** → a janela do Chrome.
4. Pra usar seu próprio fundo: cenário **Fundo verde** e, na fonte, Filtros → **Chroma Key**.
5. Pra usar no Meet, Discord ou Zoom: **Iniciar câmera virtual** no OBS.

Não minimize a janela do Chrome: ele pausa a animação. Se ela congelar quando o OBS fica por cima, deixe um pedaço dela visível ou use outro monitor.

### Fonte de navegador (experimental, fundo transparente de verdade)

O OBS não tem pedido de permissão de câmera nas fontes de navegador. Há relatos no fórum do OBS de que abrir o programa com esta opção resolve, mas não funciona pra todo mundo. No atalho do OBS, no fim do campo Destino:

```
--use-fake-ui-for-media-stream
```

Essa opção libera a câmera e o microfone pra **qualquer** fonte de navegador do OBS, então use só com páginas em que você confia. Depois crie uma fonte Navegador, 1920×1080, com:

```
http://localhost:8000/?cenario=transparente
```

Dentro do OBS o filtro liga sozinho e sem botões.

## Opções na URL

| Opção | Valores |
|---|---|
| `cenario` | `azul`, `rosa`, `verde`, `transparente` |
| `cabelo` | `castanho`, `loiro`, `rosa`, `preto`, `careca` |
| `terno` | `branco`, `preto`, `pink` |
| `espelho`, `microfone` | `1`, `0` |
| `auto` | `1` liga a câmera sozinho e esconde os botões |

## Arquivos

- `app.js`: câmera, rastreio e interface
- `boneco.js`: garfo, peruca, terno, microfone
- `palco.js`: cenário e fumaça
- `vendor/`: three.js 0.180 (MIT) e MediaPipe Tasks Vision 1.5.0 (Apache 2.0), com o modelo de rosto
