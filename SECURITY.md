# Report a security vulnerability

[Start a private report on GitHub](https://github.com/imagine-art/OpenHiggsfield/security/advisories/new). You can also open **Security → Report a vulnerability** in this repository. Keep the details out of public issues, pull requests, and chat.

Use this channel for problems such as a page accessing the local runner without permission, a provider key appearing in a browser response, or a project exposing files you did not choose to share.

## What to include

- The release tag or commit, operating system, browser, and how you opened the studio.
- The affected tool or runner route, what access you expected, and what happened.
- Steps to reproduce with sample media and dummy credentials, plus the potential impact.

Remove secrets, private links, personal media, and identifying details from attachments. A saved editable timeline can contain entire source recordings, including sections you trimmed out.

## If you exposed a credential

Stop the local runner. Restarting it issues a new pairing token. If a provider API key was exposed, revoke it with the provider and review recent usage before configuring a replacement. Restarting the runner only replaces its own token.

For ordinary setup and export problems, see [Support](SUPPORT.md).
