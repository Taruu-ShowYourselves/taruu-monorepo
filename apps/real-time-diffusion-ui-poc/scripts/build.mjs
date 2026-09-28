#!/usr/bin/env node
import { bundle } from '../server/bundle.mjs';

await bundle({ onBuild: (manifest) => console.log(`[rtd] ${manifest.app}`) });
