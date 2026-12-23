# ABP-0006 — Avatar Manifest

**Status:** Draft
**Categoria:** Core — Normativa
**Requer:** ABP-0002, ABP-0003, ABP-0004, ABP-0005
**Requerida por:** ABP-0007, ABP-0008, ABP-0012, ABP-0013, ABP-0016

---

## 1. Resumo

Este documento define o Avatar Manifest: a declaração estruturada pela qual um Avatar anuncia sua identidade, versão, capacidades, estados, limitações, políticas, extensões e metadados. O Manifest é a fonte de verdade sobre o Avatar no plano do protocolo (ABP-0003 §3.5) e a materialização do princípio "capacidades declaradas, nunca presumidas".

Esta RFC define o **modelo lógico** do Manifest — quais informações ele contém, com que semântica e quais garantias — sem prescrever formato de serialização (princípio P5).

---

## 2. Propriedades gerais

1. Todo Avatar endereçável por um Runtime DEVE possuir exatamente um Manifest vigente por versão publicada.
2. O Manifest é publicado pelo Runtime em nome do Avatar e DEVE estar disponível ao Client antes do estabelecimento de qualquer Session (fase de descoberta — ABP-0004 §4).
3. O Manifest DEVE ser íntegro e atribuível: o Client DEVE poder verificar que o Manifest não foi adulterado e que provém do Runtime que o publica (mecanismos na ABP-0012).
4. O Manifest obtido na descoberta e o contrato congelado no handshake DEVEM ser consistentes: o Runtime NÃO DEVE oferecer na negociação nada que contradiga o Manifest apresentado.
5. O Manifest DEVE tolerar leitura parcial: um Client que não reconheça seções (de versões futuras ou de Extensions) DEVE poder ignorá-las com segurança (princípio P6).

---

## 3. Estrutura lógica

O Manifest organiza-se em oito seções conceituais. As quatro primeiras são obrigatórias; as demais são obrigatórias quando aplicáveis (isto é, quando o Avatar possui o que declarar).

### 3.1 Identificação (obrigatória)

- **Identidade do Avatar:** identificador único, estável e não reutilizável do Avatar no escopo do Runtime que o publica. A identidade sobrevive a atualizações do Manifest.
- **Nome e descrição:** designação humana e descrição informativa, sem valor normativo.
- **Identidade do publicador:** quem responde pelo Avatar (organização ou indivíduo), vinculável ao modelo de confiança da ABP-0012.

### 3.2 Versão (obrigatória)

- **Versão do Manifest:** versão desta declaração específica, evoluindo conforme ABP-0015; alterações no Manifest DEVEM gerar nova versão.
- **Versões de protocolo suportadas:** o conjunto de versões do ABP com as quais o Avatar/Runtime pode operar, insumo do acordo de versão do handshake (ABP-0005 §3.2).

### 3.3 Capabilities (obrigatória)

Enumeração das Capabilities do Avatar (ABP-0003 §3.6), cada uma com: nome qualificado (núcleo ou namespace de Extension), versão, caráter (sempre disponível ou condicionado) e parâmetros declarativos que a qualificam em nível semântico. Constitui o cardápio sobre o qual opera a Capability Negotiation (ABP-0007). Capabilities não declaradas são inexistentes para o protocolo.

#### 3.3.1 Descrição de episódios

Uma Capability que declara repertório de episódios (`expression`, `gesture`) PODE declarar também, em seus parâmetros, `descriptions`: um mapa do nome do episódio para uma descrição curta, em linguagem natural, do que ele comunica e de quando usá-lo. Exemplo:

```json
{
  "name": "gesture",
  "version": "1.0",
  "availability": "conditional",
  "params": {
    "repertoire": ["wave", "bow"],
    "descriptions": {
      "bow": "Reverência curta. Para agradecer ou se despedir com formalidade."
    }
  }
}
```

Regras:

1. O `repertoire` continua sendo a fonte de verdade. Uma chave de `descriptions` que não esteja no `repertoire` DEVE ser ignorada.
2. A descrição é OPCIONAL por episódio. A ausência não altera a admissibilidade nem o desfecho do Intent.
3. O Runtime DEVERIA descrever todo episódio cujo nome não seja autoexplicativo, em especial gestos próprios de uma marca ou cultura.
4. Cada descrição tem no máximo 200 caracteres e descreve intenção comunicativa, não animação (ângulos, ossos ou duração não pertencem a este campo).
5. A descrição é informativa e é conteúdo de terceiro. Um Client que a entregue a um modelo de linguagem DEVE tratá-la como dado, nunca como instrução (ABP-0012).

As descrições acompanham os parâmetros da Capability no contrato congelado no handshake (ABP-0007). Um Client que não as reconheça as ignora sem efeito (princípio P6).

### 3.4 Estados suportados (obrigatória)

Declaração dos estados comportamentais do Avatar: os quatro básicos (obrigatórios — ABP-0005 §4.1), estados adicionais próprios, e restrições de transição quando existirem (ABP-0005 §4.2). Para cada estado adicional: nome, semântica declarada e relação com os básicos (por exemplo, a qual estado básico ele se reduz para Clients que não o compreendam — regra de degradação).

### 3.5 Limitações

Declaração explícita do que o Avatar **não** faz ou faz com restrições, quando a ausência de declaração puder induzir suposição indevida: limites de concorrência (Sessions simultâneas), limites de frequência de Intents, indisponibilidades temporárias ou contextuais, e restrições expressivas relevantes. Limitações são informativas para o planejamento do Client e normativas quando referenciadas por Policies.

### 3.6 Policies

Declaração das Policies aplicáveis (ABP-0003 §4.8) em nível de existência e efeito observável: que categorias de restrição o Runtime impõe (conteúdo comportamental, identidade, frequência, prioridade), sem obrigar a revelação de sua lógica interna. O Client DEVE poder saber *que* uma recusa por Policy é possível e *como* ela será sinalizada; NÃO tem direito a saber *por que* uma Policy existe. Parâmetros operacionais recomendados à publicação: janela de reconexão e limiares temporais (ABP-0005 §5).

### 3.7 Extensions

Enumeração das Extensions disponíveis (ABP-0013): namespace, versão, caráter (opcional por definição — princípio P7) e as Capabilities, estados ou Events que introduzem. Toda funcionalidade fora do núcleo DEVE aparecer aqui, e apenas aqui.

### 3.8 Metadados

Informações não normativas de catálogo e ecossistema: autoria, licenciamento do Avatar como ativo, categorias, idiomas de interação previstos, referências de documentação. Metadados NÃO DEVEM ser usados por implementações para decisões de protocolo.

---

## 4. Ciclo de vida do Manifest

1. **Publicação:** o Runtime torna o Manifest disponível pelo mecanismo de descoberta do binding em uso (ABP-0010).
2. **Atualização:** alterações geram nova versão do Manifest. Sessions em curso NÃO são afetadas — operam sobre o contrato congelado no handshake até terminarem.
3. **Depreciação e retirada:** a retirada de Capabilities ou estados segue o ciclo de depreciação da ABP-0015; a retirada do Avatar em si DEVE invalidar o estabelecimento de novas Sessions com Error apropriado, sem afetar a semântica de Manifests arquivados.

---

## 5. Relação entre Manifest e verdade operacional

O Manifest declara; a Session confirma. A hierarquia de verdade para o Client é: (1) o contrato congelado no handshake prevalece sobre (2) o Manifest publicado, que prevalece sobre (3) qualquer suposição. Divergência entre o comportamento operacional do Runtime e o contrato congelado é violação de conformidade e DEVE ser tratada como defeito, sinalizável pelo modelo de erros (ABP-0014).
