# Passo Firme

App de treino em português para quem está acima do peso, começando ou só quer treinar. HTML, CSS e JavaScript puros, sem instalação nem build.

## Abrir

```bash
cd passo-firme
python3 -m http.server 8000
```

Depois acesse http://localhost:8000. Hospedado em qualquer site com HTTPS (GitHub Pages, por exemplo), pode ser adicionado à tela inicial do celular e funciona sem internet.

## Arquivos

- `figura.js`: boneco articulado que demonstra os movimentos
- `exercicios.js`: biblioteca de exercícios (texto, nível, restrições e poses)
- `plano.js`: regras de segurança, montagem da semana, caminhada e treinos prontos
- `dados.js`: gravação no aparelho e na conta
- `player.js`: treino guiado com cronômetro
- `app.js`, `app.css`, `index.html`: telas
- `teste.js`: `node teste.js` confere as regras em todas as combinações de perfil

As calorias são estimativas por MET. O app não substitui avaliação médica.

Para gerar uma cópia em arquivo único (`passo-firme.html`), que abre sem servidor: `python3 empacota.py`.
