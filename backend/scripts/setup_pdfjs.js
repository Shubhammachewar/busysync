const fs = require('fs');
const path = require('path');

async function downloadLocalPdfJs() {
  const dir = path.resolve(__dirname, '../src/assets/pdfjs');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  console.log('Downloading pdf.min.js...');
  const res1 = await fetch('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
  const text1 = await res1.text();
  fs.writeFileSync(path.join(dir, 'pdf.min.js'), text1, 'utf8');
  console.log(`Saved pdf.min.js (${text1.length} bytes)`);

  console.log('Downloading pdf.worker.min.js...');
  const res2 = await fetch('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js');
  const text2 = await res2.text();
  fs.writeFileSync(path.join(dir, 'pdf.worker.min.js'), text2, 'utf8');
  console.log(`Saved pdf.worker.min.js (${text2.length} bytes)`);

  console.log('Successfully saved PDF.js offline bundle!');
}

downloadLocalPdfJs().catch(err => {
  console.error('Download failed:', err);
  process.exit(1);
});
