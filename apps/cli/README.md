# Lohu CLI

Start Lohu's local agent workbench from your terminal. Requires Node.js 24 or newer.

```sh
npx @lohu/cli web
```

Open the address printed in your terminal. To try Chat without an API key, select Local test mode and choose Browse directory. Configure a model in Settings to use Work. Press Ctrl+C to stop the local server.

```sh
npx @lohu/cli web --workspace ./my-project --port 4400
npm install -g @lohu/cli
lohu web
```

The server listens on IPv4 loopback. Use `--port 0` to let the OS select a free port. By default, Lohu stores sessions, settings, and managed workspaces in `~/.lohu`. Use `LOHU_DATA_DIR` for a separate directory. Each data directory supports one CLI server at a time.

Existing Hala installations reuse `~/.hala` if `~/.lohu` is absent. The previous `HALA_DATA_DIR` and `HALA_WORKSPACE` environment variables still work.

[Lohu website](https://cixiangtao.github.io/lohu/) · [Project documentation](https://github.com/cixiangtao/lohu)
