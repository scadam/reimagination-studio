# A plugin of your own making

The Studio offers its plugin for Copilot Cowork on the home page. It makes that plugin itself, for its own address, from the source in [plugins/reimagination-studio](../../plugins/reimagination-studio), once it is [connected to Cowork](../../docs/connector.md). You don't need this folder for that.

A `reimagination-studio-<version>.zip` in this folder is offered instead: the one with the highest version. `npm run plugin:build` writes one here. Git ignores the ZIP files, because each is made for one Studio's address.
