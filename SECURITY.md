# Reporting a security issue

Please report vulnerabilities privately. This includes unauthorized studio access, exposure of dedications or private receipts, and ways to bypass submission checks.

Use **Security → Report a vulnerability** on [GitHub](https://github.com/gksm-labs/radio/security) if available. Otherwise, use an email link in the [GKŠM Labs member directory](https://labs.gksm.sk/en/members) to ask for a private reporting channel for Rádio Gympel. Keep sensitive details out of the initial message and public issues.

Include the affected commit or deployment, the impact and steps to reproduce using a local installation and fictional data. Remove passwords, tokens, cookies, receipt IDs, names and dedications from logs and screenshots. If the problem affects a separately hosted school instance, notify its operator privately as well.

If credentials were exposed, rotate them with the relevant provider. For a lost studio device, choose **Odhlásiť všetky zariadenia** in the studio to revoke all current sessions. If the studio password was exposed, also change `ADMIN_PASSWORD` and [redeploy](docs/deployment.md).
