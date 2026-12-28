// The development entry point. `npm run dev` starts the API beside Vite, and a launcher that
// sets PORT for the web server would put the API on the same port: in development the API is
// always on API_PORT (3000 unless set), where Vite's proxy expects it.
process.env.PORT = process.env.API_PORT ?? '3000';
await import('./main.ts');
export {};
