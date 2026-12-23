# ABP Behavior Director (Outside-ABP Ecosystem Adapter)

Este módulo fica **fora da especificação ABP** e demonstra a arquitetura **System 2 + System 1**:

- **System 2 (qualquer chatbot / LLM / RAG):** gera **texto puro** normalmente (sem precisar conhecer JSON ou catálogos ABP).
- **System 1 (`BehaviorDirector`):** analisa cada frase gerada (via classificador discriminativo como **Jev** usando `Choice`/`Score`/`Noul`, ou `RuleDirector` local) e traduz em Intents ABP respeitando estritamente o `vigentSet` negociado do avatar (`aria` Tier 3 ou `bit` Tier 1).

## Como rodar

Com o runtime ABP rodando (`npm start` em `typescript/abp-reference`):

```powershell
# Dirigindo a Aria (Tier 3)
python demo/director/behavior_director.py --avatar aria

# Dirigindo o Bit (Tier 1) — degradação automática para apenas emoções
python demo/director/behavior_director.py --avatar bit
```

Para usar o **Jev** em produção, defina `JEV_API_KEY` (e opcionalmente `JEV_API_URL`) no ambiente. Sem chave, o adaptador usa o `RuleDirector` local automaticamente.
