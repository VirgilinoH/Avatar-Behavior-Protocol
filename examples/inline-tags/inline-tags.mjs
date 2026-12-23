// Inline tags: the LLM writes ordinary text with tags such as <joy:strong> or <wave>,
// and the runtime turns each tag into an ABP intent as soon as the tag closes.
//
//   cd typescript/abp-reference && npm install && npm run build
//   node examples/inline-tags/inline-tags.mjs
//
// This example needs no server: it prints the intents instead of sending them.
// To send them for real, replace `sendIntent` with a call into an ABP session
// (see examples/websocket-client/client.mjs).

import { createInlineParser } from "../../typescript/abp-reference/dist/inline/parser.js";
import { drive } from "../../typescript/abp-reference/dist/inline/drive.js";

// The vocabulary must come from the negotiated capabilities of the avatar (ABP-0007).
// Here it is written out by hand; a real client reads it from the vigentSet.
const vocab = {
  emotions: ["joy", "interest", "surprise", "concern"],
  gestures: ["wave", "point", "nod"],
  expressions: ["smile", "greeting"],
};

// A model stream, split on purpose in the middle of tags (the parser joins them back).
const chunks = [
  "Oi! ", "<wa", "ve>", " Que bom te ",
  "ver hoje ", "<joy:str", "ong>", "de verdade. ",
  "Quer ", "saber ", "mais? ", "<nod>",
];

async function* stream() {
  for (const chunk of chunks) {
    await new Promise((resolve) => setTimeout(resolve, 20));
    yield chunk;
  }
}

let counter = 0;
const sendIntent = (body) => {
  const id = `intent-${++counter}`;
  console.log(`[intent ${id}]`, JSON.stringify(body));
  return id;
};

const started = performance.now();
const result = await drive(
  stream(),
  createInlineParser(vocab),
  sendIntent,
  (text) => process.stdout.write(text),
  () => performance.now() - started,
);

console.log("\n\nplain text (tags removed):", JSON.stringify(result.text));
console.log(`intents sent: ${result.intents.length}`);
