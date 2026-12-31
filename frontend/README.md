# FinAlly frontend

A single-page Next.js app, built as static files that the backend serves.

```bash
npm ci
npm run dev        # http://localhost:3000, forwards /api to the backend on port 8000
npm test           # Unit tests
npm run lint
npm run typecheck
npm run build      # Static files in out/, served by the backend on its next start
```

Set `BACKEND_URL` to develop against a backend at another address.

- `src/lib`: API client, live price stream, portfolio math and formatting
- `src/components`: `Terminal.tsx` holds the state and lays out the panels
- `src/test`: a fake server and price stream for tests

API formats are specified in `planning/PLAN.md` section 8. This Next.js version differs from
older ones; its documentation is in `node_modules/next/dist/docs`.
