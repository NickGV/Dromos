import { PlayMark } from '../atoms/PlayMark';
import { useT } from '../i18n';
import type { QuestPanelRowView } from '../presenters/questListView';
import { SubtaskList, SubtasksToggle, type TickableSubtask } from './Subtasks';

export interface QuestItemProps {
	readonly row: QuestPanelRowView;
	readonly onToggleSubtasks?: () => void;
	readonly onPlay?: () => void;
	/** Opens the card of the quest, from its title. */
	readonly onOpen?: () => void;
	readonly onTick?: (item: TickableSubtask) => void;
}

/**
 * One quest row: the drawn circle, with its check and a struck title once completed, and the
 * chips under the title. With `onPlay` the circle completes the quest and takes it back (H3 S12);
 * the rest of the row does nothing, so a stray touch changes nothing.
 */
export function QuestItem({ row, onToggleSubtasks, onPlay, onOpen, onTick }: QuestItemProps) {
	const t = useT();
	return (
		<li className={row.completed ? 'dromos-quest is-completed' : 'dromos-quest'}>
			<PlayMark completed={row.completed} label={row.title} onPlay={onPlay} />
			<span className="dromos-quest-body">
				<span className="dromos-quest-title">
					{onOpen ? (
						<button type="button" className="dromos-quest-open" aria-haspopup="dialog" onClick={onOpen}>
							{row.title}
						</button>
					) : (
						row.title
					)}
					{row.completed ? <span className="dromos-visually-hidden">{t('quests.completed')}</span> : null}
				</span>
				<span className="dromos-quest-chips">
					{row.chips.map((chip, index) => (
						<span key={`${index}:${chip.label}`} className={chip.kind === 'due' ? `dromos-quest-chip is-due is-${chip.tone}` : `dromos-quest-chip is-${chip.kind}`}>
							{chip.label}
						</span>
					))}
				</span>
				{row.subtasks ? <SubtaskList view={row.subtasks} onTick={onTick} /> : null}
			</span>
			{row.subtasks ? <SubtasksToggle view={row.subtasks} onToggle={onToggleSubtasks} /> : null}
		</li>
	);
}
