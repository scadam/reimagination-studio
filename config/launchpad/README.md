# Launchpad for Cowork

Launchpad for Cowork is a separate plugin that helps a person find work for Copilot Cowork in their own job. It has one skill and no
connector, so people can use it without a Studio account.

The Studio ships the release as it is: the ZIP in [plugin](plugin). It serves the newest `launchpad-for-cowork-<version>.zip` at
`/launchpad/plugin`, without sign-in, and offers the same file on each workshop's Downloads tab. To install it in Cowork, choose
**Customize → Plugins → Upload**, select the ZIP, start a conversation and say **Get me started with Cowork**.

Keep the ZIP exactly as released, with no organisation or skill register configured. The
[release checks](../../apps/studio/src/lib/launchpad/plugin.test.ts) run with the tests.
