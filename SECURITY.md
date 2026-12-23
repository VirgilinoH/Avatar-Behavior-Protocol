# Security Policy

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Report it privately with **GitHub private vulnerability reporting**: open the repository's
**Security** tab and choose **Report a vulnerability** (a private security advisory). Only the
maintainers can see it, and it stays private until a fix is ready.

Include, when you can:

- the affected component (`typescript/abp-reference` runtime, MCP adapter, Python client, a demo page);
- the version or commit you tested;
- steps to reproduce, and the impact you expect;
- whether you want credit in the advisory.

Maintainers are volunteers, so response times vary; we will agree a fix and a disclosure date with you.

## Scope and known limits

The reference runtime is a demo implementation. Its README and the specification say so explicitly:

- the local demo binds to `127.0.0.1` and uses `ws://` without authentication (`demo-unsigned`
  integrity regime, ABP-0012 §5);
- production deployments must use `wss://` and authentication, as the specification requires
  (ABP-0018 §7);
- the demo pages load libraries from a public CDN at run time; see [NOTICE](NOTICE).

Reports that restate these documented limits are welcome as hardening suggestions, but they are not
vulnerabilities in the reference demo on their own.

## Supported versions

The project is in draft. Only the default branch receives security fixes.
