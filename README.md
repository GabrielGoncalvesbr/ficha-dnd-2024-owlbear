# Ficha D&D 2024 para Owlbear Rodeo

Extensão em português com ficha editável, cálculos de atributos e proficiência, perícias, salvaguardas, iniciativa, ataques, dano, PV, descanso, testes contra a morte e espaços de magia.

## Executar localmente

Instale Node.js 20.19+ ou 22.12+ e execute na pasta do projeto.

```powershell
npm.cmd install
npm.cmd run dev
```

Abra o perfil no Owlbear Rodeo, escolha **Add Extension** e informe `http://localhost:5173/manifest.json`. Se o Vite escolher outra porta, use a porta exibida no terminal. Habilite a extensão na sala e abra o botão **Ficha D&D 2024**. Mantenha o terminal aberto durante o uso local.

O servidor local funciona no próprio computador. Para que outros jogadores carreguem a extensão, publique a versão compilada em uma hospedagem HTTPS acessível a eles.

## Publicar

O projeto inclui uma versão estática em `docs` para GitHub Pages. Depois de alterar o código, execute `npm.cmd run pages`, envie as alterações e configure Pages para publicar a pasta `/docs` da branch principal.

```powershell
npm.cmd run build
```

Publique o conteúdo de `dist` na raiz de um site estático HTTPS, por exemplo em um projeto de hospedagem estática com comando de build `npm run build` e diretório de saída `dist`. No Owlbear, adicione a URL pública terminada em `/manifest.json`. Não é necessário cadastrar a extensão na loja.

## Uso

1. Em **Resumo**, selecione a classe inicial e aplique-a para configurar salvaguardas e dado de vida. Ajuste nível, PV, CA e deslocamento conforme a ficha.
2. Em **Atributos**, informe os valores e marque proficiências ou especialização nas perícias.
3. Em **Ataques**, cadastre armas, atributo, dado de dano e modificador de dano.
4. Em **Magias**, escolha o atributo de conjuração e calcule os espaços para uma classe única ou configure-os manualmente. Cadastre magias para controlar os gastos.
5. Antes de cada teste, escolha normal, vantagem ou desvantagem e informe um bônus adicional, se necessário. Em **Rolagens**, configure o compartilhamento dos resultados na sala.

Os dados são salvos no armazenamento local do navegador. Use **Exportar ficha** para guardar uma cópia JSON e **Importar ficha** para restaurá-la em outro navegador. A ficha não é sincronizada entre dispositivos. As rolagens compartilhadas aparecem como notificações do Owlbear quando a extensão está habilitada para os participantes.

## Limites atuais

Multiclasse e Magia de Pacto exigem configuração manual dos espaços. A ficha não inclui catálogo de magias, talentos ou equipamentos. PV máximos, CA e recursos específicos de classe são editáveis e devem ser ajustados conforme as escolhas do personagem. A recuperação de espaços de classe no descanso longo é automática. Recursos de descanso curto específicos de classe são manuais.

As fórmulas básicas seguem as regras de D&D 2024. Referência pública disponível no [System Reference Document 5.2.1](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf). D&D pertence aos respectivos titulares. Este projeto é uma extensão independente.

## Verificação

```powershell
npm.cmd test
npm.cmd run build
```

Documentação de integração [Owlbear Rodeo](https://docs.owlbear.rodeo/extensions/getting-started/).
