import type { HabitRowView } from '../presenters/questListView';

export interface HabitItemProps {
	readonly row: HabitRowView;
	readonly onScore?: (direction: 'up' | 'down') => void;
	/** Opens the card of the habit, from its title. */
	readonly onOpen?: () => void;
}

/** One habit (H3 S12): its title and, at the end of the row, a button for each way it can be scored, with the gold it moves. */
export function HabitItem({ row, onScore, onOpen }: HabitItemProps) {
	return (
		<li className="dromos-quest is-habit">
			<span className="dromos-quest-body">
				<span className="dromos-quest-title">
					{onOpen ? (
						<button type="button" className="dromos-quest-open" aria-haspopup="dialog" onClick={onOpen}>
							{row.title}
						</button>
					) : (
						row.title
					)}
				</span>
			</span>
			<span className="dromos-habit-scores">
				{row.scores.map(({ direction, text, label }) => (
					<button key={direction} type="button" className="dromos-btn dromos-habit-score" aria-label={label} aria-disabled={row.busy} onClick={() => (row.busy ? undefined : onScore?.(direction))}>
						{text}
					</button>
				))}
			</span>
		</li>
	);
}
