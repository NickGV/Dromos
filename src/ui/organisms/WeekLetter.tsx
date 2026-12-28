import { MarkdownBlock, type MarkdownRender } from '../atoms/MarkdownBlock';
import { BrokenSeal } from '../atoms/SealedLetter';
import type { OpenLetterView } from '../presenters/weekLetterView';

export interface WeekLetterProps {
	readonly view: OpenLetterView;
	readonly renderMarkdown: MarkdownRender;
	/** "Doblar la carta": closes the modal. */
	readonly onFold: () => void;
}

/**
 * Esdras's weekly letter unfolded in its modal (weekly-letter S7, S8): the broken seal, whose letter it
 * is and its days, each on its own line, the text rendered as a note, and the button that folds it,
 * which stays in reach while a long letter scrolls.
 */
export function WeekLetter({ view, renderMarkdown, onFold }: WeekLetterProps) {
	return (
		<article className="dromos-week-letter-sheet">
			<header className="dromos-week-letter-head">
				<BrokenSeal />
				<h2 className="dromos-week-letter-title">{view.title}</h2>
				<p className="dromos-week-letter-dates">{view.dates}</p>
			</header>
			<MarkdownBlock markdown={view.body} sourcePath={view.sourcePath} render={renderMarkdown} className="dromos-week-letter-body" />
			<footer className="dromos-week-letter-actions">
				<button type="button" className="dromos-btn is-primary" onClick={onFold}>
					{view.foldLabel}
				</button>
			</footer>
		</article>
	);
}
