# Contributing to the Avatar Behavior Protocol

Thank you for considering a contribution. This project is an open protocol with a reference
implementation, so changes touch the specification, the runtime and the clients together.

## About this project's development

This project was built with AI assistance (large language model tools helped write and review
code, documentation and tests). Every contribution is reviewed by a person, and you are responsible
for what you submit, whatever tool helped you write it. Please say in your pull request if an AI
tool produced a significant part of the change, so reviewers know what to look at closely.

## The spec comes first

The specification in `spec/` is the source of truth. The code cites the sections it implements
(for example `// ABP-0009 §7.1`).

- A change to protocol behaviour starts with the relevant RFC. Update the spec, then the code.
- If the code and the spec disagree, that is a defect to report, not something to patch silently.
- Do not rename wire identifiers (`abp.v1`, `/abp/`, `ext:abp.*`, `ABP-NNNN` file names, the
  `abp-mcp` binary, environment variables). They are part of the contract.
- The specification is written in Portuguese. Pull requests that change it should keep the
  language. Translations are welcome as separate documents.

Both implementations must stay interoperable. A protocol change usually means touching the
TypeScript runtime, the Python client and the conformance suite in the same pull request.

## Setup

Node.js 22 or newer and Python 3.10 or newer.

```bash
npm --prefix typescript/abp-reference ci
npm --prefix typescript/abp-reference run build
npm --prefix typescript/abp-reference run test:unit
pip install ./python websockets
```

Run the runtime in one terminal and the checks in another:

```bash
npm --prefix typescript/abp-reference start          # port 8787 by default (ABP_PORT to change)
python conformance/run_conformance.py --url http://localhost:8787   # must print 11/11 passed
python demo/demo_client.py
python examples/python-client/hello_abp.py
node examples/websocket-client/client.mjs
node examples/inline-tags/inline-tags.mjs            # needs the build
node examples/mcp/list-tools.mjs
```

The CI workflow (`.github/workflows/ci.yml`) runs the unit tests, the conformance suite, the Python
demos, the examples and the HTTP checks against a started runtime. A pull request should pass it.

There is no linter. TypeScript is compiled with `tsc` and must build without errors.

## Before you open a pull request

- `npm run build` and `npm run test:unit` pass in `typescript/abp-reference`.
- The conformance suite passes against a running runtime (11/11).
- New behaviour has a test. Unit tests run without sockets where possible.
- Documentation changes keep the English README and the Portuguese README in step, or say which
  one is out of date.
- No secrets, personal paths, private assets or machine-specific settings in the diff. API keys
  come from the environment and are never committed.
- Third-party code or assets: add the license to `NOTICE` and make sure the license allows it.

## Adding an avatar

See the "Adding an avatar" section of the README. A new avatar needs a manifest that declares only
the capabilities it really implements, and it must pass the conformance suite. Art you contribute
must be yours to license under Apache-2.0 (code and artwork in this repository use that license).

## Good first issues

Look for the `good first issue` label on the issue tracker. Translating parts of the specification
into English, writing a client in another language and improving the browser demos are good places
to start.

## Commit and pull request conventions

- One logical change per pull request. Keep unrelated refactors separate.
- Commit messages in the imperative mood, with a short subject line. Reference the RFC section when
  it helps (`spec(ABP-0006): ...`).
- Describe what changed and why, and how you checked it.

## Conduct

Participation is governed by the [Code of Conduct](CODE_OF_CONDUCT.md). Security issues are not
handled in public issues; see [SECURITY.md](SECURITY.md).

## License of contributions

Code contributions are licensed under the Apache License 2.0. Specification contributions are
licensed under CC BY 4.0. By submitting a contribution you agree to license it under these terms.
