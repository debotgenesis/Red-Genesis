# Security

Report vulnerabilities privately through GitHub's **Security** tab when enabled. Otherwise contact [@debotscience](https://x.com/debotscience) privately to arrange disclosure. Include the affected version, route, expected behavior and a minimal reproduction using dummy data. Never share seed phrases, wallet files or access tokens.

## Trust boundaries

- The browser requests wallet approval. Registration signs a mainnet memo and incurs network fees. Tipping is a separate direct SOL transfer capped by the interface at 0.1 SOL. Review the destination and amount before signing.
- If registration is pending, use verification retry before signing another transaction. Check the signature on Solana Explorer.
- Exported genome files and published metrics are untrusted input. The registry validates the shape and signed digest. Recompute performance locally.
- The automated wallet suite controls a mock signer and RPC. It spends no funds. Live wallet approval remains a separate manual check.
- Keep RPC credentials and Blob tokens server-side. Set hosting rate limits and usage alerts for public deployments. The registry currently lists stored objects to find recent entries.
