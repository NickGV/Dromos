import { HandDrawnCheck } from './HandDrawnCheck';

/**
 * The circle of a quest as the checkbox that completes it and takes it back (H3 S12), or only the drawing without
 * `onPlay`. `clickable-icon` is Obsidian's icon button: its padded button rules skip it.
 */
export function PlayMark({ completed, label, onPlay }: { readonly completed: boolean; readonly label: string; readonly onPlay?: () => void }) {
	if (!onPlay) return <HandDrawnCheck completed={completed} />;
	return (
		<button type="button" role="checkbox" aria-checked={completed} aria-label={label} className="clickable-icon dromos-play" onClick={onPlay}>
			<HandDrawnCheck completed={completed} />
		</button>
	);
}
