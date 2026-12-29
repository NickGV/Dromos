import { ListToggle } from '../atoms/ListToggle';
import { useT } from '../i18n';
import { HabitItem } from '../molecules/HabitItem';
import { QuestItem } from '../molecules/QuestItem';
import type { TickableSubtask } from '../molecules/Subtasks';
import type { PlayMessage, PlayUndo } from '../presenters/playMessage';
import type { QuestFilter, QuestPanelRowView, QuestPanelView } from '../presenters/questListView';

/**
 * Today's quests (game-ui S6): the section title, then one panel with the header line about the
 * dailies and one list, dailies first, or an empty state. What was left from yesterday goes above it,
 * apart, and a quiet line under it says what came of the last quest touched (H3 S12): there it moves
 * no row while a finger goes for the next one.
 */
export interface QuestListProps {
	readonly view: QuestPanelView;
	/** Expands or folds the long list (missions S3). */
	readonly onToggleMore?: () => void;
	/** Opens or folds the subtasks of the mission with this id (missions S5). */
	readonly onToggleSubtasks?: (questId: string) => void;
	/** Shows only the quests of this filter (missions S6). */
	readonly onFilter?: (filter: QuestFilter) => void;
	/** Completes the quest of a row, or takes it back once it is done. */
	readonly onPlay?: (row: QuestPanelRowView) => void;
	/** The same, for a daily of yesterday. */
	readonly onPlayYesterday?: (row: QuestPanelRowView) => void;
	/** Ticks a subtask of the quest with this id, or takes its tick back. */
	readonly onTick?: (questId: string, item: TickableSubtask) => void;
	/** Scores the habit with this id for or against. */
	readonly onScore?: (habitId: string, direction: 'up' | 'down') => void;
	/** Opens the card of the quest with this id. */
	readonly onOpen?: (questId: string) => void;
	/** Opens the card of a new quest. */
	readonly onCreate?: () => void;
	/** What came of the last one. */
	readonly outcome?: PlayMessage | null;
	readonly onUndo?: (play: PlayUndo['play']) => void;
}

export function QuestList({ view, onToggleMore, onToggleSubtasks, onFilter, onPlay, onPlayYesterday, onTick, onScore, onOpen, onCreate, outcome = null, onUndo }: QuestListProps) {
	const t = useT();
	const undo = outcome?.undo ?? null;
	const items = (rows: readonly QuestPanelRowView[], play?: (row: QuestPanelRowView) => void) => (
		<ul className="dromos-quest-items">
			{rows.map((row) => (
				<QuestItem key={row.id} row={row} onToggleSubtasks={() => onToggleSubtasks?.(row.id)} onPlay={play && (() => play(row))} onOpen={onOpen && (() => onOpen(row.id))} onTick={onTick && ((item) => onTick(row.id, item))} />
			))}
		</ul>
	);
	return (
		<section className="dromos-section dromos-quests" aria-label={t('quests.title')}>
			<h2 className="dromos-card-title">{t('quests.title')}</h2>
			{view.filters ? (
				<div className="dromos-quest-filters" role="group" aria-label={view.filters.label}>
					{view.filters.options.map((option) => (
						<button key={option.id} type="button" className={option.selected ? 'dromos-quest-filter is-selected' : 'dromos-quest-filter'} aria-pressed={option.selected} onClick={() => onFilter?.(option.id)}>
							{option.label} <span className="dromos-quest-filter-count">{option.count}</span>
						</button>
					))}
				</div>
			) : null}
			{view.yesterday ? (
				<div className="dromos-panel dromos-quest-yesterday">
					<h3 className="dromos-quest-yesterday-title">
						{view.yesterday.title}
						<span className="dromos-quest-yesterday-note">{view.yesterday.note}</span>
					</h3>
					{items(view.yesterday.rows, onPlayYesterday)}
				</div>
			) : null}
			<div className="dromos-panel dromos-quest-panel">
				{view.emptyText ? (
					<p className="dromos-empty">{view.emptyText}</p>
				) : (
					<>
						{view.doneText !== null || view.gainText !== null ? (
							<p className="dromos-quest-header">
								<span>{view.doneText}</span>
								<span>{view.gainText}</span>
							</p>
						) : null}
						{view.habits ? (
							<ul className="dromos-quest-items">
								{view.habits.map((row) => (
									<HabitItem key={row.id} row={row} onScore={onScore && ((direction) => onScore(row.id, direction))} onOpen={onOpen && (() => onOpen(row.id))} />
								))}
							</ul>
						) : view.filteredEmptyText ? (
							<p className="dromos-empty">{view.filteredEmptyText}</p>
						) : (
							items(view.rows, onPlay)
						)}
						{view.more ? <ListToggle view={view.more} onToggle={onToggleMore} /> : null}
					</>
				)}
				{onCreate ? (
					<button type="button" className="dromos-quest-new" aria-haspopup="dialog" onClick={onCreate}>
						{t('quests.open.new')}
					</button>
				) : null}
			</div>
			<div className="dromos-quest-note">
				<span role="status">{outcome?.text}</span>
				{undo ? (
					<button type="button" className="dromos-btn is-small" aria-label={undo.ariaLabel} onClick={() => onUndo?.(undo.play)}>
						{undo.label}
					</button>
				) : null}
			</div>
			{view.waiting ? <p className="dromos-quest-waiting">{view.waiting}</p> : null}
		</section>
	);
}
