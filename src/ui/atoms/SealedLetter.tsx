/** The wax whole, or in the two halves an opened letter leaves. */
function Wax({ broken, cx, cy, r }: { readonly broken: boolean; readonly cx: number; readonly cy: number; readonly r: number }) {
	if (!broken) {
		return (
			<g className="dromos-week-letter-wax">
				<circle cx={cx} cy={cy} r={r} />
				<circle className="dromos-week-letter-wax-ring" cx={cx} cy={cy} r={r * 0.62} />
			</g>
		);
	}
	const gap = r * 0.16;
	return (
		<g className="dromos-week-letter-wax is-broken">
			<path d={`M${cx - gap} ${cy - r}A${r} ${r} 0 0 0 ${cx - gap} ${cy + r}L${cx - gap - r * 0.24} ${cy + r * 0.42}L${cx - gap} ${cy}L${cx - gap - r * 0.3} ${cy - r * 0.4}Z`} />
			<path d={`M${cx + gap} ${cy - r}A${r} ${r} 0 0 1 ${cx + gap} ${cy + r}L${cx + gap + r * 0.3} ${cy + r * 0.42}L${cx + gap} ${cy}L${cx + gap + r * 0.24} ${cy - r * 0.4}Z`} />
		</g>
	);
}

/** The weekly letter folded (weekly-letter S7): a parchment envelope with a red wax seal, broken once it was opened. Drawn only. */
export function SealedLetter({ broken }: { readonly broken: boolean }) {
	return (
		<svg className="dromos-week-letter-art" viewBox="0 0 76 50" aria-hidden="true" focusable="false">
			<rect className="dromos-week-letter-paper" x="1" y="1" width="74" height="48" rx="2" />
			<path className="dromos-week-letter-fold" d="M1.6 48.4L29 24M74.4 48.4L47 24" />
			<path className="dromos-week-letter-flap" d="M1.6 1.8L38 31L74.4 1.8" />
			<Wax broken={broken} cx={38} cy={28} r={10.5} />
		</svg>
	);
}

/** The broken seal at the head of the open letter. Drawn only. */
export function BrokenSeal() {
	return (
		<svg className="dromos-week-letter-seal" viewBox="0 0 40 36" aria-hidden="true" focusable="false">
			<Wax broken cx={20} cy={18} r={16} />
		</svg>
	);
}
