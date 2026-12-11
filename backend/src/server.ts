import 'dotenv/config';
import { createApp } from './app';

const port = Number(process.env.PORT ?? 3000);

createApp().listen(port, () => {
  process.stdout.write(`Backend listening on port ${port}\n`);
});
