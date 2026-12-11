#!/usr/bin/env node
// Fonni olib tashlash — ALOHIDA jarayonda (ONNX model ~1.2 GB RAM oladi; tugagach xotira
// darhol bo'shaydi va MCP/server jarayoni shishib qolmaydi).
// Ishlatish: node cutout-worker.js <kirish.png> <chiqish.png> [small|medium]
const fs = require('fs');
const sharp = require('sharp');
const { removeBackground } = require('@imgly/background-removal-node');

(async () => {
  const [, , input, output, model = 'small'] = process.argv;
  const png = await sharp(fs.readFileSync(input)).png().toBuffer();
  const blob = await removeBackground(new Blob([png], { type: 'image/png' }), { model, output: { format: 'image/png', quality: 1 } });
  fs.writeFileSync(output, Buffer.from(await blob.arrayBuffer()));
})().catch((e) => { console.error(e.message || String(e)); process.exit(1); });
