# Security Policy

## Supported Versions
KAIRO is currently in active pre-1.0 development. Security fixes are applied to the active development branch and `main` upon release.

## Reporting a Vulnerability
Please **do not** open a public GitHub issue for security vulnerabilities.
Report vulnerabilities privately through GitHub Security Advisories at:
https://github.com/Arisudan/Kairo/security/advisories/new

Please include:
- A clear description of the issue and potential impact
- Steps to reproduce or a minimal proof-of-concept
- Any affected files, routes, or dependencies

You can expect an initial acknowledgement on a best-effort basis within 7 days.

## Secrets & Credentials Policy
- Never commit API keys, tokens, `.env` files, or private credentials.
- External tooling (such as local Blender sockets or MCP servers) must remain disabled by default and never be exposed on public interfaces.
