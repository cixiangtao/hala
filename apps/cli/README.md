# Hala CLI

Start Hala's local agent workbench from your terminal. Requires Node.js 24 or newer.

```sh
npx @hala/cli web
```

Open the address printed in your terminal. To try Chat without an API key, select Local test mode and choose Browse directory. Configure a model in Settings to use Work. Press Ctrl+C to stop the local server.

```sh
npx @hala/cli web --workspace ./my-project --port 4400
npm install -g @hala/cli
hala web
```

The server listens on IPv4 loopback. Use `--port 0` to let the OS select a free port. By default, Hala stores sessions, settings, and managed workspaces in `~/.hala`. Use `HALA_DATA_DIR` for a separate directory. Each data directory supports one CLI server at a time.

[Hala website](https://cixiangtao.github.io/hala/) · [Project documentation](https://github.com/cixiangtao/hala)
