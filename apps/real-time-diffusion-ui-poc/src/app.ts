import { main } from './runtime/app';

void main().catch((error: unknown) => {
  console.error('[rtd]', error);
});
