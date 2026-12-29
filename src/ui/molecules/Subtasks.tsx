import { HandDrawnCheck } from '../atoms/HandDrawnCheck';
import type { Subtask } from '../../domain';
import { useT } from '../i18n';
import type { SubtasksView } from '../presenters/missionView';

/**
 * The chevron that opens or folds a mission's subtasks (missions S5). `clickable-icon` is Obsidian's
 * icon button: its padded button rules skip it, and on tablets they would leave the icon no room.
 */
export function SubtasksToggle({ view, onToggle }: { readonly view: SubtasksView; readonly onToggle?: () => void }) {
	return (
		<button type="button" className="clickable-icon dromos-subtasks-toggle" aria-expanded={view.open} aria-label={view.toggleLabel} onClick={onToggle}>
			<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
				<path d="M6 4l4 4-4 4" />
			</svg>
		</button>
	);
}

/** A subtask the server knows, which can be ticked. */
export type TickableSubtask = Subtask & { readonly id: string };

/**
 * An open mission's subtasks, each with the drawn circle, checked and struck through once done. With `onTick` the
 * whole line is the checkbox (H3 S12): a circle this small is hard to touch.
 */
export function SubtaskList({ view, onTick }: { readonly view: SubtasksView; readonly onTick?: (item: TickableSubtask) => void }) {
	if (!view.open) return null;
	return (
		<ul className="dromos-subtasks">
			{view.items.map((item, index) => (
				<li key={`${index}:${item.title}`} className={item.completed ? 'dromos-subtask is-completed' : 'dromos-subtask'}>
					{onTick && isTickable(item) ? (
						<button type="button" role="checkbox" aria-checked={item.completed} className="clickable-icon dromos-subtask-play" onClick={() => onTick(item)}>
							<SubtaskLine item={item} />
						</button>
					) : (
						<SubtaskLine item={item} />
					)}
				</li>
			))}
		</ul>
	);
}

function SubtaskLine({ item }: { readonly item: Subtask }) {
	const t = useT();
	return (
		<>
			<HandDrawnCheck completed={item.completed} />
			<span className="dromos-subtask-title">
				{item.title}
				{item.completed ? <span className="dromos-visually-hidden">{t('quests.completed')}</span> : null}
			</span>
		</>
	);
}

function isTickable(item: Subtask): item is TickableSubtask {
	return item.id !== undefined;
}
