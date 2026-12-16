
import 'dotenv/config';
import express from 'express';
import apiRouter from './server/routes.js';

const app = express();

app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

// Redirect halaman utama ke frontend
app.get('/', (_req, res) => {
  res.redirect('/index.html');
});

// API routes
app.use('/api', apiRouter);

// Local development only: use Vite middleware.
if (process.env.NODE_ENV !== 'production') {
  const startDevServer = async () => {
    const { createServer: createViteServer } = await import('vite');

    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.use(vite.middlewares);

    const port = Number(process.env.PORT) || 3000;

    app.listen(port, '0.0.0.0', () => {
      console.log(
        `EduCloud Storage server listening on http://0.0.0.0:${port}`
      );
    });
  };

  startDevServer().catch((err) => {
    console.error('Failed to start EduCloud Storage:', err);
    process.exit(1);
  });
}

export default app;
