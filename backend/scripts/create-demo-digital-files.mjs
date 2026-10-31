// Original, clearly-labelled sample downloads. No third-party book/course is copied.
import PDFDocument from 'pdfkit';
import { createWriteStream, mkdirSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const out = resolve(root, 'frontend/public/demo-downloads'); mkdirSync(out, { recursive: true });
const guides = {
 'fashion-design-sample.pdf': ['Fashion Design: Demo Starter Guide', ['Sketch one silhouette before choosing fabric.', 'Measure bust, waist, hip and garment length; record ease separately.', 'Cut a paper pattern and test the fit in inexpensive calico.', 'Check seam balance, then cut the final fabric with a consistent grain line.', 'This is an original WMPC demonstration sample, not the commercial edition of a published book.']],
 'budget-phone-guide-sample.pdf': ['Budget Phone Buying: Demo Checklist', ['Confirm the exact model, RAM, storage and regional warranty.', 'Check battery health and charge cycles on used devices.', 'Test cameras, speakers, microphones, charging port and SIM slots.', 'Verify the IMEI with the seller and ask for a receipt.', 'Compare the total delivered price, not just the headline price.', 'Original WMPC demonstration sample; prices and offers require vendor confirmation.']],
 'tailoring-course-sample.pdf': ['Beginner Tailoring: Demo Lesson Plan', ['Lesson 1: tools, safety and accurate body measurements.', 'Lesson 2: reading a commercial pattern and marking seam allowance.', 'Lesson 3: straight seams, pressing and finishing.', 'Lesson 4: fit a sample garment before cutting final fabric.', 'Practice task: draft a simple tote bag and record each measurement.', 'This original sample is a lesson outline, not a complete video course or certification.']],
};
for (const [name, [title, paragraphs]] of Object.entries(guides)) {
 await new Promise((done, reject) => { const doc = new PDFDocument({ size: 'A4', margin: 56, info: { Title: title, Author: 'WMPC Demo Catalog' } }); const stream = createWriteStream(resolve(out, name)); stream.on('finish', done); stream.on('error', reject); doc.pipe(stream); doc.fontSize(22).text(title); doc.moveDown().fontSize(11).fillColor('#92400e').text('DEMO CONTENT - NOT A REAL CUSTOMER PURCHASE OR COMMERCIAL EDITION'); doc.moveDown().fillColor('#111827').fontSize(12); paragraphs.forEach(p => doc.text(p, { paragraphGap: 12 })); doc.end(); });
 console.log(name, statSync(resolve(out, name)).size);
}
