// Compile the verified NSO/GONG CR 2284 data product for an offline browser.
// Run: node tools/pack_halpha.mjs mrhai240520t022425c2284_000.fits dist/halpha.js
// Source: https://nispdata.nso.edu/ftp/oHA/hai/202405/mrhai240520/mrhai240520t022425c2284_000.fits
// Data were acquired by GONG instruments operated by NISP/NSO/AURA/NSF with contribution from NOAA.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const [, , input, output] = process.argv;
const fits = readFileSync(input);
const hash = createHash('sha256').update(fits).digest('hex');
if (hash !== '90c0459fc43acce79722fbc61c61c172badb115644acf3ecee18569ea8243fcb') {
  throw new Error('Expected the NSO/GONG CR 2284 v2.0.0 data file');
}
// Only for the exact 3-plane, big-endian float64 file identified above.
// Preserve native CEA order (southernmost row first) and flag untrusted bins.
// Integer rounding is for rendering only. Do not use the output for photometry.
const count = 720 * 360;
const values = Buffer.alloc(count * 2);
let flagged = 0;
for (let i = 0; i < count; i++) {
  const intensity = fits.readDoubleBE(8640 + 8 * i);
  const weight = fits.readDoubleBE(8640 + 8 * (count + i));
  const error = fits.readDoubleBE(8640 + 8 * (2 * count + i));
  const valid = Number.isFinite(intensity) && intensity > 0 && weight > 0 && error >= 0;
  if (!valid) flagged++;
  values.writeUInt16LE(valid ? Math.round(intensity) : 0, 2 * i);
}
if (flagged !== 782) throw new Error('Unexpected data mask');
const prefix = '// GONG H-alpha CR 2284. Display intensity, native CEA, uint16 LE. Zero denotes a masked sample.\n';
writeFileSync(output, prefix + "window.gongIntensity = '" + values.toString('base64') + "';\n");
console.log({ hash, samples: count, flagged });
