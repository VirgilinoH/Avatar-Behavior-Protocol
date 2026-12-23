// Starts the ABP MCP adapter over stdio, lists its tools and calls two of them.
// This is what an AI host does when it talks to the adapter, reduced to a script.
//
//   cd typescript/abp-reference && npm install && npm run build
//   npm start                                   # in another terminal (port 8787)
//   node examples/mcp/list-tools.mjs
//
// Set ABP_URL to point at another avatar, e.g. ws://127.0.0.1:8787/abp/bit.

import { pathToFileURL, fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const ref = path.resolve(here, "../../typescript/abp-reference");
const sdk = (file) => import(pathToFileURL(path.join(ref, "node_modules/@modelcontextprotocol/sdk/dist/esm", file)).href);

const { Client } = await sdk("client/index.js");
const { StdioClientTransport } = await sdk("client/stdio.js");

const transport = new StdioClientTransport({
  command: process.execPath,
  args: [path.join(ref, "dist/adapters/mcp.js")],
  env: { ...process.env, ABP_URL: process.env.ABP_URL ?? "ws://127.0.0.1:8787/abp/aria" },
  stderr: "inherit",
});
const client = new Client({ name: "abp-example-mcp", version: "0.1.0" });
await client.connect(transport);

const { tools } = await client.listTools();
console.log("tools:", tools.map((t) => t.name).join(", "));

const caps = await client.callTool({ name: "abp_capabilities", arguments: {} });
console.log("\nabp_capabilities:\n" + caps.content[0].text);

const emotion = await client.callTool({ name: "abp_emotion", arguments: { quality: "joy", intensity: "moderate" } });
console.log("\nabp_emotion(joy):", emotion.content[0].text);

await client.close();
