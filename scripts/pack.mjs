import AdmZip from 'adm-zip';
import fs from 'node:fs';
import path from 'node:path';

const releaseDir = path.resolve('release');
fs.mkdirSync(releaseDir, { recursive: true });

function zipFolder(sourceDir, outFile) {
  const zip = new AdmZip();
  zip.addLocalFolder(sourceDir);
  zip.writeZip(outFile);
  const sizeKb = (fs.statSync(outFile).size / 1024).toFixed(1);
  console.log(`Packed ${path.basename(outFile)} (${sizeKb} KB)`);
}

zipFolder(path.resolve('dist'), path.join(releaseDir, 'OpenDeck-Chrome.zip'));
zipFolder(path.resolve('dist-firefox'), path.join(releaseDir, 'OpenDeck-Firefox.zip'));
