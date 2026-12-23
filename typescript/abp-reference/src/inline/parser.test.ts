/**
 * Testes do parser de tags inline (zero rede, sem framework).
 */

import assert from "node:assert/strict";
import { createInlineParser, type Out } from "./parser.js";

const vocab = {
  emotions: ["joy", "sad"],
  gestures: ["wave", "nod"],
  expressions: ["smile"],
};

const JOY = { target: "modulation", emotion: [{ quality: "joy", intensity: "moderate" }] };
const WAVE = { target: "episode", episode: { kind: "gesture", name: "wave" }, priority: "normal" };
const SMILE = { target: "episode", episode: { kind: "expression", name: "smile" }, priority: "normal" };

/** Junta textos adjacentes, para comparar o conteúdo sem depender de quebras de chunk. */
function collapse(outs: Out[]): Out[] {
  const result: Out[] = [];
  for (const out of outs) {
    const last = result[result.length - 1];
    if (out.kind === "text" && last?.kind === "text") {
      last.text += out.text;
    } else {
      result.push({ ...out });
    }
  }
  return result;
}

/** Alimenta os chunks e chama end(); devolve a saída completa. */
function run(chunks: string[], v: typeof vocab = vocab): Out[] {
  const parser = createInlineParser(v);
  const outs: Out[] = [];
  for (const chunk of chunks) outs.push(...parser.push(chunk));
  outs.push(...parser.end());
  return collapse(outs);
}

const text = (t: string): Out => ({ kind: "text", text: t });
const intent = (body: Record<string, unknown>): Out => ({ kind: "intent", body });

function testPlainText() {
  assert.deepEqual(run(["olá mundo"]), [text("olá mundo")]);
  assert.deepEqual(run([]), []);
}

function testEmotionTagDefaultsToModerate() {
  assert.deepEqual(run(["oi <joy>!"]), [text("oi "), intent(JOY), text("!")]);
}

function testEmotionIntensitySuffix() {
  assert.deepEqual(run(["<joy:strong>"]), [
    intent({ target: "modulation", emotion: [{ quality: "joy", intensity: "strong" }] }),
  ]);
  assert.deepEqual(run(["<sad:subtle>"]), [
    intent({ target: "modulation", emotion: [{ quality: "sad", intensity: "subtle" }] }),
  ]);
}

function testInvalidIntensityIsText() {
  assert.deepEqual(run(["<joy:huge>"]), [text("<joy:huge>")]);
  assert.deepEqual(run(["<joy:>"]), [text("<joy:>")]);
  assert.deepEqual(run(["<joy:strong:x>"]), [text("<joy:strong:x>")]);
}

function testGestureTag() {
  assert.deepEqual(run(["<wave>"]), [intent(WAVE)]);
}

function testExpressionTag() {
  assert.deepEqual(run(["<smile>"]), [intent(SMILE)]);
}

function testGestureWithSuffixIsText() {
  // Só emoções aceitam intensidade.
  assert.deepEqual(run(["<wave:strong>"]), [text("<wave:strong>")]);
}

function testUnknownTagIsText() {
  assert.deepEqual(run(["a <foo> b"]), [text("a <foo> b")]);
}

function testTagIsCaseSensitive() {
  assert.deepEqual(run(["<JOY>"]), [text("<JOY>")]);
}

function testLoneLessThanIsText() {
  assert.deepEqual(run(["a < b"]), [text("a < b")]);
  assert.deepEqual(run(["<>"]), [text("<>")]);
  assert.deepEqual(run(["<<joy>"]), [text("<"), intent(JOY)]);
}

function testTagSplitAcrossChunks() {
  assert.deepEqual(run(["oi <jo", "y>!"]), [text("oi "), intent(JOY), text("!")]);
}

function testEverySplitPointParses() {
  const whole = "x <wave> y <joy:strong> z";
  const expected = run([whole]);
  for (let i = 0; i <= whole.length; i++) {
    assert.deepEqual(run([whole.slice(0, i), whole.slice(i)]), expected, `split em ${i}`);
  }
}

function testCharByCharFeed() {
  const input = "fala <joy:strong> e <wave> <foo> <smile>, fim <a < b";
  const expected = run([input]);
  assert.deepEqual(run(input.split("")), expected);
  assert.deepEqual(expected, [
    text("fala "),
    intent({ target: "modulation", emotion: [{ quality: "joy", intensity: "strong" }] }),
    text(" e "),
    intent(WAVE),
    text(" <foo> "),
    intent(SMILE),
    text(", fim <a < b"),
  ]);
}

function testTextEmittedAsEarlyAsPossible() {
  const parser = createInlineParser(vocab);
  assert.deepEqual(parser.push("olá "), [text("olá ")]);
  // "<" pode ser o começo de uma tag: segurado.
  assert.deepEqual(parser.push("<"), []);
  assert.deepEqual(parser.push("w"), []);
  assert.deepEqual(parser.push("a"), []);
  assert.deepEqual(parser.push("v"), []);
  assert.deepEqual(parser.push("e"), []);
  assert.deepEqual(parser.push(">"), [intent(WAVE)]);
  assert.deepEqual(parser.end(), []);
}

function testPrefixThatCannotBecomeTagFlushesImmediately() {
  const parser = createInlineParser(vocab);
  assert.deepEqual(parser.push("a <"), [text("a ")]);
  // Nenhum nome do vocabulário começa com "z": o "<" não é tag e sai na hora.
  assert.deepEqual(parser.push("z"), [text("<z")]);
  assert.deepEqual(parser.push(" fim"), [text(" fim")]);
}

function testHoldbackIsCappedAt32Chars() {
  const longVocab = { emotions: ["a".repeat(40)], gestures: [], expressions: [] };
  const parser = createInlineParser(longVocab);
  // "<" + 31 letras = 32 caracteres: ainda segurado.
  assert.deepEqual(parser.push("<" + "a".repeat(31)), []);
  // O 33º caractere estoura o limite: tudo sai como texto.
  assert.deepEqual(parser.push("a"), [text("<" + "a".repeat(32))]);
  assert.deepEqual(parser.end(), []);
}

function testEndFlushesPendingTag() {
  const parser = createInlineParser(vocab);
  assert.deepEqual(parser.push("oi <jo"), [text("oi ")]);
  assert.deepEqual(parser.end(), [text("<jo")]);
}

function testEndFlushesLoneLessThan() {
  const parser = createInlineParser(vocab);
  assert.deepEqual(parser.push("<"), []);
  assert.deepEqual(parser.end(), [text("<")]);
}

function testIncompleteTagAtEndIsText() {
  assert.deepEqual(run(["<joy:stro"]), [text("<joy:stro")]);
}

function testOrderOfTextAndIntentsPreserved() {
  assert.deepEqual(run(["<wave>a<joy>b<smile>c"]), [
    intent(WAVE),
    text("a"),
    intent(JOY),
    text("b"),
    intent(SMILE),
    text("c"),
  ]);
}

function testEmotionAndGestureNamesResolveByVocabulary() {
  // Nome só de gesto não vira emoção, e vice-versa.
  assert.deepEqual(run(["<nod>"]), [intent({ target: "episode", episode: { kind: "gesture", name: "nod" }, priority: "normal" })]);
  assert.deepEqual(run(["<sad>"]), [intent({ target: "modulation", emotion: [{ quality: "sad", intensity: "moderate" }] })]);
}

function testParsersAreIndependent() {
  const a = createInlineParser(vocab);
  const b = createInlineParser(vocab);
  assert.deepEqual(a.push("<jo"), []);
  assert.deepEqual(b.push("<wa"), []);
  assert.deepEqual(a.push("y>"), [intent(JOY)]);
  assert.deepEqual(b.push("ve>"), [intent(WAVE)]);
}

testPlainText();
testEmotionTagDefaultsToModerate();
testEmotionIntensitySuffix();
testInvalidIntensityIsText();
testGestureTag();
testExpressionTag();
testGestureWithSuffixIsText();
testUnknownTagIsText();
testTagIsCaseSensitive();
testLoneLessThanIsText();
testTagSplitAcrossChunks();
testEverySplitPointParses();
testCharByCharFeed();
testTextEmittedAsEarlyAsPossible();
testPrefixThatCannotBecomeTagFlushesImmediately();
testHoldbackIsCappedAt32Chars();
testEndFlushesPendingTag();
testEndFlushesLoneLessThan();
testIncompleteTagAtEndIsText();
testOrderOfTextAndIntentsPreserved();
testEmotionAndGestureNamesResolveByVocabulary();
testParsersAreIndependent();

console.log("✔ parser.test.ts: all inline tag parser assertions passed");
