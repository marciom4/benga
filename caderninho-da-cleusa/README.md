# Caderninho da Cleusa

App de celular para anotar os Pix recebidos, separar o dízimo e ver quanto sobra depois das contas.

- **Sobra** = Pix do mês − dízimo − contas do mês (pagas ou não). A sobra de um mês não passa para o outro.
- **Dízimo a entregar** soma todos os meses. A porcentagem (10%) muda em Ajustes e vale só para os Pix novos.
- O app não se conecta ao banco: cada Pix é anotado à mão.
- As anotações ficam só no aparelho (`localStorage`). Use Ajustes → Guardar uma cópia.

## Rodar

```bash
python3 -m http.server 8000 --directory caderninho-da-cleusa
```

## Colocar no celular

Hospede esta pasta em um endereço https (GitHub Pages, por exemplo), abra no celular e use
"Adicionar à tela inicial". Depois disso funciona sem internet. No iPhone esse passo importa:
o Safari pode apagar dados de sites que não foram instalados.

Fonte: Atkinson Hyperlegible, do Braille Institute (`FONTE-LICENCA.txt`).
