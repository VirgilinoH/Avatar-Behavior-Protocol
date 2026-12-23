# ABP-EXT-spatial — Extensão Espacial 3D (`ext:abp.spatial@1.0`)

**Status:** Draft
**Categoria:** Extension — Normativa
**Namespace:** `ext:abp.spatial@1.0` (`abp.spatial`, versão `1.0`)
**Requer:** ABP-0002 (P2, P4, P6, P7), ABP-0006, ABP-0007, ABP-0008, ABP-0011, ABP-0013, ABP-0014, ABP-0017, ABP-0019
**Requerida por:** Avatares `tier-4-full` e runtimes espaciais 3D (VRM, Unity, Unreal, XR)

---

## 1. Resumo

Este documento define a Extension pública **`ext:abp.spatial@1.0`**, projetada para avatares espaciais 3D de perfil `tier-4-full` (ABP-0019 §3.4). A extensão estende o modelo comportamental do núcleo (ABP-0008) com três primitivas semânticas de ancoragem espacial:

1. **Atenção espacial 3D** (`attention`): direcionamento de foco comunicativo para um ponto tridimensional (`coords`) e/ou uma entidade identificável na cena (`entityId`);
2. **Postura semântica** (`posture`): estado corporal macroscópico e interpretativo (`standing`, `seated`, `leaning`);
3. **Orientação semântica** (`orientTo`): direcionamento corporal ou de tronco/cabeça em direção a um referente espacial (`entityId` ou `coords`).

Em estrita observância aos princípios **P2 (Independência de motor gráfico)** e **P4 (Comunicação baseada em comportamento)** da ABP-0002, esta especificação opera exclusivamente no plano da **intenção semântica**. Dados mecânicos ou de esqueleto — tais como ângulos de ossos (*bone angles*), rotações de juntas, quaternions de rig, cinemática inversa, pesos de *blend* ou matrizes de transformação de vértices — são **terminantemente proibidos**.

---

## 2. Motivação e Fronteira Semântica

No núcleo do protocolo (ABP-0008 §7), a Capability `attention` restringe-se a alvos nominais declarados no Manifest (`interlocutor`, `diffuse`, pontos de interesse pré-nomeados), mantendo coordenadas espaciais fora do núcleo. Contudo, em ambientes 3D interativos — salas virtuais, experiências XR, assistentes VRM ou cenas em motores 3D — o ambiente contém referentes dinâmicos cuja posição varia continuamente ou que surgem em tempo de execução.

A `ext:abp.spatial@1.0` preenche essa lacuna sem violar P2 ou P4:

- **O Client expressa *o que* e *para onde* no espaço compartilhado** (ex.: "olhe para a entidade `quadro-branco`", "adote postura sentada", "volte-se para as coordenadas do interlocutor").
- **O Runtime decide *como* manifestar** (cinemática inversa de cabeça, pescoço e olhos, deslocamento de centro de massa, animação de transição de assento, limites anatômicos e desvio de obstáculos).

Regras normativas de fronteira (ABP-0013 §2):

1. Esta Extension **NÃO PODE** redefinir a semântica de `attention`, `gesture` ou `state` do núcleo; quando não negociada, o Avatar opera normalmente pelo vocabulário do núcleo.
2. Mensagens desta Extension **NÃO DEVEM** transportar ângulos de ossos (*bone angles*), ângulos de Euler de articulações, identificadores de ossos (*hip*, *spine*, *neck*), ou parâmetros de motor gráfico.
3. Coordenadas (`coords`) representam **pontos de referência semântica no espaço compartilhado** (em metros no referencial declarado), jamais deslocamentos de malha ou alvos de junta.

---

## 3. Declaração no Manifest e Negociação

### 3.1 Declaração no Avatar Manifest (ABP-0006 §3.7)

Um Avatar que suporte esta Extension DEVE declará-la na seção `extensions` do Manifest (ABP-0017 §4) e PODE detalhar seus parâmetros na seção `capabilities`:

```json
{
  "extensions": [
    {
      "namespace": "abp.spatial",
      "version": "1.0",
      "uri": "ext:abp.spatial@1.0",
      "introduces": {
        "requests": ["abp.spatial:intent"],
        "events": ["abp.spatial:state.changed"]
      }
    }
  ],
  "capabilities": [
    {
      "name": "ext:abp.spatial",
      "version": "1.0",
      "availability": "always",
      "params": {
        "supportedPostures": ["standing", "seated", "leaning"],
        "supportedFrames": ["avatar-local", "scene", "interlocutor-local"],
        "defaultFrame": "avatar-local",
        "supportsEntityId": true,
        "supportsCoords": true,
        "supportsOrientTo": true
      }
    }
  ]
}
```

*(Exemplo acima informativo quanto à forma concreta de declaração; os campos semânticos são normativos.)*

### 3.2 Negociação na Session (ABP-0007 §6)

1. Conforme ABP-0013 §5, `ext:abp.spatial@1.0` DEVE ser explicitamente negociada no handshake (`control/negotiate` → `control/negotiated`) na lista `required` ou `desired` do Client.
2. Embora voltada ao perfil `tier-4-full` (ABP-0019 §3.4), a presença do `profile: "tier-4-full"` no Manifest NÃO dispensa a negociação explícita nem autoriza o Client a presumir suporte sem constar no `vigentSet`.
3. O uso de qualquer mensagem ou campo de `ext:abp.spatial@1.0` em uma Session onde a Extension não figure no `vigentSet` DEVE ser recusado pelo Runtime com o Error `capability:not_negotiated` (código `5001`, ABP-0014 Anexo A) ou `intent.outcome` com `outcome: "refused"` e `refusalCategory: "capability"`.

---

## 4. Modelo de Dados e Formato em Linha (`SpatialIntent`)

No *wire format* JSON (ABP-0017 §2), a solicitação espacial trafega como uma mensagem `family: "request"` com `type: "abp.spatial:intent"` cujo `body` satisfaz a definição canônica **`SpatialIntent`** (`spec/schema/abp-v1-extensions.schema.json#/$defs/SpatialIntent`).

Todo objeto `SpatialIntent` DEVE conter ao menos um dos campos comportamentais: `attention`, `posture` ou `orientTo`. Campos desconhecidos DEVEM ser ignorados com segurança (P6), e `null` NÃO DEVE ser utilizado como valor (ABP-0017 §1).

### 4.1 Atenção Espacial 3D (`attention`)

Ajusta o foco espacial 3D dentro da camada modulatória (ABP-0008 §7), substituindo ou refinando o alvo de atenção vigente até nova determinação.

| Campo | Tipo | Obrigatório | Semântica |
|---|---|---|---|
| `target` | string | não | Rótulo semântico complementar (ex.: `"entity"`, `"point"`, `"interlocutor"`, `"diffuse"`). |
| `entityId` | string | não | Identificador semântico estável de uma entidade, participante ou objeto reconhecido na cena pelo Runtime. |
| `coords` | objeto `{ x, y, z }` | não | Coordenadas 3D semânticas (números finitos em metros) no referencial `frame`. Convenção padrão: sistema dextrogiro com eixo `y` ascendente (+Y para cima, +Z à frente no referencial `avatar-local`). |
| `frame` | string | não | Referencial espacial de `coords`: `"avatar-local"` (padrão), `"scene"` ou `"interlocutor-local"`. |
| `gazePriority` | string | não | Qualificador semântico de engajamento: `"eyes-first"` (olhar discreto), `"head-and-eyes"` (atenção natural) ou `"full-body"` (engajamento amplo). |

Regras normativas para `attention`:

1. Quando `attention` estiver presente, ao menos um dentre `entityId`, `coords` ou `target` DEVE ser informado.
2. Quando ambos `entityId` e `coords` forem fornecidos, `entityId` prevalece como âncora semântica primária caso o Runtime acompanhe a entidade dinamicamente; `coords` atua como posição inicial ou *fallback* se a entidade não puder ser resolvida.
3. Um `gazePriority` NÃO especifica ângulos máximos de rotação nem distribuição percentual entre ossos; o Runtime preserva autonomia anatômica total.

### 4.2 Postura Semântica (`posture`)

Define a postura corporal macroscópica pretendida para o Avatar na camada modulatória/estrutural persistente:

- **`"standing"`**: postura ereta, em pé, com suporte próprio do avatar;
- **`"seated"`**: postura sentada, em repouso sobre assento ou superfície compatível da cena;
- **`"leaning"`**: postura inclinada ou apoiada de forma relaxada/atenta (por exemplo, inclinado à frente em escuta ou apoiado lateralmente).

Regras normativas para `posture`:

1. O Runtime DEVE validar o valor solicitado contra `supportedPostures` negociado. Caso uma postura suportada pelo vocabulário da extensão não seja praticável no contexto físico/cênico atual do Avatar (por exemplo, `seated` sem assento disponível na cena), o Runtime PODE **adaptar** ou **degradar** para postura compatível (reportando `intent.outcome` com `outcome: "adapted"` ou `"degraded"`), ou **recusar** com `outcome: "refused"` (`refusalCategory: "state"` ou `"capability"`).
2. A postura persiste até nova Intent espacial, decaimento declarado no Manifest ou término da Session (ABP-0008 §9).
3. Alterar `posture` NÃO altera o `state` comportamental básico (`idle`, `listening`, `thinking`, `speaking`), salvo se o Manifest declarar restrições explícitas em `episodeAdmissibility`.

### 4.3 Orientação Semântica (`orientTo`)

Solicita que o Avatar oriente sua frente comunicativa (torso e/ou postura direcional) em direção a um referente espacial, sem prescrever ângulos de rotação:

| Campo | Tipo | Obrigatório | Semântica |
|---|---|---|---|
| `entityId` | string | não | Identificador semântico da entidade para a qual o Avatar deve orientar-se. |
| `coords` | objeto `{ x, y, z }` | não | Ponto espacial 3D em metros no referencial `frame` para orientação direcional. |
| `frame` | string | não | Referencial espacial: `"avatar-local"` (padrão), `"scene"` ou `"interlocutor-local"`. |
| `mode` | string | não | Intenção semântica de orientação: `"face"` (voltar-se frontalmente), `"glance"` (orientação breve/parcial) ou `"turn-body"` (reorientação completa de corpo). |

Quando `orientTo` estiver presente, ao menos `entityId` ou `coords` DEVE ser fornecido.

### 4.4 Qualificadores de Governo e Temporais

O `SpatialIntent` aceita os qualificadores declarativos alinhados à ABP-0008 §§8–9:

- `priority`: `"background"` | `"normal"` | `"urgent"` (padrão `"normal"`).
- `validityMs`: número não negativo indicando a janela de validade em milissegundos.
- `transition`: qualificador qualitativo opcional — `"natural"` | `"prompt"` | `"gradual"` — expressando urgência comunicativa da transição, nunca duração fixa em quadros ou curva de animação.

---

## 5. Interação com o Núcleo, Conflitos e Degradação Graciosa

1. **Precedência e conflitos (ABP-0008 §8):** imperativos do sistema e Policies filtram qualquer `SpatialIntent`. Em concorrência entre `SpatialIntent` e episódios de `gesture` (como `point`), o Runtime DEVE preferir composição quando possível (ex.: orientar o corpo e apontar) e aplicar precedência por `priority` quando houver exclusão física.
2. **Coerência com `attention` do núcleo:** um ajuste de `attention` via `ext:abp.spatial@1.0` atualiza o foco comunicativo vigente. Se posteriormente o Client enviar `attention` do núcleo (ABP-0017 §3.1), o ajuste mais recente substitui o anterior (ABP-0008 §8.3.4).
3. **Degradação graciosa (ABP-0007 §7, ABP-0019 §5):**
   - Se a Extension não for concedida na negociação, o Client `tier-4-full` DEVE degradar para `attention` nominal do núcleo (`interlocutor` / `diffuse`) e `gesture` declarados no `vigentSet`.
   - Se o Runtime aceitar a negociação mas não puder atingir exatamente `coords` (por restrição anatômica ou de Policy), DEVE reportar `intent.outcome` como `"adapted"` ou `"degraded"` indicando o desvio no campo `delta`.
4. **Fronteira de Session (ABP-0008 §9):** ao encerramento da Session, `posture`, `orientTo` e `attention` retornam ao estado de repouso do Runtime conforme suas Policies.

---

## 6. Eventos e Desfechos Observáveis

1. Toda `abp.spatial:intent` DEVE produzir exatamente um Event `intent.outcome` (ABP-0011 §3.6) com `intent` correlacionado ao `id` da mensagem de origem e `outcome` ∈ `{ "accepted", "adapted", "degraded", "refused", "expired" }`.
2. Runtimes PODEM emitir o Event opcional `abp.spatial:state.changed` (`family: "event"`, `type: "abp.spatial:state.changed"`) sempre que a postura ou orientação espacial mudar por autonomia do Runtime ou após conclusão de adaptação relevante, portando `cause` ∈ `{ "client", "autonomy", "system" }` (ABP-0011 §2).

---

## 7. Exemplos *(Informativo)*

### 7.1 Solicitação de postura, orientação e atenção 3D

```json
{
  "abp": "1.0",
  "id": "m-0401",
  "session": "s-9af31",
  "family": "request",
  "type": "abp.spatial:intent",
  "seq": 401,
  "ts": "2026-12-17T16:30:00.120-03:00",
  "body": {
    "posture": "leaning",
    "orientTo": {
      "entityId": "whiteboard-1",
      "frame": "scene",
      "mode": "face"
    },
    "attention": {
      "entityId": "whiteboard-1",
      "coords": { "x": 1.2, "y": 1.45, "z": 2.0 },
      "frame": "scene",
      "gazePriority": "head-and-eyes"
    },
    "transition": "natural",
    "priority": "normal",
    "validityMs": 3000
  }
}
```

### 7.2 Mudança apenas para postura sentada

```json
{
  "abp": "1.0",
  "id": "m-0402",
  "session": "s-9af31",
  "family": "request",
  "type": "abp.spatial:intent",
  "seq": 402,
  "ts": "2026-12-17T16:30:05.000-03:00",
  "body": {
    "posture": "seated",
    "transition": "gradual"
  }
}
```
