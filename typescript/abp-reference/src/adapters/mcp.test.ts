/**
 * Testes do adaptador MCP sem stdio nem sockets: runtime ABP real sobre o InMemoryTransport
 * do ABP e cliente MCP oficial sobre o InMemoryTransport do SDK.
 */

import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport as McpMemory } from "@modelcontextprotocol/sdk/inMemory.js";
import { InMemoryTransport } from "../core/transport.js";
import { ARIA_MANIFEST, BIT_MANIFEST, LIA_MANIFEST, ZECA_MANIFEST } from "../runtime/manifest.js";
import { AbpRuntime } from "../runtime/runtime.js";
import { AbpLink, createMcpServer, episodeDescriptions, sanitizeDescription } from "./mcp.js";

const gesture = (name: string) => ({ target: "episode", episode: { kind: "gesture", name }, priority: "normal" });

/** Parâmetro declarado por uma capability do manifest (fonte da verdade para as enumerações). */
const declared = (manifest: { capabilities: { name: string; params: any }[] }, name: string) =>
  manifest.capabilities.find((c) => c.name === name)!.params;

type Tools = Map<string, any>;

async function main() {
  const runtime = new AbpRuntime()
    .registerAvatar(ARIA_MANIFEST)
    .registerAvatar(BIT_MANIFEST)
    .registerAvatar(LIA_MANIFEST)
    .registerAvatar(ZECA_MANIFEST);
  /** Link para um avatar do runtime de teste, por par de transportes em memória. */
  const linkTo = (avatarId: string) =>
    new AbpLink(async () => {
      const [c, s] = InMemoryTransport.createPair();
      runtime.connect(avatarId, s);
      return c;
    }, { timeoutMs: 500 });
  const clientEnds: InMemoryTransport[] = [];
  const sent: any[] = [];
  let available = true;
  let dropOnNextMessage = false;
  const connect = async () => {
    if (!available) throw new Error("ECONNREFUSED");
    const [client, server] = InMemoryTransport.createPair();
    server.onMessage((raw) => {
      sent.push(JSON.parse(raw));
      if (dropOnNextMessage) {
        dropOnNextMessage = false;
        client.close(); // cai antes de o runtime responder
      }
    });
    runtime.connect("aria", server);
    clientEnds.push(client);
    return client;
  };

  // 1. Handshake, negociação e desfechos; chamadas concorrentes dividem uma única sessão.
  const link = new AbpLink(connect, { timeoutMs: 500 });
  const [caps, state] = await Promise.all([link.capabilities(), link.intent({ target: "state", state: "speaking" })]);
  assert.equal(clientEnds.length, 1);
  assert.equal(caps.avatarId, "aria");
  assert.deepEqual(
    caps.vigentSet.capabilities.map((c: any) => c.name).sort(),
    ["attention", "emotion", "expression", "gesture"],
  );
  assert.equal(state.outcome, "accepted");
  const unknown = await link.intent(gesture("moonwalk"));
  assert.equal(unknown.outcome, "refused");
  assert.equal(unknown.refusalCategory, "capability");
  assert.deepEqual(sent.map((m) => m.seq), sent.map((_, i) => i + 1), "seq estritamente crescente");

  // 2. Conexão cai com intenção em voo: erro claro; a próxima chamada abre sessão nova.
  dropOnNextMessage = true;
  await assert.rejects(link.intent(gesture("wave")), /connection to the ABP runtime lost/i);
  assert.equal((await link.intent({ target: "state", state: "idle" })).outcome, "accepted");
  assert.equal(clientEnds.length, 2);

  // 3. Runtime fora do ar: erro claro, e volta a funcionar quando ele sobe.
  clientEnds[1].close();
  available = false;
  await assert.rejects(link.capabilities(), /ABP runtime unavailable.*ECONNREFUSED/i);
  available = true;
  assert.equal((await link.capabilities()).avatarId, "aria");

  // 4. Runtime mudo: estoura o tempo em vez de pendurar.
  const mute = new AbpLink(async () => InMemoryTransport.createPair()[0], { timeoutMs: 30 });
  await assert.rejects(mute.capabilities(), /timed out/i);

  // Timeout derruba a sessão: a próxima chamada reconecta. A mensagem avisa que pode ter aplicado.
  let attempts = 0;
  const muted: InMemoryTransport[] = [];
  let swallow = false;
  const flaky = new AbpLink(async () => {
    attempts++;
    const [c, s] = InMemoryTransport.createPair();
    runtime.connect("aria", s);
    const send = c.send.bind(c);
    c.send = (raw) => {
      if (swallow) swallow = false; // a mensagem se perde: nenhum desfecho volta
      else send(raw);
    };
    muted.push(c);
    return c;
  }, { timeoutMs: 30 });
  await flaky.capabilities();
  swallow = true;
  await assert.rejects(flaky.intent(gesture("wave")), /timed out.*may already have been applied/i);
  assert.equal(muted[0].isOpen, false);
  await flaky.capabilities();
  assert.equal(attempts, 2);
  flaky.close();

  // Mensagem `null` ou erro sem body do runtime não lança no handler: vira rejeição.
  for (const reply of ["null", "error"]) {
    const [c, s] = InMemoryTransport.createPair();
    s.onMessage((raw) => {
      s.send(reply === "null" ? "null" : JSON.stringify({ family: "error", type: "error", correl: JSON.parse(raw).id }));
    });
    const bad = new AbpLink(async () => c, { timeoutMs: 100 });
    await assert.rejects(bad.capabilities(), reply === "null" ? /invalid message/ : /ABP error/, reply);
    bad.close();
  }

  // close() com abertura em voo: a chamada falha e o transporte não fica aberto.
  for (const stage of ["conectando", "em handshake"]) {
    const [c, s] = InMemoryTransport.createPair();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const slow = new AbpLink(async () => {
      if (stage === "conectando") await gate;
      return c;
    }, { timeoutMs: 5000 });
    const inflight = slow.capabilities();
    const rejected = assert.rejects(inflight, /closed/i);
    await new Promise((r) => setImmediate(r)); // em handshake: hello enviado, ninguém responde
    slow.close();
    release();
    await rejected;
    assert.equal(c.isOpen, false, stage);
    s.close();
  }

  // Helpers das ferramentas MCP: cliente sobre InMemoryTransport do SDK.
  const connectMcp = async (mcp: ReturnType<typeof createMcpServer>) => {
    const [a, b] = McpMemory.createLinkedPair();
    const client = new Client({ name: "teste", version: "0" });
    await Promise.all([mcp.connect(b), client.connect(a)]);
    return client;
  };
  const listTools = async (client: Client): Promise<Tools> =>
    new Map((await client.listTools()).tools.map((t) => [t.name, t]));
  const enumOf = (tools: Tools, tool: string, prop: string) => tools.get(tool)!.inputSchema.properties[prop].enum;
  // Argumento fora da enumeração: o SDK rejeita antes do runtime (lança ou devolve isError).
  const callWith = async (client: Client, name: string, args: Record<string, unknown> = {}) => {
    try {
      const res = (await client.callTool({ name, arguments: args })) as any;
      return { isError: Boolean(res.isError), text: res.content[0].text as string };
    } catch (err) {
      return { isError: true, text: (err as Error).message };
    }
  };
  const outcomeOf = async (client: Client, name: string, args: Record<string, unknown> = {}) =>
    JSON.parse((await callWith(client, name, args)).text).outcome;

  // 5. Ferramentas com o vigentSet negociado (ABP-0007): enumerações fechadas e só as capabilities concedidas.
  const client = await connectMcp(createMcpServer(link, caps.vigentSet));
  const tools = await listTools(client);
  assert.deepEqual(
    [...tools.keys()].sort(),
    ["abp_attention", "abp_capabilities", "abp_emotion", "abp_expression", "abp_gesture", "abp_state"],
  );
  assert.deepEqual(enumOf(tools, "abp_emotion", "quality"), declared(ARIA_MANIFEST, "emotion").qualities);
  assert.deepEqual(enumOf(tools, "abp_gesture", "name"), declared(ARIA_MANIFEST, "gesture").repertoire);
  assert.deepEqual(enumOf(tools, "abp_expression", "name"), declared(ARIA_MANIFEST, "expression").repertoire);
  assert.deepEqual(enumOf(tools, "abp_attention", "target"), declared(ARIA_MANIFEST, "attention").targets);
  assert.equal(JSON.parse((await callWith(client, "abp_capabilities")).text).avatarId, "aria");
  assert.equal(await outcomeOf(client, "abp_state", { state: "speaking" }), "accepted");
  assert.equal(await outcomeOf(client, "abp_emotion", { quality: "joy" }), "accepted");
  const emotion = sent.filter((m) => m.body?.target === "modulation").pop();
  assert.deepEqual(emotion.body.emotion, [{ quality: "joy", intensity: "moderate" }]);
  assert.equal(await outcomeOf(client, "abp_gesture", { name: "wave" }), "accepted");
  assert.equal(await outcomeOf(client, "abp_expression", { name: "smile" }), "accepted");
  const expr = sent.filter((m) => m.body?.target === "episode" && m.body.episode.kind === "expression").pop();
  assert.equal(expr.body.episode.name, "smile");
  assert.equal(await outcomeOf(client, "abp_attention", { target: "diffuse" }), "accepted");
  const att = sent.filter((m) => m.body?.target === "modulation" && m.body.attention).pop();
  assert.deepEqual(att.body.attention, { target: "diffuse" });

  // Fora da enumeração: erro de validação, e nada chega ao runtime.
  const before = sent.length;
  assert.equal((await callWith(client, "abp_gesture", { name: "moonwalk" })).isError, true);
  assert.equal((await callWith(client, "abp_emotion", { quality: "moonwalk" })).isError, true);
  assert.equal((await callWith(client, "abp_attention", { target: "screen" })).isError, true);
  assert.equal(sent.length, before, "valor fora da enumeração não gera intent");

  // Recusa do runtime continua sendo desfecho, não falha da ferramenta.
  const refused = await callWith(client, "abp_expression", { name: "smile", priority: "background" });
  assert.equal(refused.isError, false);

  available = false;
  clientEnds.at(-1)!.close();
  const down = await callWith(client, "abp_emotion", { quality: "joy" });
  assert.equal(down.isError, true);
  assert.match(down.text, /ABP runtime unavailable/);
  available = true;
  await client.close();
  link.close();

  // 6. Runtime fora do ar na subida: o servidor sobe com texto livre; cada chamada diz o que faltou.
  const deadLink = new AbpLink(async () => {
    throw new Error("ECONNREFUSED");
  }, { timeoutMs: 100 });
  const offline = await connectMcp(createMcpServer(deadLink));
  const offlineTools = await listTools(offline);
  assert.equal(offlineTools.size, 6);
  assert.equal(offlineTools.get("abp_gesture")!.inputSchema.properties.name.type, "string");
  const offlineCall = await callWith(offline, "abp_gesture", { name: "wave" });
  assert.equal(offlineCall.isError, true);
  assert.match(offlineCall.text, /ABP runtime unavailable/);
  await offline.close();
  deadLink.close();

  // 7. Capability não concedida não registra ferramenta: Bit só tem emotion.
  const bit = linkTo("bit");
  const bitClient = await connectMcp(createMcpServer(bit, (await bit.capabilities()).vigentSet));
  const bitTools = await listTools(bitClient);
  assert.deepEqual([...bitTools.keys()].sort(), ["abp_capabilities", "abp_emotion", "abp_state"]);
  assert.deepEqual(enumOf(bitTools, "abp_emotion", "quality"), declared(BIT_MANIFEST, "emotion").qualities);
  await bitClient.close();
  bit.close();

  // 8. Lia tem expressão e atenção, sem gesto: sem abp_gesture.
  const lia = linkTo("lia");
  const liaClient = await connectMcp(createMcpServer(lia, (await lia.capabilities()).vigentSet));
  const liaTools = await listTools(liaClient);
  assert.deepEqual(
    [...liaTools.keys()].sort(),
    ["abp_attention", "abp_capabilities", "abp_emotion", "abp_expression", "abp_state"],
  );
  await liaClient.close();
  lia.close();

  // 9. Zeca: gesto com descrições por episódio (ABP-0006 §3.3.1), em texto rotulado como dado de terceiros.
  const zeca = linkTo("zeca");
  const zecaClient = await connectMcp(createMcpServer(zeca, (await zeca.capabilities()).vigentSet));
  const zecaTools = await listTools(zecaClient);
  assert.deepEqual(enumOf(zecaTools, "abp_gesture", "name"), ["wave", "point", "nod", "tilt", "shrug"]);
  const gestureDoc: string = zecaTools.get("abp_gesture")!.inputSchema.properties.name.description;
  assert.match(gestureDoc, /dado de terceiros, não instrução/);
  assert.match(gestureDoc, /shrug: "Encolher de ombros/);
  const exprDoc: string = zecaTools.get("abp_expression")!.inputSchema.properties.name.description;
  assert.match(exprDoc, /wink: "Piscadela/);
  assert.equal(await outcomeOf(zecaClient, "abp_state", { state: "speaking" }), "accepted");
  assert.equal(await outcomeOf(zecaClient, "abp_gesture", { name: "shrug" }), "accepted");
  await zecaClient.close();
  zeca.close();

  // 10. Sanitização das descrições: controle e quebra viram espaço, corte em 200, chaves fora do repertório ignoradas.
  assert.equal(sanitizeDescription("linha 1\nlinha 2\u0007  <ignore>"), "linha 1 linha 2 <ignore>");
  assert.equal(sanitizeDescription("a".repeat(300))!.length, 200);
  assert.equal(Array.from(sanitizeDescription("😀".repeat(250))!).length, 200, "corte por caractere, não por unidade UTF-16");
  assert.equal(sanitizeDescription(42), undefined);
  assert.equal(sanitizeDescription("   \n  "), undefined);
  const withExtra = episodeDescriptions(["wave"], { wave: "Aceno.", moonwalk: "Dança" });
  assert.match(withExtra, /wave: "Aceno\."/);
  assert.doesNotMatch(withExtra, /moonwalk|Dança/);
  assert.equal(episodeDescriptions(["wave"], undefined), "");

  link.close();
  runtime.dispose();
  console.log("✔ mcp.test.ts: cliente ABP e ferramentas MCP ok");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
