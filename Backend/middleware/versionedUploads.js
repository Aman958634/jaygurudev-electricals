import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

async function contentVersion(filePath) {
  const bytes = await readFile(filePath);
  return createHash('sha256').update(bytes).digest('hex');
}

// Files may be deliberately replaced at their existing public filename.  The
// bootstrap URL is revalidated on every page load, then redirects to an
// immutable URL whose version is derived from the actual bytes on disk.
export function versionedUploads(uploadsDirectory) {
  const root = path.resolve(uploadsDirectory);
  const rootPrefix = `${root}${path.sep}`;

  return async (req, res, next) => {
    if (!['GET', 'HEAD'].includes(req.method)) return next();

    let relativePath;
    try {
      relativePath = decodeURIComponent(req.path || '/').replace(/^[/\\]+/, '');
    } catch {
      return next();
    }
    const filePath = path.resolve(root, relativePath);
    if (!relativePath || !filePath.startsWith(rootPrefix)) return next();

    let fileStat;
    try {
      fileStat = await stat(filePath);
    } catch {
      return next();
    }
    if (!fileStat.isFile()) return next();

    try {
      const version = await contentVersion(filePath);
      if (String(req.query.v || '') === version) {
        res.set('Cache-Control', 'public, max-age=31536000, immutable');
        return next();
      }

      const requestUrl = new URL(req.originalUrl, 'http://localhost');
      requestUrl.searchParams.set('v', version);
      res.set('Cache-Control', 'no-store');
      return res.redirect(302, `${requestUrl.pathname}${requestUrl.search}`);
    } catch (error) {
      return next(error);
    }
  };
}
