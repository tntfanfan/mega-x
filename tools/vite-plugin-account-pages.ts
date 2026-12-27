import type { Plugin } from "vite";

/** Production emits these locale shells; keep the same account links working in dev. */
export function accountPages(): Plugin {
  return {
    name: "account-and-shorts-locale-pages",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.url) {
          const url = new URL(req.url, "http://localhost");
          const match = /^\/(?:zh|ar)\/(account|shorts|novels)\/(?:index\.html)?$/.exec(url.pathname);
          if (match) req.url = `/${match[1]}/index.html${url.search}`;
        }
        next();
      });
    },
  };
}
