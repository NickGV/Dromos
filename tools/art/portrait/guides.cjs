// The portrait's pose guides and its set, from the plugin's own drawing (guides-entry.tsx).
//
//   node tools/art/portrait/guides.cjs WORK_DIR [--no-shots]
//
// Writes into WORK_DIR:
//   pages/guide-<stage>.html     the guide pages
//   portrait-set.json            what prep.py maps the paintings onto, measured in Chrome from the code: the stage
//                                order, the niche's view box, the drawn eyes of each stage and, row by row, the
//                                opening of the arch, all in the niche's units
//   guides/guide-<stage>.png     1000 x 1240 (10 px per unit), the bust of each stage without objects, on white
// The PNGs are the guides of the portrait kit; copy them there by hand when the drawing changed.
'use strict';
const fs = require('fs');
const path = require('path');
const { STYLES, fileUrl, launch, tempDir, bundle, parseArgs } = require('../lib/node.cjs');

const args = parseArgs(process.argv.slice(2), ['no-shots']);
if (args._.length !== 1) {
	console.error('Usage: node tools/art/portrait/guides.cjs WORK_DIR [--no-shots]');
	process.exit(2);
}
const work = path.resolve(args._[0]);

/** In the page: the drawn eyes' centres and the arch's opening per row, in the niche's view-box units. */
function measure() {
	const svg = document.querySelector('svg.dromos-portrait-art');
	const box = svg.viewBox.baseVal;
	const toBox = svg.getScreenCTM().inverse();
	const point = (x, y) => {
		const p = svg.createSVGPoint();
		p.x = x;
		p.y = y;
		return p;
	};
	const eyes = [...svg.querySelectorAll('.dromos-portrait-eye')]
		.map((eye) => {
			const p = point(eye.cx.baseVal.value, eye.cy.baseVal.value).matrixTransform(eye.getScreenCTM()).matrixTransform(toBox);
			return [Math.round(p.x * 1000) / 1000, Math.round(p.y * 1000) / 1000];
		})
		.sort((a, b) => a[0] - b[0]);
	// The field is the arch's opening; each row lists where it starts and ends, or null above it. The guide hides
	// the field, and Chrome finds no point in a hidden shape, so it shows while it is measured.
	const field = svg.querySelector('.dromos-portrait-field');
	field.style.display = 'inline';
	const rows = [];
	for (let y = 0; y <= box.height; y += 1) {
		let left = null;
		let right = null;
		for (let x = 0; x <= box.width; x += 0.25) {
			if (field.isPointInFill(point(x, y))) {
				if (left === null) left = x;
				right = x;
			}
		}
		rows.push(left === null ? null : [left, right]);
	}
	field.style.display = '';
	return { viewBox: [box.x, box.y, box.width, box.height], eyes, archRows: rows };
}

(async () => {
	fs.mkdirSync(work, { recursive: true });
	const tmp = tempDir();
	let set;
	try {
		const file = await bundle(path.join(__dirname, 'guides-entry.tsx'), tmp.dir, 'node');
		set = require(file).writeGuidePages(work, fileUrl(STYLES));
	} finally {
		tmp.remove();
	}
	console.log('pages', set.stages.length, 'stages in', path.join(work, 'pages'));
	const shots = !args['no-shots'];
	if (shots) fs.mkdirSync(path.join(work, 'guides'), { recursive: true });
	const browser = await launch();
	const out = { stages: set.stages, viewBox: null, eyes: {}, archRows: null };
	try {
		const page = await browser.newPage({ viewport: { width: 1200, height: 1400 } });
		const errors = [];
		page.on('console', (m) => {
			if (m.type() === 'error') errors.push(m.text());
		});
		page.on('pageerror', (e) => errors.push(String(e)));
		for (const stage of set.stages) {
			await page.goto(fileUrl(path.join(work, 'pages', `guide-${stage}.html`)));
			await page.waitForTimeout(150);
			const measured = await page.evaluate(measure);
			if (measured.eyes.length !== 2) throw new Error(`${stage}: ${measured.eyes.length} drawn eyes found, 2 expected`);
			out.viewBox = measured.viewBox;
			out.archRows = measured.archRows;
			out.eyes[stage] = measured.eyes;
			if (shots) await (await page.$('#guide')).screenshot({ path: path.join(work, 'guides', `guide-${stage}.png`) });
		}
		fs.writeFileSync(path.join(work, 'portrait-set.json'), `${JSON.stringify(out, null, 1)}\n`);
		console.log('set in', path.join(work, 'portrait-set.json'), shots ? `and guides in ${path.join(work, 'guides')}` : '', errors.length ? `page errors: ${errors.slice(0, 3).join(' | ')}` : 'no page errors');
		if (errors.length) process.exitCode = 1;
	} finally {
		await browser.close();
	}
})().catch((e) => {
	console.error(e);
	process.exit(1);
});
