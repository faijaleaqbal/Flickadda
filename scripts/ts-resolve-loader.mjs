import { pathToFileURL } from 'node:url';
import path from 'node:path';

const SRC_ROOT = pathToFileURL(path.join(process.cwd(), 'src')).href + '/';

function withExtension(specifier, ext) {
  const [base, suffix] = specifier.split(/(?=[?#])/);
  return `${base}${ext}${suffix ?? ''}`;
}

export async function resolve(specifier, context, nextResolve) {
  const mapped = specifier.startsWith('@/') ? SRC_ROOT + specifier.slice(2) :
    specifier === 'next/server' ? 'next/server.js' : specifier;
  try {
    return await nextResolve(mapped, context);
  } catch (error) {
    if (!mapped.startsWith('.') && !mapped.startsWith('file:') && !mapped.startsWith('/')) {
      throw error;
    }
    for (const ext of ['.ts', '.tsx', '.js', '.mjs']) {
      try {
        return await nextResolve(withExtension(mapped, ext), context);
      } catch {
        // try the next extension
      }
    }
    for (const ext of ['.ts', '.tsx']) {
      try {
        return await nextResolve(withExtension(`${mapped.replace(/\/$/, '')}/index`, ext), context);
      } catch {
        // try the next index extension
      }
    }
    throw error;
  }
}
